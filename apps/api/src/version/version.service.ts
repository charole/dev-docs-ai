import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { ChatOpenAI } from '@langchain/openai';
import { VersionChange } from '../database/entities/version-change.entity';
import type { ChangeType, ChangeCategory } from '@repo/types';
import { Library } from '../database/entities/library.entity';
import { Document } from '../database/entities/document.entity';
import { GitHubService } from '../github/github.service';
import {
  ChangelogCrawlerService,
  ChangelogEntry,
} from '../changelog/changelog-crawler.service';

export interface ParsedChange {
  version: string;
  changeType: ChangeType;
  category: ChangeCategory;
  title: string;
  description: string;
  affectedApis?: string[];
  codeExample?: {
    before?: string;
    after?: string;
  };
}

export interface VersionComparison {
  fromVersion: string;
  toVersion: string;
  breakingChanges: VersionChange[];
  deprecations: VersionChange[];
  removals: VersionChange[];
  newFeatures: VersionChange[];
  changes: VersionChange[];
  totalBreakingChanges: number;
  migrationComplexity: 'low' | 'medium' | 'high';
  estimatedEffort: string;
}

export interface ConflictAnalysis {
  hasConflicts: boolean;
  conflicts: {
    api: string;
    currentUsage: string;
    issue: string;
    severity: 'warning' | 'error';
    suggestion: string;
  }[];
  safeToUpgrade: boolean;
  recommendations: string[];
}

@Injectable()
export class VersionService {
  private readonly logger = new Logger(VersionService.name);
  private llm: ChatOpenAI;

  constructor(
    @InjectRepository(VersionChange)
    private versionChangeRepository: Repository<VersionChange>,
    @InjectRepository(Library)
    private libraryRepository: Repository<Library>,
    @InjectRepository(Document)
    private documentRepository: Repository<Document>,
    private githubService: GitHubService,
    private changelogCrawlerService: ChangelogCrawlerService,
    private configService: ConfigService,
  ) {
    this.llm = new ChatOpenAI({
      openAIApiKey: this.configService.get<string>('openai.apiKey'),
      modelName: 'gpt-4o-mini',
      temperature: 0.3,
    });
  }

  /**
   * GitHub Releases에서 버전 변경사항 동기화
   * @param options.force true면 기존 데이터 삭제 후 다시 저장
   * @param options.translate true면 LLM으로 한국어 번역 포함
   */
  async syncFromGitHub(
    libraryIdOrName: string,
    options: { maxPages?: number; force?: boolean; translate?: boolean } = {},
  ): Promise<{
    synced: number;
    skipped: number;
    updated: number;
    translated: number;
    errors: string[];
  }> {
    const library = await this.findLibrary(libraryIdOrName);
    if (!library) {
      throw new Error(`Library not found: ${libraryIdOrName}`);
    }

    if (!library.githubUrl) {
      throw new Error(`No GitHub URL configured for ${library.name}`);
    }

    const { force = false, translate = false } = options;
    this.logger.log(
      `Syncing releases from GitHub for ${library.name}${force ? ' (force update)' : ''}${translate ? ' (with translation)' : ''}`,
    );

    const releases = await this.githubService.fetchAndParseReleases(
      library.githubUrl,
      { maxPages: options.maxPages }, // 기본값 0 = 무제한
    );

    let synced = 0;
    let skipped = 0;
    let updated = 0;
    let translated = 0;
    const errors: string[] = [];

    for (const release of releases) {
      try {
        // 버전 존재 여부 확인
        const existingChanges = await this.versionChangeRepository.find({
          where: { libraryId: library.id, version: release.version },
        });

        if (existingChanges.length > 0) {
          if (force) {
            // force 옵션: 기존 데이터 삭제 후 다시 저장
            await this.versionChangeRepository.delete({
              libraryId: library.id,
              version: release.version,
            });
            updated++;
          } else {
            skipped++;
            continue;
          }
        }

        // 변경사항 저장
        for (const change of release.changes) {
          const changeType = this.mapChangeType(change.type);
          const category = this.detectCategory(change.title);

          // 번역 처리
          let titleKo: string | undefined;
          let descriptionKo: string | undefined;

          if (translate) {
            try {
              const translation = await this.translateChangeItem(
                change.title,
                change.description,
              );
              titleKo = translation.titleKo;
              descriptionKo = translation.descriptionKo;
              translated++;
            } catch (translationError) {
              this.logger.warn(
                `Translation failed for ${release.version}: ${translationError}`,
              );
            }
          }

          await this.versionChangeRepository.save({
            libraryId: library.id,
            libraryName: library.name,
            version: release.version,
            changeType,
            category,
            title: change.title,
            description: change.description,
            titleKo,
            descriptionKo,
            sourceUrl: release.url,
            prUrl: change.prNumber
              ? `${library.githubUrl}/pull/${change.prNumber}`
              : undefined,
          });
        }

        // 변경사항이 없는 릴리스도 기록 (최소 1개)
        if (release.changes.length === 0) {
          let titleKo: string | undefined;
          const defaultTitle = release.name || `Release ${release.version}`;
          const defaultDesc = `Released on ${release.publishedAt.toISOString().split('T')[0]}`;

          if (translate) {
            titleKo = `${release.version} 버전 릴리스`;
          }

          await this.versionChangeRepository.save({
            libraryId: library.id,
            libraryName: library.name,
            version: release.version,
            changeType: 'changed',
            category: 'other',
            title: defaultTitle,
            description: defaultDesc,
            titleKo,
            descriptionKo: translate
              ? `${release.publishedAt.toISOString().split('T')[0]}에 릴리스됨`
              : undefined,
            sourceUrl: release.url,
          });
        }

        synced++;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';
        errors.push(`${release.version}: ${message}`);
      }
    }

    // 최신 버전 업데이트
    if (releases.length > 0) {
      const latestVersion = releases[0].version;
      await this.libraryRepository.update(library.id, { latestVersion });
    }

    this.logger.log(
      `GitHub sync for ${library.name}: synced=${synced}, updated=${updated}, skipped=${skipped}, translated=${translated}, errors=${errors.length}`,
    );

    return { synced, skipped, updated, translated, errors };
  }

