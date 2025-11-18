import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  VersionChange,
  ChangeType,
  ChangeCategory,
} from '../database/entities/version-change.entity';
import { Library } from '../database/entities/library.entity';
import { Document } from '../database/entities/document.entity';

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

  constructor(
    @InjectRepository(VersionChange)
    private versionChangeRepository: Repository<VersionChange>,
    @InjectRepository(Library)
    private libraryRepository: Repository<Library>,
    @InjectRepository(Document)
    private documentRepository: Repository<Document>,
  ) {}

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
}
