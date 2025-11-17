import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Pinecone, Index, RecordMetadata } from '@pinecone-database/pinecone';
import { OpenAIEmbeddings } from '@langchain/openai';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { Document as LangDocument } from '@langchain/core/documents';
import { Document, Library } from '../database/entities';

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
  private pinecone: Pinecone;
  private index: Index<VectorMetadata>;
  private embeddings: OpenAIEmbeddings;
  private textSplitter: RecursiveCharacterTextSplitter;

  constructor(
    @InjectRepository(Document)
    private documentRepository: Repository<Document>,
    @InjectRepository(Library)
    private libraryRepository: Repository<Library>,
    private configService: ConfigService,
  ) {
    // Python 코드와 동일하게 text-embedding-3-large 사용 (더 정확한 임베딩)
    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: this.configService.get<string>('openai.apiKey'),
      modelName: 'text-embedding-3-large', // 3072 dimensions
    });

    // Python 코드와 동일한 설정: chunk_size=1500, chunk_overlap=200
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1500,
      chunkOverlap: 200,
      separators: ['\n\n', '\n', '. ', ', ', ' ', ''],
    });
  }

  async onModuleInit() {
    try {
      this.pinecone = new Pinecone({
        apiKey: this.configService.get<string>('pinecone.apiKey') || '',
      });

      const indexName =
        this.configService.get<string>('pinecone.index') || 'doc-assistant';
      this.index = this.pinecone.index<VectorMetadata>(indexName);

      // 인덱스 연결 확인
      const stats = await this.index.describeIndexStats();
      this.logger.log(
        `Connected to Pinecone index: ${indexName} (${stats.totalRecordCount || 0} vectors)`,
      );
    } catch (error) {
      this.logger.error('Failed to connect to Pinecone', error);
    }
  }

  /**
   * 단일 문서를 벡터화하여 Pinecone에 저장
   * Python의 PineconeVectorStore.from_documents와 동일한 역할
   */
  async vectorizeDocument(documentId: string): Promise<number> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
      relations: ['library'],
    });

    if (!document) {
      throw new Error(`Document not found: ${documentId}`);
    }

    this.logger.log(`Vectorizing document: ${document.title}`);

    // Python의 loader.load_and_split과 동일한 역할
    const chunks = await this.textSplitter.splitDocuments([
      new LangDocument({
        pageContent: document.content,
        metadata: {
          documentId: document.id,
          title: document.title,
          url: document.url,
          libraryName: document.library?.name || '',
          documentType: document.documentType,
        },
      }),
    ]);

    this.logger.log(`Split into ${chunks.length} chunks`);

    // Python의 embedding과 PineconeVectorStore.from_documents 역할
    const vectors = await Promise.all(
      chunks.map(async (chunk, index) => {
        // 임베딩 생성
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
            // Pinecone에 검색용 콘텐츠 저장 (메타데이터 크기 제한 고려)
            content: chunk.pageContent.substring(0, 2000),
          } as VectorMetadata,
        };
      }),
    );

    // 배치로 Pinecone에 업서트 (100개씩)
    const batchSize = 100;
    for (let i = 0; i < vectors.length; i += batchSize) {
      const batch = vectors.slice(i, i + batchSize);
      await this.index.upsert(batch);
      this.logger.debug(`Upserted batch ${i / batchSize + 1}`);
    }

    // DB 상태 업데이트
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
   * 유사도 검색 (Python의 database.as_retriever와 동일)
   * search_kwargs={"k": 5}와 같은 역할
   */
  async search(
    query: string,
    options: {
      libraryName?: string;
      framework?: string;
      documentType?: string;
      topK?: number;
    } = {},
  ): Promise<SearchResult[]> {
    const { libraryName, framework, documentType, topK = 5 } = options;

    // 쿼리 임베딩 생성
    const queryEmbedding = await this.embeddings.embedQuery(query);

    // Pinecone 필터 구성
    const filter: Record<string, string> = {};
    if (libraryName) {
      filter.libraryName = libraryName;
    }
    if (documentType) {
      filter.documentType = documentType;
    }

    // Pinecone 쿼리 (Python의 retriever.invoke와 동일)
    const results = await this.index.query({
      vector: queryEmbedding,
      topK,
      includeMetadata: true,
      filter: Object.keys(filter).length > 0 ? filter : undefined,
    });

    // 프레임워크 필터링 (Pinecone은 배열 contains 미지원)
    let matches = results.matches || [];
    if (framework) {
      matches = matches.filter((match) => {
        const frameworks =
          (match.metadata?.frameworks as string)?.split(',') || [];
        return frameworks.includes(framework) || frameworks.includes('all');
      });
    }

    // SearchResult 형태로 변환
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

  /**
   * 고급 검색: 여러 쿼리로 검색 후 결과 병합 (Re-ranking)
   */
  async advancedSearch(
    queries: string[],
    options: {
      libraryName?: string;
      framework?: string;
      topK?: number;
    } = {},
  ): Promise<SearchResult[]> {
    const { topK = 5 } = options;

    // 여러 쿼리로 검색
    const allResults = await Promise.all(
      queries.map((query) => this.search(query, { ...options, topK })),
    );

    // 결과 병합 및 중복 제거 (점수 기반)
    const resultMap = new Map<string, SearchResult>();
    for (const results of allResults) {
      for (const result of results) {
        const key = `${result.documentId}_${result.content.substring(0, 50)}`;
        const existing = resultMap.get(key);
        if (!existing || result.score > existing.score) {
          resultMap.set(key, result);
        }
      }
    }

    // 점수순 정렬 후 상위 K개 반환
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

    await this.index.deleteMany(idsToDelete);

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
   * 인덱스 통계
   */
  async getIndexStats(): Promise<{
    totalVectors: number;
    dimension: number;
    indexFullness: number;
  }> {
    const stats = await this.index.describeIndexStats();
    return {
      totalVectors: stats.totalRecordCount || 0,
      dimension: stats.dimension || 3072, // text-embedding-3-large
      indexFullness: stats.indexFullness || 0,
    };
  }

  /**
   * 임베딩 모델 정보
   */
  getEmbeddingInfo(): { model: string; dimensions: number } {
    return {
      model: 'text-embedding-3-large',
      dimensions: 3072,
    };
  }
}