  /**
   * 개별 변경사항을 한국어로 번역 (내부 헬퍼)
   */
  private async translateChangeItem(
    title: string,
    description: string,
  ): Promise<{ titleKo: string; descriptionKo: string }> {
    const prompt = `다음 소프트웨어 변경사항을 개발자가 이해하기 쉽게 한국어로 번역해주세요.
기술 용어(API 이름, 함수명, 옵션명 등)는 번역하지 말고 그대로 유지하세요.
간결하고 명확하게 번역해주세요.

제목: ${title}
설명: ${description}

JSON 형식으로 응답해주세요:
{"titleKo": "번역된 제목", "descriptionKo": "번역된 설명"}`;

    const response = await this.llm.invoke(prompt);
    const content =
      typeof response.content === 'string'
        ? response.content
        : JSON.stringify(response.content);

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Failed to parse translation response');
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      titleKo: string;
      descriptionKo: string;
    };

    // Rate limit 방지 (200ms 딜레이)
    await new Promise((resolve) => setTimeout(resolve, 200));

    return parsed;
  }

  /**
   * 모든 라이브러리의 GitHub Releases 동기화
   * @param options.force true면 기존 데이터 삭제 후 다시 저장
   * @param options.translate true면 LLM으로 한국어 번역 포함
   */
  async syncAllFromGitHub(
    options: { force?: boolean; translate?: boolean } = {},
  ): Promise<{
    results: {
      library: string;
      synced: number;
      skipped: number;
      updated: number;
      translated: number;
      error?: string;
    }[];
  }> {
    const libraries = await this.libraryRepository.find({
      where: { isActive: true },
    });

    const results = [];

    for (const library of libraries) {
      if (!library.githubUrl) {
        results.push({
          library: library.name,
          synced: 0,
          skipped: 0,
          updated: 0,
          translated: 0,
          error: 'No GitHub URL',
        });
        continue;
      }

      try {
        const result = await this.syncFromGitHub(library.name, {
          force: options.force,
          translate: options.translate,
        });
        results.push({
          library: library.name,
          synced: result.synced,
          skipped: result.skipped,
          updated: result.updated,
          translated: result.translated,
          error:
            result.errors.length > 0 ? result.errors.join(', ') : undefined,
        });
      } catch (error) {
        results.push({
          library: library.name,
          synced: 0,
          skipped: 0,
          updated: 0,
          translated: 0,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }

      // Rate limit 방지
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    return { results };
  }

  /**
   * 라이브러리 설정에 따라 적절한 소스에서 버전 동기화
   * changelogSource: 'github' | 'website' | 'npm'
   * AG Grid의 경우: GitHub(메타데이터) + Website(상세내용) 하이브리드
   */
  async syncVersionChanges(
    libraryIdOrName: string,
    options: { force?: boolean; translate?: boolean } = {},
  ): Promise<{
    synced: number;
    skipped: number;
    updated: number;
    translated: number;
    source: string;
    errors: string[];
  }> {
    const library = await this.findLibrary(libraryIdOrName);
    if (!library) {
      throw new Error(`Library not found: ${libraryIdOrName}`);
    }

    const source = library.changelogSource || 'github';
    this.logger.log(
      `Syncing version changes for ${library.name} from ${source}`,
    );

    switch (source) {
      case 'website':
        // AG Grid는 하이브리드 방식 (GitHub + Website 합치기)
        if (library.name === 'ag-grid') {
          return this.syncHybrid(library, options);
        }
        // Highcharts는 전용 웹사이트 크롤링
        if (library.name === 'highcharts') {
          return this.syncHighchartsFromWebsite(library, options);
        }
        return this.syncFromWebsite(library, options);
      case 'github':
      default:
        // Highcharts는 GitHub + 웹사이트 크롤링 병행
        if (library.name === 'highcharts') {
          const githubResult = await this.syncFromGitHub(
            libraryIdOrName,
            options,
          );
          // GitHub 동기화 후 웹사이트에서 추가 데이터 수집
          const websiteResult = await this.syncHighchartsFromWebsite(
            library,
            options,
          );
          return {
            synced: githubResult.synced + websiteResult.synced,
            skipped: githubResult.skipped + websiteResult.skipped,
            updated: githubResult.updated + websiteResult.updated,
            translated: githubResult.translated + websiteResult.translated,
            source: 'github+website',
            errors: websiteResult.errors,
          };
        }
        return {
          ...(await this.syncFromGitHub(libraryIdOrName, options)),
          source: 'github',
        };
    }
  }

  /**
   * 하이브리드 동기화: GitHub(sourceUrl, prUrl) + Website(title, description)
   * AG Grid처럼 GitHub에 상세 내용이 없는 경우 사용
   */
  private async syncHybrid(
    library: Library,
    options: { force?: boolean; translate?: boolean } = {},
  ): Promise<{
    synced: number;
    skipped: number;
    updated: number;
    translated: number;
    source: string;
    errors: string[];
  }> {
    const { force = false, translate = false } = options;
    let synced = 0;
    let skipped = 0;
    let updated = 0;
    let translated = 0;
    const errors: string[] = [];

    this.logger.log(`Starting hybrid sync for ${library.name}`);

    try {
      // 1. GitHub에서 release 메타데이터 가져오기
      const githubReleases = await this.githubService.fetchAndParseReleases(
        library.githubUrl!,
        { maxPages: 0 },
      );
      this.logger.log(
        `Fetched ${githubReleases.length} releases from GitHub for ${library.name}`,
      );

      // GitHub 데이터를 버전별로 매핑
      const githubMap = new Map<
        string,
        { sourceUrl: string; prNumbers: string[] }
      >();
      for (const release of githubReleases) {
        githubMap.set(release.version, {
          sourceUrl: release.url,
          prNumbers: release.changes
            .map((c) => c.prNumber)
            .filter((p): p is string => !!p),
        });
      }

      // 2. Website changelog에서 상세 내용 가져오기
      let websiteEntries: ChangelogEntry[] = [];
      try {
        websiteEntries =
          await this.changelogCrawlerService.fetchAgGridChangelogApi();
        this.logger.log(
          `Fetched ${websiteEntries.length} versions from AG Grid changelog`,
        );
      } catch (error) {
        this.logger.warn(
          `Failed to fetch AG Grid changelog, using GitHub only: ${error}`,
        );
      }

      // Website 데이터를 버전별로 매핑
      const websiteMap = new Map<string, ChangelogEntry>();
      for (const entry of websiteEntries) {
        websiteMap.set(entry.version, entry);
      }

      // 3. 모든 버전 수집 (GitHub + Website)
      const allVersions = new Set<string>([
        ...githubMap.keys(),
        ...websiteMap.keys(),
      ]);

      for (const version of allVersions) {
        try {
          const githubData = githubMap.get(version);
          const websiteData = websiteMap.get(version);

          // 버전 존재 여부 확인
          const existingChanges = await this.versionChangeRepository.find({
            where: { libraryId: library.id, version },
          });

          if (existingChanges.length > 0) {
            if (force) {
              await this.versionChangeRepository.delete({
                libraryId: library.id,
                version,
              });
              updated++;
            } else {
              skipped++;
              continue;
            }
          }

          // Website에 상세 내용이 있는 경우
          if (websiteData && websiteData.changes.length > 0) {
            for (const change of websiteData.changes) {
              let titleKo: string | undefined;
              let descriptionKo: string | undefined;

              if (translate) {
                try {
                  const translation = await this.translateChangeItem(
                    change.title,
                    change.description,
                  );
                  titleKo = translation.titleKo;
                  descriptionKo = translation.descriptionKo;
                  translated++;
                } catch {
                  this.logger.warn(`Translation failed for ${version}`);
                }
              }

              await this.versionChangeRepository.save({
                libraryId: library.id,
                libraryName: library.name,
                version,
                changeType: change.type as ChangeType,
                category: this.detectCategory(change.title),
                title: change.title,
                description: change.description,
                titleKo,
                descriptionKo,
                // GitHub에서 가져온 메타데이터
                sourceUrl: githubData?.sourceUrl || library.changelogUrl,
                prUrl: change.prNumber
                  ? `${library.githubUrl}/pull/${change.prNumber}`
                  : undefined,
                issueUrl: change.ticketNumber
                  ? `https://ag-grid.atlassian.net/browse/${change.ticketNumber}`
                  : undefined,
              });
            }
          } else if (githubData) {
            // Website에 없으면 GitHub 데이터 사용 (기본 정보만)
            const titleKo = translate ? `${version} 버전 릴리스` : undefined;

            await this.versionChangeRepository.save({
              libraryId: library.id,
              libraryName: library.name,
              version,
              changeType: 'changed',
              category: 'other',
              title: `Release ${version}`,
              description: `AG Grid ${version} released`,
              titleKo,
              descriptionKo: translate ? '릴리스됨' : undefined,
              sourceUrl: githubData.sourceUrl,
            });
          }

          synced++;
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unknown error';
          errors.push(`${version}: ${message}`);
        }
      }

      // 최신 버전 업데이트
      const sortedVersions = Array.from(allVersions).sort((a, b) =>
        this.compareVersionNumbers(b, a),
      );
      if (sortedVersions.length > 0) {
        await this.libraryRepository.update(library.id, {
          latestVersion: sortedVersions[0],
        });
      }

      this.logger.log(
        `Hybrid sync for ${library.name}: synced=${synced}, updated=${updated}, skipped=${skipped}, translated=${translated}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      errors.push(message);
      this.logger.error(`Hybrid sync failed for ${library.name}: ${message}`);
    }

    return {
      synced,
      skipped,
      updated,
      translated,
      source: 'hybrid (github + website)',
      errors,
    };
  }

  /**
   * 웹사이트 changelog에서 버전 동기화 (AG Grid, Highcharts 등)
   */
  private async syncFromWebsite(
    library: Library,
    options: { force?: boolean; translate?: boolean } = {},
  ): Promise<{
    synced: number;
    skipped: number;
    updated: number;
    translated: number;
    source: string;
    errors: string[];
  }> {
    const { force = false, translate = false } = options;
    let synced = 0;
    let skipped = 0;
    let updated = 0;
    let translated = 0;
    const errors: string[] = [];

    try {
      let entries: ChangelogEntry[];

      // 라이브러리별 크롤러 선택
      if (library.name === 'ag-grid') {
        entries = await this.changelogCrawlerService.fetchAgGridChangelogApi();
      } else if (library.name === 'highcharts') {
        entries = await this.changelogCrawlerService.crawlHighchartsChangelog();
      } else {
        throw new Error(
          `No website crawler configured for ${library.name}. Use changelogSource: 'github' instead.`,
        );
      }

      for (const entry of entries) {
        try {
          // 버전 존재 여부 확인
          const existingChanges = await this.versionChangeRepository.find({
            where: { libraryId: library.id, version: entry.version },
          });

          if (existingChanges.length > 0) {
            if (force) {
              await this.versionChangeRepository.delete({
                libraryId: library.id,
                version: entry.version,
              });
              updated++;
            } else {
              skipped++;
              continue;
            }
          }

          // 변경사항 저장
          for (const change of entry.changes) {
            const changeType = change.type as ChangeType;
            const category = this.detectCategory(change.title);

            let titleKo: string | undefined;
            let descriptionKo: string | undefined;

            if (translate) {
              try {
                const translation = await this.translateChangeItem(
                  change.title,
                  change.description,
                );
                titleKo = translation.titleKo;
                descriptionKo = translation.descriptionKo;
                translated++;
              } catch {
                this.logger.warn(
                  `Translation failed for ${entry.version}: ${change.title}`,
                );
              }
            }

            await this.versionChangeRepository.save({
              libraryId: library.id,
              libraryName: library.name,
              version: entry.version,
              changeType,
              category,
              title: change.title,
              description: change.description,
              titleKo,
              descriptionKo,
              sourceUrl: library.changelogUrl || library.officialUrl,
              issueUrl: change.ticketNumber
                ? `${library.githubUrl}/issues/${change.ticketNumber}`
                : undefined,
            });
          }

          // 변경사항이 없어도 버전은 기록
          if (entry.changes.length === 0) {
            await this.versionChangeRepository.save({
              libraryId: library.id,
              libraryName: library.name,
              version: entry.version,
              changeType: 'changed',
              category: 'other',
              title: `Release ${entry.version}`,
              description: entry.date
                ? `Released on ${entry.date}`
                : `Version ${entry.version} released`,
              titleKo: translate ? `${entry.version} 버전 릴리스` : undefined,
              descriptionKo: translate ? '릴리스됨' : undefined,
              sourceUrl: library.changelogUrl || library.officialUrl,
            });
          }

          synced++;
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unknown error';
          errors.push(`${entry.version}: ${message}`);
        }
      }

      // 최신 버전 업데이트
      if (entries.length > 0) {
        const latestVersion = entries[0].version;
        await this.libraryRepository.update(library.id, { latestVersion });
      }

      this.logger.log(
        `Website sync for ${library.name}: synced=${synced}, updated=${updated}, skipped=${skipped}, translated=${translated}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      errors.push(message);
      this.logger.error(`Website sync failed for ${library.name}: ${message}`);
    }

    return { synced, skipped, updated, translated, source: 'website', errors };
  }

  /**
   * Highcharts 전용 웹사이트 크롤링 동기화
   * https://www.highcharts.com/changelog/
   */
  private async syncHighchartsFromWebsite(
    library: Library,
    options: { force?: boolean; translate?: boolean } = {},
  ): Promise<{
    synced: number;
    skipped: number;
    updated: number;
    translated: number;
    source: string;
    errors: string[];
  }> {
    const { force = false, translate = false } = options;
    let synced = 0;
    let skipped = 0;
    let updated = 0;
    let translated = 0;
    const errors: string[] = [];

    this.logger.log(`Starting Highcharts changelog sync from website`);

    try {
      const entries =
        await this.changelogCrawlerService.crawlHighchartsChangelog();
      this.logger.log(
        `Fetched ${entries.length} versions from Highcharts changelog`,
      );

      for (const entry of entries) {
        try {
          // 버전 존재 여부 확인
          const existingChanges = await this.versionChangeRepository.find({
            where: { libraryId: library.id, version: entry.version },
          });

          if (existingChanges.length > 0) {
            if (force) {
              await this.versionChangeRepository.delete({
                libraryId: library.id,
                version: entry.version,
              });
              updated++;
            } else {
              skipped++;
              continue;
            }
          }

          // 변경사항 저장
          for (const change of entry.changes) {
            let titleKo: string | undefined;
            let descriptionKo: string | undefined;

            if (translate) {
              try {
                const translation = await this.translateChangeItem(
                  change.title,
                  change.description,
                );
                titleKo = translation.titleKo;
                descriptionKo = translation.descriptionKo;
                translated++;
              } catch {
                this.logger.warn(
                  `Translation failed for ${entry.version}: ${change.title}`,
                );
              }
            }

            await this.versionChangeRepository.save({
              libraryId: library.id,
              libraryName: library.name,
              version: entry.version,
              changeType: this.mapChangeType(change.type),
              category:
                this.mapCategory(change.category) ||
                this.detectCategory(change.title),
              title: change.title,
              description: change.description,
              titleKo,
              descriptionKo,
              sourceUrl:
                entry.sourceUrl ||
                `https://www.highcharts.com/changelog/#${entry.version}`,
              issueUrl: change.ticketNumber
                ? `https://github.com/highcharts/highcharts/issues/${change.ticketNumber}`
                : undefined,
            });
          }

          // 변경사항이 없어도 버전은 기록
          if (entry.changes.length === 0) {
            await this.versionChangeRepository.save({
              libraryId: library.id,
              libraryName: library.name,
              version: entry.version,
              changeType: 'changed',
              category: 'other',
              title: `Highcharts ${entry.version}`,
              description: entry.date
                ? `Released on ${entry.date}`
                : `Version ${entry.version} released`,
              titleKo: translate
                ? `Highcharts ${entry.version} 버전 릴리스`
                : undefined,
              descriptionKo: entry.date
                ? translate
                  ? `${entry.date}에 릴리스됨`
                  : undefined
                : undefined,
              sourceUrl: `https://www.highcharts.com/changelog/#${entry.version}`,
            });
          }

          synced++;
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unknown error';
          errors.push(`${entry.version}: ${message}`);
        }
      }

      // 최신 버전 업데이트
      if (entries.length > 0) {
        const latestVersion = entries[0].version;
        await this.libraryRepository.update(library.id, { latestVersion });
      }

      this.logger.log(
        `Highcharts website sync: synced=${synced}, updated=${updated}, skipped=${skipped}, translated=${translated}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      errors.push(message);
      this.logger.error(`Highcharts website sync failed: ${message}`);
    }

    return {
      synced,
      skipped,
      updated,
      translated,
      source: 'website (highcharts)',
      errors,
    };
  }

  /**
   * GitHub change type을 ChangeType으로 매핑
   */
  private mapChangeType(
    type: 'breaking' | 'added' | 'fixed' | 'changed' | 'deprecated' | 'removed',
  ): ChangeType {
    const mapping: Record<string, ChangeType> = {
      breaking: 'breaking',
      added: 'added',
      fixed: 'fixed',
      changed: 'changed',
      deprecated: 'deprecated',
      removed: 'removed',
    };
    return mapping[type] || 'changed';
  }

  /**
   * 문자열 카테고리를 ChangeCategory로 매핑
   */
  private mapCategory(category?: string): ChangeCategory | undefined {
    if (!category) return undefined;

    const validCategories: ChangeCategory[] = [
      'api',
      'behavior',
      'styling',
      'performance',
      'dependency',
      'configuration',
      'other',
    ];

    const lower = category.toLowerCase();

    // 직접 매칭
    if (validCategories.includes(lower as ChangeCategory)) {
      return lower as ChangeCategory;
    }

    // 유사 매핑
    if (
      lower.includes('api') ||
      lower.includes('method') ||
      lower.includes('function')
    ) {
      return 'api';
    }
    if (lower.includes('style') || lower.includes('css')) {
      return 'styling';
    }
    if (lower.includes('perf') || lower.includes('speed')) {
      return 'performance';
    }
    if (lower.includes('dep') || lower.includes('package')) {
      return 'dependency';
    }
    if (lower.includes('config') || lower.includes('option')) {
      return 'configuration';
    }

    return undefined;
  }

  /**
   * Changelog 문서에서 버전 변경사항 파싱
   */
  async parseChangelogForLibrary(libraryId: string): Promise<number> {
    const library = await this.libraryRepository.findOne({
      where: { id: libraryId },
    });
    if (!library) {
      throw new Error(`Library not found: ${libraryId}`);
    }

    // changelog 타입 문서 찾기
    const changelogDocs = await this.documentRepository.find({
      where: { libraryId, documentType: 'changelog' },
    });

    if (changelogDocs.length === 0) {
      this.logger.warn(`No changelog documents found for ${library.name}`);
      return 0;
    }

    let totalParsed = 0;

    for (const doc of changelogDocs) {
      const changes = this.parseChangelogContent(doc.content);

      for (const change of changes) {
        // 중복 체크
        const existing = await this.versionChangeRepository.findOne({
          where: {
            libraryId,
            version: change.version,
            title: change.title,
          },
        });

        if (!existing) {
          await this.versionChangeRepository.save({
            libraryId,
            ...change,
            sourceUrl: doc.url,
          });
          totalParsed++;
        }
      }
    }

    this.logger.log(
      `Parsed ${totalParsed} version changes for ${library.name}`,
    );
    return totalParsed;
  }

  /**
   * Changelog 텍스트 파싱
   */
  private parseChangelogContent(content: string): ParsedChange[] {
    const changes: ParsedChange[] = [];
    const lines = content.split('\n');

    let currentVersion = '';
    let currentSection: ChangeType = 'changed';

    // AG Grid 스타일 파싱
    const versionRegex = /^#+\s*(?:v|Version\s*)?(\d+\.\d+(?:\.\d+)?)/i;
    const sectionRegex =
      /^#+\s*(Breaking Changes?|Deprecated|Removed|Added|Changed|Fixed|Security)/i;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // 버전 헤더 감지
      const versionMatch = line.match(versionRegex);
      if (versionMatch) {
        currentVersion = versionMatch[1];
        continue;
      }

      // 섹션 헤더 감지
      const sectionMatch = line.match(sectionRegex);
      if (sectionMatch) {
        const sectionName = sectionMatch[1].toLowerCase();
        if (sectionName.includes('breaking')) {
          currentSection = 'breaking';
        } else if (sectionName.includes('deprecated')) {
          currentSection = 'deprecated';
        } else if (sectionName.includes('removed')) {
          currentSection = 'removed';
        } else if (sectionName.includes('added')) {
          currentSection = 'added';
        } else if (sectionName.includes('fixed')) {
          currentSection = 'fixed';
        } else if (sectionName.includes('security')) {
          currentSection = 'security';
        } else {
          currentSection = 'changed';
        }
        continue;
      }

      // 변경사항 항목 감지 (- 또는 * 로 시작)
      if (currentVersion && (line.startsWith('-') || line.startsWith('*'))) {
        const itemContent = line.replace(/^[-*]\s*/, '').trim();
        if (itemContent.length > 10) {
          const category = this.detectCategory(itemContent);
          const affectedApis = this.extractAffectedApis(itemContent);

          changes.push({
            version: currentVersion,
            changeType: currentSection,
            category,
            title: itemContent.substring(0, 200),
            description: itemContent,
            affectedApis,
          });
        }
      }
    }

    return changes;
  }

  /**
   * 변경사항 카테고리 감지
   */
  private detectCategory(text: string): ChangeCategory {
    const lowerText = text.toLowerCase();

    if (
      lowerText.includes('api') ||
      lowerText.includes('method') ||
      lowerText.includes('function') ||
      lowerText.includes('property')
    ) {
      return 'api';
    }
    if (
      lowerText.includes('style') ||
      lowerText.includes('css') ||
      lowerText.includes('theme')
    ) {
      return 'styling';
    }
    if (
      lowerText.includes('performance') ||
      lowerText.includes('memory') ||
      lowerText.includes('speed')
    ) {
      return 'performance';
    }
    if (
      lowerText.includes('dependency') ||
      lowerText.includes('package') ||
      lowerText.includes('npm')
    ) {
      return 'dependency';
    }
    if (
      lowerText.includes('config') ||
      lowerText.includes('option') ||
      lowerText.includes('setting')
    ) {
      return 'configuration';
    }
    if (lowerText.includes('behavior') || lowerText.includes('default')) {
      return 'behavior';
    }

    return 'other';
  }

  /**
   * 영향받는 API 추출
   */
  private extractAffectedApis(text: string): string[] {
    const apis: string[] = [];

    // 백틱으로 감싸진 코드 추출
    const codeMatches = text.match(/`([^`]+)`/g);
    if (codeMatches) {
      apis.push(...codeMatches.map((m) => m.replace(/`/g, '')));
    }

    // camelCase 또는 PascalCase 함수/메서드명 추출
    const methodMatches = text.match(
      /\b([a-z][a-zA-Z0-9]*(?:Options?|Props?|Config)?)\b/g,
    );
    if (methodMatches) {
      apis.push(
        ...methodMatches.filter(
          (m) => m.length > 3 && m !== 'the' && m !== 'and',
        ),
      );
    }

    return [...new Set(apis)].slice(0, 10);
  }

  /**
   * 두 버전 간 변경사항 비교
   */
  async compareVersions(
    libraryIdOrName: string,
    fromVersion: string,
    toVersion: string,
  ): Promise<VersionComparison> {
    // 라이브러리 찾기
    const library = await this.findLibrary(libraryIdOrName);
    if (!library) {
      throw new Error(`Library not found: ${libraryIdOrName}`);
    }

    // 버전 범위 내 모든 변경사항 조회
    const allChanges = await this.versionChangeRepository.find({
      where: { libraryId: library.id },
      order: { version: 'ASC' },
    });

    // 버전 필터링 (fromVersion 초과, toVersion 이하)
    const relevantChanges = allChanges.filter((change) => {
      return (
        this.compareVersionNumbers(change.version, fromVersion) > 0 &&
        this.compareVersionNumbers(change.version, toVersion) <= 0
      );
    });

    const breakingChanges = relevantChanges.filter(
      (c) => c.changeType === 'breaking',
    );
    const deprecations = relevantChanges.filter(
      (c) => c.changeType === 'deprecated',
    );
    const removals = relevantChanges.filter((c) => c.changeType === 'removed');
    const newFeatures = relevantChanges.filter((c) => c.changeType === 'added');
    const changes = relevantChanges.filter((c) => c.changeType === 'changed');

    const totalBreakingChanges = breakingChanges.length + removals.length;

    let migrationComplexity: 'low' | 'medium' | 'high';
    let estimatedEffort: string;

    if (totalBreakingChanges === 0) {
      migrationComplexity = 'low';
      estimatedEffort = '< 1 hour';
    } else if (totalBreakingChanges <= 5) {
      migrationComplexity = 'medium';
      estimatedEffort = '1-4 hours';
    } else {
      migrationComplexity = 'high';
      estimatedEffort = '> 1 day';
    }

    return {
      fromVersion,
      toVersion,
      breakingChanges,
      deprecations,
      removals,
      newFeatures,
      changes,
      totalBreakingChanges,
      migrationComplexity,
      estimatedEffort,
    };
  }

  /**
   * 사용자 코드와 버전 변경사항 충돌 분석
   */
  async analyzeConflicts(
    libraryIdOrName: string,
    fromVersion: string,
    toVersion: string,
    userCode: string,
  ): Promise<ConflictAnalysis> {
    const comparison = await this.compareVersions(
      libraryIdOrName,
      fromVersion,
      toVersion,
    );

    const conflicts: ConflictAnalysis['conflicts'] = [];

    // Breaking changes와 사용자 코드 비교
    for (const change of [
      ...comparison.breakingChanges,
      ...comparison.removals,
    ]) {
      for (const api of change.affectedApis || []) {
        if (userCode.includes(api)) {
          conflicts.push({
            api,
            currentUsage: this.extractUsageContext(userCode, api),
            issue: change.description,
            severity: change.changeType === 'removed' ? 'error' : 'warning',
            suggestion:
              change.migrationGuide ||
              `${api}의 사용 방식이 변경되었습니다. 공식 문서를 확인하세요.`,
          });
        }
      }
    }

    // Deprecated 항목 체크
    for (const change of comparison.deprecations) {
      for (const api of change.affectedApis || []) {
        if (userCode.includes(api)) {
          conflicts.push({
            api,
            currentUsage: this.extractUsageContext(userCode, api),
            issue: `${api}는 deprecated되었습니다. ${change.description}`,
            severity: 'warning',
            suggestion: change.migrationGuide || '대체 API를 사용하세요.',
          });
        }
      }
    }

    const hasConflicts = conflicts.length > 0;
    const errorCount = conflicts.filter((c) => c.severity === 'error').length;
    const safeToUpgrade = errorCount === 0;

    const recommendations: string[] = [];
    if (errorCount > 0) {
      recommendations.push(
        `⚠️ ${errorCount}개의 critical 변경사항이 있습니다. 업그레이드 전 코드 수정이 필요합니다.`,
      );
    }
    if (comparison.deprecations.length > 0) {
      recommendations.push(
        `📋 ${comparison.deprecations.length}개의 deprecated API가 있습니다. 향후 버전에서 제거될 예정입니다.`,
      );
    }
    if (safeToUpgrade && !hasConflicts) {
      recommendations.push('✅ 충돌 없이 안전하게 업그레이드할 수 있습니다.');
    }

    return {
      hasConflicts,
      conflicts,
      safeToUpgrade,
      recommendations,
    };
  }

  /**
   * 코드에서 API 사용 컨텍스트 추출
   */
  private extractUsageContext(code: string, api: string): string {
    const lines = code.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(api)) {
        return lines[i].trim().substring(0, 100);
      }
    }
    return '';
  }

  /**
   * 라이브러리 찾기 (ID 또는 이름)
   */
  private async findLibrary(idOrName: string): Promise<Library | null> {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrName,
      );

    if (isUuid) {
      return this.libraryRepository.findOne({ where: { id: idOrName } });
    }
    return this.libraryRepository.findOne({ where: { name: idOrName } });
  }

  /**
   * 버전 번호 비교 (semver 스타일)
   */
  private compareVersionNumbers(v1: string, v2: string): number {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);

    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;
      if (p1 > p2) return 1;
      if (p1 < p2) return -1;
    }
    return 0;
  }

  /**
   * 특정 버전의 변경사항 조회
   */
  async getVersionChanges(
    libraryIdOrName: string,
    version?: string,
    changeType?: ChangeType,
  ): Promise<VersionChange[]> {
    const library = await this.findLibrary(libraryIdOrName);
    if (!library) {
      throw new Error(`Library not found: ${libraryIdOrName}`);
    }

    const where: Record<string, unknown> = { libraryId: library.id };
    if (version) where.version = version;
    if (changeType) where.changeType = changeType;

    return this.versionChangeRepository.find({
      where,
      order: { version: 'DESC', createdAt: 'DESC' },
    });
  }

  /**
   * 라이브러리의 모든 버전 목록
   */
  async getVersionList(libraryIdOrName: string): Promise<string[]> {
    const library = await this.findLibrary(libraryIdOrName);
    if (!library) {
      throw new Error(`Library not found: ${libraryIdOrName}`);
    }

    const result = await this.versionChangeRepository
      .createQueryBuilder('vc')
      .select('DISTINCT vc.version', 'version')
      .where('vc.libraryId = :libraryId', { libraryId: library.id })
      .orderBy('vc.version', 'DESC')
      .getRawMany();

    return result.map((r) => r.version);
  }

  /**
   * 시드 데이터: 미리 정의된 버전 변경사항 저장
   */
  async seedVersionChanges(): Promise<number> {
    const seedData = this.getVersionSeedData();
    let count = 0;

    for (const item of seedData) {
      const library = await this.libraryRepository.findOne({
        where: { name: item.libraryName },
      });

      if (!library) {
        this.logger.warn(`Library not found: ${item.libraryName}`);
        continue;
      }

      for (const change of item.changes) {
        // 중복 체크
        const existing = await this.versionChangeRepository.findOne({
          where: {
            libraryId: library.id,
            version: change.version,
            title: change.title,
          },
        });

        if (!existing) {
          await this.versionChangeRepository.save({
            libraryId: library.id,
            version: change.version,
            changeType: change.changeType,
            category: change.category || 'other',
            title: change.title,
            description: change.description || change.title,
          });
          count++;
        }
      }
    }

    this.logger.log(`Seeded ${count} version changes`);
    return count;
  }

  /**
   * 시드 데이터 정의
   */
  private getVersionSeedData() {
    return [
      {
        libraryName: 'ag-grid',
        changes: [
          {
            version: '34.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'dependency' as ChangeCategory,
            title: 'React 18+ 필수',
            description: 'React 17 이하 버전 지원 중단',
          },
          {
            version: '34.0.0',
            changeType: 'added' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'Integrated Charts 개선',
            description: '차트 통합 기능 대폭 개선',
          },
          {
            version: '33.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'gridOptions 일부 속성 제거',
            description: 'suppressRowTransform 등 deprecated 속성 제거',
          },
          {
            version: '32.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'Column API 변경',
            description: 'columnApi가 gridApi로 통합됨',
          },
          {
            version: '31.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'configuration' as ChangeCategory,
            title: 'License Key 형식 변경',
            description: '새로운 라이센스 키 형식 적용 필요',
          },
          {
            version: '30.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'dependency' as ChangeCategory,
            title: 'ESM Only',
            description: 'CommonJS 빌드 제거, ESM만 지원',
          },
          {
            version: '30.0.0',
            changeType: 'added' as ChangeType,
            category: 'styling' as ChangeCategory,
            title: 'Theming System 개편',
            description: 'CSS Variables 기반 테마 시스템',
          },
        ],
      },
      {
        libraryName: 'highcharts',
        changes: [
          {
            version: '11.4.0',
            changeType: 'added' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'Treegraph 시리즈 추가',
            description: '새로운 트리 구조 시각화',
          },
          {
            version: '11.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'dependency' as ChangeCategory,
            title: 'IE11 지원 중단',
            description: 'Internet Explorer 완전 지원 중단',
          },
          {
            version: '11.0.0',
            changeType: 'added' as ChangeType,
            category: 'dependency' as ChangeCategory,
            title: 'ES Modules 지원',
            description: '모던 번들러와의 호환성 개선',
          },
          {
            version: '10.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'TypeScript 타입 정의 변경',
            description: '일부 인터페이스 구조 변경',
          },
        ],
      },
      {
        libraryName: 'tanstack-query',
        changes: [
          {
            version: '5.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'cacheTime → gcTime 변경',
            description: '캐시 관련 옵션명 변경',
          },
          {
            version: '5.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'useQuery 반환값 변경',
            description: 'isLoading 대신 isPending 사용',
          },
          {
            version: '5.0.0',
            changeType: 'added' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'Suspense 기본 지원',
            description: 'useSuspenseQuery 추가',
          },
          {
            version: '4.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'dependency' as ChangeCategory,
            title: 'react-query → @tanstack/react-query',
            description: '패키지명 변경',
          },
        ],
      },
      {
        libraryName: 'trpc',
        changes: [
          {
            version: '11.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'httpBatchLink 기본값 변경',
            description: '배치 링크 동작 방식 변경',
          },
          {
            version: '11.0.0',
            changeType: 'added' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'Server Actions 지원',
            description: 'Next.js Server Actions와 통합',
          },
          {
            version: '10.0.0',
            changeType: 'breaking' as ChangeType,
            category: 'api' as ChangeCategory,
            title: 'Procedure 문법 변경',
            description: 'router 정의 방식 변경',
          },
        ],
      },
    ];
  }

  /**
   * 모든 라이브러리의 버전 변경사항 요약
   */
  async getAllVersionsSummary(): Promise<
    {
      libraryName: string;
      libraryDisplayName: string;
      latestVersion: string;
      totalChanges: number;
      breakingChanges: number;
      versions: { version: string; date: string; changeCount: number }[];
    }[]
  > {
    const libraries = await this.libraryRepository.find({
      where: { isActive: true },
    });

    const summaries = [];

    for (const library of libraries) {
      const changes = await this.versionChangeRepository.find({
        where: { libraryId: library.id },
      });

      const versionMap = new Map<string, number>();
      let breakingCount = 0;

      for (const change of changes) {
        versionMap.set(
          change.version,
          (versionMap.get(change.version) || 0) + 1,
        );
        if (
          change.changeType === 'breaking' ||
          change.changeType === 'removed'
        ) {
          breakingCount++;
        }
      }

      const versions = Array.from(versionMap.entries())
        .map(([version, count]) => ({
          version,
          date: '', // 추후 날짜 정보 추가 가능
          changeCount: count,
        }))
        .sort((a, b) => this.compareVersionNumbers(b.version, a.version));

      summaries.push({
        libraryName: library.name,
        libraryDisplayName: library.displayName,
        latestVersion: library.latestVersion || '',
        totalChanges: changes.length,
        breakingChanges: breakingCount,
        versions,
      });
    }

    return summaries;
  }

  /**
   * Breaking Changes 요약
   */
  async getBreakingChangesSummary(
    libraryIdOrName: string,
    fromVersion: string,
    toVersion: string,
  ): Promise<{
    total: number;
    byCategory: Record<string, number>;
    affectedApis: string[];
    criticalChanges: VersionChange[];
  }> {
    const comparison = await this.compareVersions(
      libraryIdOrName,
      fromVersion,
      toVersion,
    );

    const allBreaking = [...comparison.breakingChanges, ...comparison.removals];

    const byCategory: Record<string, number> = {};
    const affectedApis: Set<string> = new Set();

    for (const change of allBreaking) {
      byCategory[change.category] = (byCategory[change.category] || 0) + 1;
      change.affectedApis?.forEach((api) => affectedApis.add(api));
    }

    // 가장 중요한 변경사항 (removed 우선)
    const criticalChanges = allBreaking
      .sort((a, b) => {
        if (a.changeType === 'removed' && b.changeType !== 'removed') return -1;
        if (a.changeType !== 'removed' && b.changeType === 'removed') return 1;
        return 0;
      })
      .slice(0, 10);

    return {
      total: allBreaking.length,
      byCategory,
      affectedApis: [...affectedApis],
      criticalChanges,
    };
  }

  /**
   * 특정 버전의 상세 정보 조회
   */
  async getVersionDetail(
    libraryIdOrName: string,
    version: string,
  ): Promise<{
    library: { name: string; displayName: string };
    version: string;
    changes: VersionChange[];
    stats: { total: number; breaking: number; added: number; fixed: number };
  } | null> {
    const library = await this.findLibrary(libraryIdOrName);
    if (!library) return null;

    const changes = await this.versionChangeRepository.find({
      where: { libraryId: library.id, version },
      order: { changeType: 'ASC' },
    });

    if (changes.length === 0) return null;

    const stats = {
      total: changes.length,
      breaking: changes.filter(
        (c) => c.changeType === 'breaking' || c.changeType === 'removed',
      ).length,
      added: changes.filter((c) => c.changeType === 'added').length,
      fixed: changes.filter((c) => c.changeType === 'fixed').length,
    };

    return {
      library: { name: library.name, displayName: library.displayName },
      version,
      changes,
      stats,
    };
  }

  /**
   * 특정 버전의 변경사항을 한국어로 번역
   */
  async translateVersion(
    libraryIdOrName: string,
    version: string,
  ): Promise<{ translated: number; skipped: number }> {
    const library = await this.findLibrary(libraryIdOrName);
    if (!library) {
      throw new Error(`Library not found: ${libraryIdOrName}`);
    }

    const changes = await this.versionChangeRepository.find({
      where: { libraryId: library.id, version },
    });

    let translated = 0;
    let skipped = 0;

    for (const change of changes) {
      // 이미 번역되어 있으면 스킵
      if (change.titleKo && change.descriptionKo) {
        skipped++;
        continue;
      }

      try {
        const prompt = `다음 소프트웨어 변경사항을 개발자가 이해하기 쉽게 한국어로 번역해주세요.
기술 용어(API 이름, 함수명, 옵션명 등)는 번역하지 말고 그대로 유지하세요.
간결하고 명확하게 번역해주세요.

제목: ${change.title}
설명: ${change.description}

JSON 형식으로 응답해주세요:
{"titleKo": "번역된 제목", "descriptionKo": "번역된 설명"}`;

        const response = await this.llm.invoke(prompt);
        const content =
          typeof response.content === 'string'
            ? response.content
            : JSON.stringify(response.content);

        // JSON 파싱
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            titleKo: string;
            descriptionKo: string;
          };

          await this.versionChangeRepository.update(change.id, {
            titleKo: parsed.titleKo,
            descriptionKo: parsed.descriptionKo,
          });

          translated++;
        }
      } catch (error) {
        this.logger.warn(`Failed to translate change ${change.id}: ${error}`);
      }

      // Rate limit 방지
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    this.logger.log(
      `Translation for ${library.name} v${version}: translated=${translated}, skipped=${skipped}`,
    );

    return { translated, skipped };
  }

  /**
   * 라이브러리의 모든 버전 번역
   */
  async translateAllVersions(
    libraryIdOrName: string,
  ): Promise<{ totalTranslated: number; totalSkipped: number }> {
    const versions = await this.getVersionList(libraryIdOrName);

    let totalTranslated = 0;
    let totalSkipped = 0;

    for (const version of versions) {
      const result = await this.translateVersion(libraryIdOrName, version);
      totalTranslated += result.translated;
      totalSkipped += result.skipped;
    }

    return { totalTranslated, totalSkipped };
  }

  /**
   * SSG용: 모든 버전 목록 (라이브러리별)
   */
  async getAllVersionsForSSG(): Promise<
    { libraryName: string; versions: string[] }[]
  > {
    const libraries = await this.libraryRepository.find({
      where: { isActive: true },
    });

    const result = [];

    for (const library of libraries) {
      const versions = await this.getVersionList(library.name);
      result.push({
        libraryName: library.name,
        versions,
      });
    }

    return result;
  }
}
