import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { OpenAIEmbeddings } from '@langchain/openai';
import { GitHubService, GitHubIssue } from './github.service';
import { Library } from '../database/entities/library.entity';

interface IssueMetadata {
  libraryName: string;
  libraryDisplayName: string;
  issueNumber: number;
  title: string;
  url: string;
  state: 'open' | 'closed';
  labels: string[];
  reactions: number;
  comments: number;
  author: string;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class GithubIssueService implements OnModuleInit {
  private readonly logger = new Logger(GithubIssueService.name);
  private embeddings: OpenAIEmbeddings;
  private chromaUrl: string;
  private collectionName = 'github_issues';
  private collectionId: string | null = null;
  private isInitialized = false;

  constructor(
    private readonly githubService: GitHubService,
    private readonly configService: ConfigService,
    @InjectRepository(Library)
    private readonly libraryRepository: Repository<Library>,
  ) {
    this.chromaUrl =
      this.configService.get<string>('chromaUrl') || 'http://localhost:8000';

    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: this.configService.get<string>('openaiApiKey'),
      modelName: 'text-embedding-3-small', // 비용 효율적인 모델
    });
  }

  async onModuleInit() {
    try {
      await this.ensureCollection();
      this.isInitialized = true;
      this.logger.log('GitHub Issue Service initialized');
    } catch (error) {
      this.logger.warn(`Failed to initialize GitHub Issue Service: ${error}`);
    }
  }

  /**
   * Chroma 컬렉션 존재 확인 및 생성
   */
  private async ensureCollection(): Promise<void> {
    try {
      // 컬렉션 목록에서 찾기
      const collectionsRes = await fetch(
        `${this.chromaUrl}/api/v2/tenants/default_tenant/databases/default_database/collections`,
      );

      if (!collectionsRes.ok) {
        throw new Error(`Failed to fetch collections: ${collectionsRes.status}`);
      }

      const collections = (await collectionsRes.json()) as Array<{
        id: string;
        name: string;
      }>;

      let collection = collections.find((c) => c.name === this.collectionName);

      if (!collection) {
        // 컬렉션 생성
        const createRes = await fetch(
          `${this.chromaUrl}/api/v2/tenants/default_tenant/databases/default_database/collections`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: this.collectionName,
              metadata: { description: 'GitHub Issues for DevDocs AI' },
            }),
          },
        );

        if (!createRes.ok) {
          throw new Error(`Failed to create collection: ${createRes.status}`);
        }

        const created = (await createRes.json()) as { id: string; name: string };
        collection = created;
        this.logger.log(`Created collection: ${this.collectionName} (id: ${collection.id})`);
      } else {
        this.logger.log(`Found existing collection: ${this.collectionName} (id: ${collection.id})`);
      }

      this.collectionId = collection.id;
    } catch (error) {
      this.logger.error(`Failed to ensure collection: ${error}`);
      throw error;
    }
  }

  /**
   * 15일마다 자동 동기화 (새벽 3시)
   */
  @Cron('0 3 1,16 * *') // 매월 1일, 16일 새벽 3시
  async scheduledSync() {
    this.logger.log('Starting scheduled GitHub Issues sync (every 15 days)');
    try {
      const result = await this.syncAllLibraries();
      this.logger.log(
        `Scheduled sync completed: ${result.totalIssues} issues from ${result.libraries.length} libraries`,
      );
    } catch (error) {
      this.logger.error(`Scheduled sync failed: ${error}`);
    }
  }

  /**
   * 모든 라이브러리의 Issues 동기화
   * @param minReactions 최소 반응 수 (기본값: 0 = 모든 이슈)
   * @param maxPages 최대 페이지 수 (기본값: 0 = 무제한)
   */
  async syncAllLibraries(
    options: { minReactions?: number; maxPages?: number } = {},
  ): Promise<{
    libraries: { name: string; issueCount: number; error?: string }[];
    totalIssues: number;
  }> {
    const { minReactions = 0, maxPages = 0 } = options;

    const libraries = await this.libraryRepository.find({
      where: { isActive: true },
    });

    const results: { name: string; issueCount: number; error?: string }[] = [];
    let totalIssues = 0;

    for (const library of libraries) {
      if (!library.githubUrl) {
        results.push({
          name: library.name,
          issueCount: 0,
          error: 'No GitHub URL configured',
        });
        continue;
      }

      try {
        const count = await this.syncLibraryIssues(library, {
          minReactions,
          maxPages,
        });
        results.push({ name: library.name, issueCount: count });
        totalIssues += count;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';
        results.push({ name: library.name, issueCount: 0, error: message });
        this.logger.error(
          `Failed to sync issues for ${library.name}: ${message}`,
        );
      }

      // Rate limit 방지
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    return { libraries: results, totalIssues };
  }

  /**
   * 특정 라이브러리의 Issues 동기화
   * @param minReactions 최소 반응 수 (기본값: 0 = 모든 이슈)
   * @param maxPages 최대 페이지 수 (기본값: 0 = 무제한, 페이지당 100개)
   */
  async syncLibraryIssues(
    library: Library,
    options: { minReactions?: number; maxPages?: number } = {},
  ): Promise<number> {
    const { minReactions = 0, maxPages = 0 } = options;

    if (!library.githubUrl) {
      throw new Error(`No GitHub URL for library: ${library.name}`);
    }

    this.logger.log(
      `Syncing issues for ${library.name} from ${library.githubUrl}`,
    );

    // GitHub에서 Issues 가져오기
    const issues = await this.githubService.fetchIssuesFromUrl(
      library.githubUrl,
      {
        state: 'all',
        maxPages,
        minReactions,
      },
    );

    if (issues.length === 0) {
      this.logger.log(`No issues found for ${library.name}`);
      return 0;
    }

    // 기존 라이브러리 이슈 삭제 후 재저장
    await this.deleteLibraryIssues(library.name);

    // 벡터화 및 저장
    await this.vectorizeAndSaveIssues(issues, library);

    this.logger.log(`Synced ${issues.length} issues for ${library.name}`);

    return issues.length;
  }

  /**
   * 라이브러리의 기존 이슈 삭제
   */
  private async deleteLibraryIssues(libraryName: string): Promise<void> {
    if (!this.collectionId) {
      await this.ensureCollection();
    }

    try {
      // Chroma에서 해당 라이브러리의 모든 이슈 삭제
      await fetch(
        `${this.chromaUrl}/api/v2/tenants/default_tenant/databases/default_database/collections/${this.collectionId}/delete`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            where: { libraryName: { $eq: libraryName } },
          }),
        },
      );
    } catch (error) {
      this.logger.warn(
        `Failed to delete existing issues for ${libraryName}: ${error}`,
      );
    }
  }

  /**
   * Issues 벡터화 및 Chroma에 저장
   */
  private async vectorizeAndSaveIssues(
    issues: GitHubIssue[],
    library: Library,
  ): Promise<void> {
    const batchSize = 50;

    for (let i = 0; i < issues.length; i += batchSize) {
      const batch = issues.slice(i, i + batchSize);

      // 임베딩 생성용 텍스트
      const documents = batch.map((issue) => {
        const labels = issue.labels.map((l) => l.name).join(', ');
        return `[${library.displayName}] ${issue.title}\n\nLabels: ${labels}\n\n${issue.body || ''}`.substring(
          0,
          8000,
        ); // 토큰 제한
      });

      // 임베딩 생성
      const embeddings = await this.embeddings.embedDocuments(documents);

      // 메타데이터 준비
      const ids = batch.map((issue) => `${library.name}-issue-${issue.number}`);
      const metadatas: IssueMetadata[] = batch.map((issue) => ({
        libraryName: library.name,
        libraryDisplayName: library.displayName,
        issueNumber: issue.number,
        title: issue.title,
        url: issue.html_url,
        state: issue.state,
        labels: issue.labels.map((l) => l.name),
        reactions: issue.reactions.total_count,
        comments: issue.comments,
        author: issue.user.login,
        createdAt: issue.created_at,
        updatedAt: issue.updated_at,
      }));

      // 컬렉션 ID 확인
      if (!this.collectionId) {
        await this.ensureCollection();
      }

      // Chroma에 저장
      const addRes = await fetch(
        `${this.chromaUrl}/api/v2/tenants/default_tenant/databases/default_database/collections/${this.collectionId}/add`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ids,
            embeddings,
            documents,
            metadatas,
          }),
        },
      );

      if (!addRes.ok) {
        const errorText = await addRes.text();
        throw new Error(
          `Failed to add issues to Chroma: ${addRes.status} ${addRes.statusText} - ${errorText}`,
        );
      }

      this.logger.debug(
        `Saved batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(issues.length / batchSize)} for ${library.name}`,
      );
    }
  }

  /**
   * 유사 이슈 검색
   */
  async searchSimilarIssues(
    query: string,
    options: {
      libraryName?: string;
      topK?: number;
      state?: 'open' | 'closed' | 'all';
    } = {},
  ): Promise<
    {
      issue: IssueMetadata;
      similarity: number;
      content: string;
    }[]
  > {
    const { libraryName, topK = 5, state = 'all' } = options;

    if (!this.isInitialized) {
      this.logger.warn('GitHub Issue Service not initialized');
      return [];
    }

    try {
      // 쿼리 임베딩 생성
      const queryEmbedding = await this.embeddings.embedQuery(query);

      // where 조건 구성
      const whereConditions: Record<string, unknown> = {};
      if (libraryName) {
        whereConditions['libraryName'] = { $eq: libraryName };
      }
      if (state !== 'all') {
        whereConditions['state'] = { $eq: state };
      }

      // 컬렉션 ID 확인
      if (!this.collectionId) {
        await this.ensureCollection();
      }

      // Chroma 검색
      const response = await fetch(
        `${this.chromaUrl}/api/v2/tenants/default_tenant/databases/default_database/collections/${this.collectionId}/query`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query_embeddings: [queryEmbedding],
            n_results: topK,
            where:
              Object.keys(whereConditions).length > 0
                ? whereConditions
                : undefined,
            include: ['documents', 'metadatas', 'distances'],
          }),
        },
      );

      if (!response.ok) {
        throw new Error(`Chroma query failed: ${response.status}`);
      }

      const result = await response.json();

      if (!result.ids?.[0] || result.ids[0].length === 0) {
        return [];
      }

      // 결과 매핑
      return result.ids[0].map((id: string, idx: number) => ({
        issue: result.metadatas[0][idx] as IssueMetadata,
        similarity: 1 - (result.distances?.[0]?.[idx] || 0), // distance를 similarity로 변환
        content: result.documents[0][idx] as string,
      }));
    } catch (error) {
      this.logger.error(`Failed to search issues: ${error}`);
      return [];
    }
  }

  /**
   * 컬렉션 통계 조회
   */
  async getStats(): Promise<{
    totalIssues: number;
    byLibrary: { name: string; count: number }[];
  }> {
    try {
      // 컬렉션 ID가 없으면 먼저 찾기
      if (!this.collectionId) {
        await this.ensureCollection();
      }

      if (!this.collectionId) {
        this.logger.warn(`Collection ID not found for ${this.collectionName}`);
        return { totalIssues: 0, byLibrary: [] };
      }

      // 컬렉션 카운트 조회
      const countRes = await fetch(
        `${this.chromaUrl}/api/v2/tenants/default_tenant/databases/default_database/collections/${this.collectionId}/count`,
      );

      if (!countRes.ok) {
        const errorText = await countRes.text();
        this.logger.error(
          `Failed to fetch count: ${countRes.status} ${countRes.statusText} - ${errorText}`,
        );
        return { totalIssues: 0, byLibrary: [] };
      }

      const countData = await countRes.json();
      // Chroma v2 API는 숫자를 직접 반환하거나 객체로 반환할 수 있음
      const totalIssues =
        typeof countData === 'number' ? countData : countData.count || 0;

      this.logger.debug(`Total issues count: ${totalIssues}`);

      // 라이브러리별 통계는 별도 쿼리 필요 (간단히 total만 반환)
      return {
        totalIssues,
        byLibrary: [], // TODO: 라이브러리별 카운트 구현
      };
    } catch (error) {
      this.logger.error(`Failed to get stats: ${error}`);
      if (error instanceof Error) {
        this.logger.error(`Error stack: ${error.stack}`);
      }
      return { totalIssues: 0, byLibrary: [] };
    }
  }
}
