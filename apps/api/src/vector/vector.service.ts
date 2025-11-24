import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Pinecone, Index, RecordMetadata } from '@pinecone-database/pinecone';
import { Chroma } from '@langchain/community/vectorstores/chroma';
import { OpenAIEmbeddings } from '@langchain/openai';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { Document as LangDocument } from '@langchain/core/documents';
import { Document, Library } from '../database/entities';

type VectorStoreType = 'chroma' | 'pinecone';

interface VectorMetadata extends RecordMetadata {
  documentId: string;
  libraryId: string;
  libraryName: string;
  title: string;
  url: string;
  documentType: string;
  frameworks: string;
  chunkIndex: number;
  totalChunks: number;
  content: string;
}

export interface SearchResult {
  documentId: string;
  libraryName: string;
  title: string;
  url: string;
  content: string;
  score: number;
  documentType: string;
}

@Injectable()
export class VectorService implements OnModuleInit {
  private readonly logger = new Logger(VectorService.name);
  private vectorStoreType: VectorStoreType;

  // Pinecone
  private pinecone: Pinecone | null = null;
  private pineconeIndex: Index<VectorMetadata> | null = null;

  // Chroma
  private chromaStore: Chroma | null = null;
  private chromaCollectionName: string;

  // Common
  private embeddings: OpenAIEmbeddings;
  private textSplitter: RecursiveCharacterTextSplitter;

  constructor(
    @InjectRepository(Document)
    private documentRepository: Repository<Document>,
    @InjectRepository(Library)
    private libraryRepository: Repository<Library>,
    private configService: ConfigService,
  ) {
    // 벡터 스토어 타입 선택 (기본값: chroma)
    this.vectorStoreType =
      (this.configService.get<string>('vectorStore.type') as VectorStoreType) ||
      'chroma';

    this.chromaCollectionName =
      this.configService.get<string>('vectorStore.chromaCollection') ||
      'doc-assistant';

    // 임베딩 모델 설정
    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: this.configService.get<string>('openai.apiKey'),
      modelName: 'text-embedding-3-large',
    });

    // 텍스트 분할 설정
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1500,
      chunkOverlap: 200,
      separators: ['\n\n', '\n', '. ', ', ', ' ', ''],
    });
  }

  async onModuleInit() {
    if (this.vectorStoreType === 'pinecone') {
      await this.initPinecone();
    } else {
      await this.initChroma();
    }
  }

  private async initPinecone() {
    try {
      this.pinecone = new Pinecone({
        apiKey: this.configService.get<string>('pinecone.apiKey') || '',
      });

      const indexName =
        this.configService.get<string>('pinecone.index') || 'doc-assistant';
      this.pineconeIndex = this.pinecone.index<VectorMetadata>(indexName);

      const stats = await this.pineconeIndex.describeIndexStats();
      this.logger.log(
        `✅ Connected to Pinecone index: ${indexName} (${stats.totalRecordCount || 0} vectors)`,
      );
    } catch (error) {
      this.logger.error('Failed to connect to Pinecone', error);
    }
  }

  private async initChroma() {
    try {
      const chromaUrl =
        this.configService.get<string>('vectorStore.chromaUrl') ||
        'http://localhost:8000';

      this.chromaStore = await Chroma.fromExistingCollection(this.embeddings, {
        collectionName: this.chromaCollectionName,
        url: chromaUrl,
      });

      this.logger.log(
        `✅ Connected to Chroma collection: ${this.chromaCollectionName}`,
      );
    } catch {
      // 컬렉션이 없으면 새로 생성
      this.logger.log(
        `Creating new Chroma collection: ${this.chromaCollectionName}`,
      );
      const chromaUrl =
        this.configService.get<string>('vectorStore.chromaUrl') ||
        'http://localhost:8000';

      this.chromaStore = new Chroma(this.embeddings, {
        collectionName: this.chromaCollectionName,
        url: chromaUrl,
      });

      this.logger.log(
        `✅ Created Chroma collection: ${this.chromaCollectionName}`,
      );
    }
  }

  /**
   * 단일 문서를 벡터화하여 저장
   */
  async vectorizeDocument(documentId: string): Promise<number> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
      relations: ['library'],
    });

    if (!document) {
      throw new Error(`Document not found: ${documentId}`);
    }

    const contentLength = document.content?.length || 0;
    const estimatedChunks = Math.ceil(contentLength / (1500 - 200)); // chunkSize - chunkOverlap

    this.logger.log(
      `Vectorizing document: ${document.title} (${(contentLength / 1024).toFixed(2)} KB, estimated ~${estimatedChunks} chunks)`,
    );

    // Chunk에 제목과 컨텍스트 정보 추가 (검색 정확도 향상)
    const contentWithContext = `Title: ${document.title}\n\n${document.content}`;

    const chunks = await this.textSplitter.splitDocuments([
      new LangDocument({
        pageContent: contentWithContext,
        metadata: {
          documentId: document.id,
          title: document.title,
          url: document.url,
          libraryName: document.library?.name || '',
          documentType: document.documentType,
        },
      }),
    ]);

    this.logger.log(
      `Split into ${chunks.length} chunks (content: ${(contentLength / 1024).toFixed(2)} KB, avg chunk: ${(contentLength / chunks.length).toFixed(0)} chars)`,
    );

    if (this.vectorStoreType === 'pinecone') {
      await this.vectorizeWithPinecone(document, chunks);
    } else {
      await this.vectorizeWithChroma(document, chunks);
    }

    await this.documentRepository.update(documentId, {
      isVectorized: true,
      vectorId: `${document.id}_chunk_0`,
      chunkCount: chunks.length,
    });

    this.logger.log(
      `✅ Vectorized document "${document.title}": ${chunks.length} chunks`,
    );
    return chunks.length;
  }

  private async vectorizeWithPinecone(
    document: Document,
    chunks: LangDocument[],
  ) {
    if (!this.pineconeIndex) throw new Error('Pinecone not initialized');

    const vectors = await Promise.all(
      chunks.map(async (chunk, index) => {
        const embedding = await this.embeddings.embedQuery(chunk.pageContent);
        const vectorId = `${document.id}_chunk_${index}`;

        return {
          id: vectorId,
          values: embedding,
          metadata: {
            documentId: document.id,
            libraryId: document.libraryId,
            libraryName: document.library?.name || '',
            title: document.title,
            url: document.url,
            documentType: document.documentType,
            frameworks: document.frameworks?.join(',') || '',
            chunkIndex: index,
            totalChunks: chunks.length,
            content: chunk.pageContent.substring(0, 2000),
          } as VectorMetadata,
        };
      }),
    );

    const batchSize = 100;
    for (let i = 0; i < vectors.length; i += batchSize) {
      const batch = vectors.slice(i, i + batchSize);
      await this.pineconeIndex.upsert(batch);
    }
  }

  private async vectorizeWithChroma(
    document: Document,
    chunks: LangDocument[],
  ) {
    if (!this.chromaStore) throw new Error('Chroma not initialized');

    const docsWithMetadata = chunks.map((chunk, index) => {
      return new LangDocument({
        pageContent: chunk.pageContent,
        metadata: {
          documentId: document.id,
          libraryId: document.libraryId,
          libraryName: document.library?.name || '',
          title: document.title,
          url: document.url,
          documentType: document.documentType,
          frameworks: document.frameworks?.join(',') || '',
          chunkIndex: index,
          totalChunks: chunks.length,
        },
      });
    });

    const ids = chunks.map((_, index) => `${document.id}_chunk_${index}`);
    await this.chromaStore.addDocuments(docsWithMetadata, { ids });
  }

  /**
   * 모든 미벡터화 문서를 벡터화
   */
  async vectorizeAllDocuments(
    libraryId?: string,
  ): Promise<{ total: number; vectorized: number; failed: number }> {
    const where: Record<string, unknown> = { isVectorized: false };
    if (libraryId) {
      where.libraryId = libraryId;
    }

    const documents = await this.documentRepository.find({ where });
    let vectorized = 0;
    let failed = 0;

    this.logger.log(`Starting vectorization of ${documents.length} documents`);

    for (const doc of documents) {
      try {
        await this.vectorizeDocument(doc.id);
        vectorized++;
        this.logger.log(`Progress: ${vectorized}/${documents.length}`);
      } catch (error) {
        failed++;
        this.logger.error(`Failed to vectorize document ${doc.id}`, error);
      }
    }

    this.logger.log(
      `✅ Vectorization complete: ${vectorized} success, ${failed} failed`,
    );
    return { total: documents.length, vectorized, failed };
  }

  /**
   * 쿼리 전처리: 정규화 및 불용어 제거
   */
  private preprocessQuery(query: string): string {
    // 공백 정규화
    let normalized = query.trim().replace(/\s+/g, ' ');

    // 한글 조사/어미 제거 (간단한 버전)
    // "서버에서 사용하기" -> "서버 사용"
    const koreanParticles = /[은는이가을를에서의과와도로부터까지]/g;
    normalized = normalized.replace(koreanParticles, ' ');

    // 불용어 제거 (한글)
    const stopWords = [
      '방법',
      '사용',
      '하기',
      '하는',
      '하는데',
      '하려면',
      '할',
      '해',
      '이',
      '가',
      '을',
      '를',
      '의',
      '에',
      '에서',
    ];
    const words = normalized.split(/\s+/);
    const filteredWords = words.filter(
      (word) => word.length > 1 && !stopWords.includes(word),
    );
    normalized = filteredWords.join(' ');

    return normalized.trim() || query; // 빈 문자열이면 원본 반환
  }

  /**
   * 쿼리 확장: 원본 쿼리에 관련 키워드 추가
   * 예: "useMutation 사용방법" -> "useMutation 사용방법 mutation hook tanstack query"
   */
  private expandQuery(query: string): string {
    const expandedTerms: string[] = [];

    // 원본 쿼리 유지
    expandedTerms.push(query);

    // 전처리된 쿼리 추가
    const preprocessed = this.preprocessQuery(query);
    if (preprocessed !== query) {
      expandedTerms.push(preprocessed);
    }

    const keywords = query.toLowerCase().split(/\s+/);

    // 주요 키워드 추출 (한글 제외, 영어/숫자만)
    const englishKeywords = keywords.filter((k) => /^[a-z0-9]+$/i.test(k));
    if (englishKeywords.length > 0) {
      expandedTerms.push(...englishKeywords);
    }

    // API 이름 패턴 감지 (camelCase, useXxx 등)
    const apiPattern =
      /(use[A-Z]\w+|get[A-Z]\w+|set[A-Z]\w+|create[A-Z]\w+|update[A-Z]\w+|delete[A-Z]\w+)/gi;
    const apiMatches = query.match(apiPattern);
    if (apiMatches) {
      expandedTerms.push(...apiMatches.map((m) => m.toLowerCase()));
    }

    // 한글 키워드에서 의미 있는 단어 추출 (2글자 이상)
    const koreanWords = keywords.filter(
      (k) => /[\u3131-\uD79D]/.test(k) && k.length >= 2,
    );
    if (koreanWords.length > 0) {
      expandedTerms.push(...koreanWords);
    }

    return expandedTerms.join(' ');
  }

  /**
   * 키워드 매칭 점수 계산 (하이브리드 검색용)
   */
  private calculateKeywordScore(text: string, query: string): number {
    const textLower = text.toLowerCase();
    const queryLower = query.toLowerCase();
    let score = 0;

    // 전체 쿼리 포함
    if (textLower.includes(queryLower)) {
      score += 0.3;
    }

    // 개별 키워드 매칭
    const keywords = queryLower
      .split(/\s+/)
      .filter((k) => k.length > 1)
      .filter((k) => !/^[은는이가을를에서의과와도로부터까지]$/.test(k)); // 조사 제외

    let matchedKeywords = 0;
    for (const keyword of keywords) {
      if (textLower.includes(keyword)) {
        matchedKeywords++;
        // 정확한 단어 경계 매칭 (더 높은 점수)
        const wordBoundaryRegex = new RegExp(`\\b${keyword}\\b`, 'i');
        if (wordBoundaryRegex.test(textLower)) {
          score += 0.2;
        } else {
          score += 0.1;
        }
      }
    }

    // 모든 키워드가 매칭되면 보너스
    if (matchedKeywords === keywords.length && keywords.length > 0) {
      score += 0.2;
    }

    return Math.min(score, 1.0);
  }

  /**
   * 점수 부스팅: 제목, URL, 내용에 쿼리 키워드가 포함되면 점수 증가 (하이브리드 검색)
   */
  private boostScore(
    result: SearchResult,
    query: string,
    baseScore: number,
  ): number {
    let boostedScore = baseScore;

    // 제목 키워드 매칭 점수
    const titleScore = this.calculateKeywordScore(result.title, query);
    boostedScore += titleScore * 0.3; // 제목 매칭은 높은 가중치

    // URL 키워드 매칭 점수
    const urlScore = this.calculateKeywordScore(result.url, query);
    boostedScore += urlScore * 0.15;

    // 내용 키워드 매칭 점수 (처음 500자만)
    const contentPreview = result.content.substring(0, 500);
    const contentScore = this.calculateKeywordScore(contentPreview, query);
    boostedScore += contentScore * 0.1;

    // documentType에 따른 부스팅
    if (result.documentType === 'api-reference') {
      // API 레퍼런스는 정확한 매칭에 더 높은 점수
      const apiPattern = /(use[A-Z]\w+|get[A-Z]\w+|set[A-Z]\w+)/i;
      if (apiPattern.test(query) && apiPattern.test(result.title)) {
        boostedScore += 0.15;
      }
    } else if (result.documentType === 'guide') {
      // 가이드는 일반적으로 더 유용
      boostedScore += 0.05;
    }

    // 최대 1.0으로 제한
    return Math.min(boostedScore, 1.0);
  }

  /**
   * 유사도 검색 (개선된 버전 - 하이브리드 검색)
   * @param libraryId libraryName 대신 libraryId 사용 (documents 테이블과 일관성)
   */
  async search(
    query: string,
    options: {
      libraryId?: string;
      framework?: string;
      documentType?: string;
      topK?: number;
    } = {},
  ): Promise<SearchResult[]> {
    // 쿼리 확장 (원본 + 전처리 + 키워드 추출)
    const expandedQuery = this.expandQuery(query);

    // 더 많은 후보를 가져와서 rerank (topK * 3으로 증가)
    const searchTopK = (options.topK || 5) * 3;

    // 원본 쿼리와 확장 쿼리 모두로 검색 (다중 쿼리 전략)
    const queries = [expandedQuery];
    // 원본 쿼리가 확장 쿼리와 다르면 추가
    if (query !== expandedQuery) {
      queries.push(query);
    }

    // 모든 쿼리로 검색하고 결과 병합
    const allResults: SearchResult[] = [];
    for (const searchQuery of queries) {
      let results: SearchResult[];
      if (this.vectorStoreType === 'pinecone') {
        results = await this.searchWithPinecone(searchQuery, {
          ...options,
          topK: searchTopK,
        });
      } else {
        results = await this.searchWithChroma(searchQuery, {
          ...options,
          topK: searchTopK,
        });
      }
      allResults.push(...results);
    }

    // 중복 제거 (documentId 기준)
    const uniqueResults = new Map<string, SearchResult>();
    for (const result of allResults) {
      const existing = uniqueResults.get(result.documentId);
      if (!existing || result.score > existing.score) {
        uniqueResults.set(result.documentId, result);
      }
    }

    // 점수 부스팅 적용 (하이브리드: 벡터 유사도 + 키워드 매칭)
    const boostedResults = Array.from(uniqueResults.values()).map((result) => ({
      ...result,
      score: this.boostScore(result, query, result.score),
    }));

    // 점수 기준으로 재정렬
    boostedResults.sort((a, b) => b.score - a.score);

    // 최종 topK만 반환
    return boostedResults.slice(0, options.topK || 5);
  }

  private async searchWithPinecone(
    query: string,
    options: {
      libraryId?: string;
      framework?: string;
      documentType?: string;
      topK?: number;
    },
  ): Promise<SearchResult[]> {
    if (!this.pineconeIndex) throw new Error('Pinecone not initialized');

    const { libraryId, framework, documentType, topK = 5 } = options;
    const queryEmbedding = await this.embeddings.embedQuery(query);

    const filter: Record<string, string> = {};
    if (libraryId) filter.libraryId = libraryId;
    if (documentType) filter.documentType = documentType;

    const results = await this.pineconeIndex.query({
      vector: queryEmbedding,
      topK,
      includeMetadata: true,
      filter: Object.keys(filter).length > 0 ? filter : undefined,
    });

    let matches = results.matches || [];
    if (framework) {
      matches = matches.filter((match) => {
        const frameworksStr = (match.metadata?.frameworks as string) || '';
        // frameworks가 비어있으면 필터 적용 안 함 (모든 프레임워크 허용)
        if (!frameworksStr || frameworksStr.trim().length === 0) {
          return true;
        }
        const frameworks = frameworksStr
          .split(',')
          .map((f) => f.trim())
          .filter((f) => f.length > 0);
        return (
          frameworks.length === 0 ||
          frameworks.includes(framework) ||
          frameworks.includes('all')
        );
      });
    }

    return matches.map((match) => ({
      documentId: match.metadata?.documentId as string,
      libraryName: match.metadata?.libraryName as string,
      title: match.metadata?.title as string,
      url: match.metadata?.url as string,
      content: match.metadata?.content as string,
      score: match.score || 0,
      documentType: match.metadata?.documentType as string,
    }));
  }

  private async searchWithChroma(
    query: string,
    options: {
      libraryId?: string;
      framework?: string;
      documentType?: string;
      topK?: number;
    },
  ): Promise<SearchResult[]> {
    if (!this.chromaStore) throw new Error('Chroma not initialized');

    const { libraryId, framework, documentType, topK = 5 } = options;

    // Chroma 필터 구성
    const whereFilter: Record<string, string> = {};
    if (libraryId) whereFilter.libraryId = libraryId;
    if (documentType) whereFilter.documentType = documentType;

    // 필터가 있으면 더 많이 가져와서 필터링 (Chroma 필터가 제대로 작동하지 않을 수 있음)
    const searchTopK = libraryId || documentType || framework ? topK * 3 : topK;

    const results = await this.chromaStore.similaritySearchWithScore(
      query,
      searchTopK,
    );

    // 클라이언트 측 필터링
    const searchResults = results
      .map(([doc, distance]) => {
        // Chroma는 거리(distance)를 반환합니다
        // 코사인 거리는 0~2 사이 (0=완전 유사, 2=완전 다름)
        // 유사도로 변환: (2 - distance) / 2 또는 1 - distance/2
        // 더 안전한 변환: 거리를 유사도로 변환 (0~1 범위 보장)
        let similarity: number;
        if (distance <= 2) {
          // 코사인 거리인 경우 (0~2)
          similarity = (2 - distance) / 2;
        } else {
          // L2 거리 등 다른 거리 메트릭인 경우
          // 역수 변환: 1 / (1 + distance)
          similarity = 1 / (1 + distance);
        }
        // 0~1 범위로 제한
        similarity = Math.max(0, Math.min(1, similarity));

        return {
          documentId: (doc.metadata?.documentId as string) || '',
          libraryId: (doc.metadata?.libraryId as string) || '',
          libraryName: (doc.metadata?.libraryName as string) || '',
          title: (doc.metadata?.title as string) || '',
          url: (doc.metadata?.url as string) || '',
          content: doc.pageContent,
          score: similarity,
          documentType: (doc.metadata?.documentType as string) || '',
          frameworks: (doc.metadata?.frameworks as string) || '',
        };
      })
      .filter((result) => {
        // libraryId 필터
        if (libraryId && result.libraryId !== libraryId) {
          return false;
        }
        // documentType 필터
        if (documentType && result.documentType !== documentType) {
          return false;
        }
        // framework 필터 (frameworks가 비어있으면 필터 적용 안 함)
        if (framework && result.frameworks) {
          const frameworks = result.frameworks
            .split(',')
            .map((f) => f.trim())
            .filter((f) => f.length > 0);
          // frameworks가 비어있거나 null이면 필터 적용 안 함 (모든 프레임워크 허용)
          if (frameworks.length > 0) {
            if (
              !frameworks.includes(framework) &&
              !frameworks.includes('all')
            ) {
              return false;
            }
          }
        }
        return true;
      })
      .slice(0, topK) // 최종 결과를 topK로 제한
      .map(({ libraryId, frameworks, ...result }) => {
        // libraryId와 frameworks 필드 제거 (SearchResult 인터페이스에 없음)
        void libraryId; // 사용하지 않지만 명시적으로 표시
        void frameworks;
        return result;
      });

    return searchResults;
  }

  /**
   * 고급 검색: 여러 쿼리로 검색 후 결과 병합
   */
  async advancedSearch(
    queries: string[],
    options: {
      libraryId?: string;
      framework?: string;
      topK?: number;
    } = {},
  ): Promise<SearchResult[]> {
    const { topK = 5 } = options;

    const allResults = await Promise.all(
      queries.map((query) => this.search(query, { ...options, topK })),
    );

    const resultMap = new Map<string, SearchResult>();
    for (const results of allResults) {
      for (const result of results) {
        const key = `${result.documentId}_${result.content?.substring(0, 50) || ''}`;
        const existing = resultMap.get(key);
        if (!existing || result.score > existing.score) {
          resultMap.set(key, result);
        }
      }
    }

    return Array.from(resultMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  /**
   * 문서 벡터 삭제
   */
  async deleteDocumentVectors(documentId: string): Promise<void> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
    });
    if (!document || !document.chunkCount) return;

    const idsToDelete = Array.from(
      { length: document.chunkCount },
      (_, i) => `${documentId}_chunk_${i}`,
    );

    if (this.vectorStoreType === 'pinecone' && this.pineconeIndex) {
      await this.pineconeIndex.deleteMany(idsToDelete);
    } else if (this.chromaStore) {
      await this.chromaStore.delete({ ids: idsToDelete });
    }

    await this.documentRepository.update(documentId, {
      isVectorized: false,
      vectorId: null,
      chunkCount: 0,
    });

    this.logger.log(`Deleted vectors for document ${documentId}`);
  }

  /**
   * 라이브러리의 모든 벡터 삭제
   */
  async deleteLibraryVectors(libraryId: string): Promise<void> {
    const documents = await this.documentRepository.find({
      where: { libraryId, isVectorized: true },
    });

    for (const doc of documents) {
      await this.deleteDocumentVectors(doc.id);
    }

    this.logger.log(`Deleted all vectors for library ${libraryId}`);
  }

  /**
   * 인덱스/컬렉션 통계
   */
  async getIndexStats(): Promise<{
    totalVectors: number;
    dimension: number;
    indexFullness: number;
    storeType: VectorStoreType;
    collectionName?: string;
  }> {
    if (this.vectorStoreType === 'pinecone' && this.pineconeIndex) {
      const stats = await this.pineconeIndex.describeIndexStats();
      return {
        totalVectors: stats.totalRecordCount || 0,
        dimension: stats.dimension || 3072,
        indexFullness: stats.indexFullness || 0,
        storeType: 'pinecone',
      };
    } else {
      // Chroma v2 HTTP API로 컬렉션 통계 조회
      try {
        const chromaUrl =
          this.configService.get<string>('vectorStore.chromaUrl') ||
          'http://localhost:8000';

        // v2 API: 컬렉션 목록에서 해당 컬렉션 찾기
        const collectionsRes = await fetch(
          `${chromaUrl}/api/v2/tenants/default_tenant/databases/default_database/collections`,
        );
        if (!collectionsRes.ok) throw new Error('Failed to fetch collections');

        const collections = (await collectionsRes.json()) as Array<{
          id: string;
          name: string;
          dimension: number;
        }>;
        const collection = collections.find(
          (c) => c.name === this.chromaCollectionName,
        );

        if (!collection) {
          return {
            totalVectors: 0,
            dimension: 3072,
            indexFullness: 0,
            storeType: 'chroma',
            collectionName: this.chromaCollectionName,
          };
        }

        // v2 API: 컬렉션 카운트 조회
        const countRes = await fetch(
          `${chromaUrl}/api/v2/tenants/default_tenant/databases/default_database/collections/${collection.id}/count`,
        );
        if (!countRes.ok) throw new Error('Failed to fetch count');

        const count = (await countRes.json()) as number;

        return {
          totalVectors: count,
          dimension: collection.dimension || 3072,
          indexFullness: 0,
          storeType: 'chroma',
          collectionName: this.chromaCollectionName,
        };
      } catch (error) {
        this.logger.warn(`Failed to get Chroma stats: ${error}`);
        return {
          totalVectors: -1,
          dimension: 3072,
          indexFullness: 0,
          storeType: 'chroma',
          collectionName: this.chromaCollectionName,
        };
      }
    }
  }

  /**
   * 현재 사용 중인 벡터 스토어 정보
   */
  getVectorStoreInfo(): {
    type: VectorStoreType;
    embeddingModel: string;
    dimensions: number;
  } {
    return {
      type: this.vectorStoreType,
      embeddingModel: 'text-embedding-3-large',
      dimensions: 3072,
    };
  }
}
