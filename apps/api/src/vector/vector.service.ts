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
    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: this.configService.get<string>('openai.apiKey'),
      modelName: 'text-embedding-3-small',
    });

    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200,
      separators: ['\n\n', '\n', '. ', ' ', ''],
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

      this.logger.log(`Connected to Pinecone index: ${indexName}`);
    } catch (error) {
      this.logger.error('Failed to connect to Pinecone', error);
    }
  }

  async vectorizeDocument(documentId: string): Promise<number> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
      relations: ['library'],
    });

    if (!document) {
      throw new Error(`Document not found: ${documentId}`);
    }

    // Split content into chunks
    const chunks = await this.textSplitter.splitDocuments([
      new LangDocument({
        pageContent: document.content,
        metadata: {
          documentId: document.id,
          title: document.title,
          url: document.url,
        },
      }),
    ]);

    // Generate embeddings and upsert to Pinecone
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
            content: chunk.pageContent.substring(0, 1000), // Store truncated content
          } as VectorMetadata,
        };
      }),
    );

    // Upsert in batches of 100
    const batchSize = 100;
    for (let i = 0; i < vectors.length; i += batchSize) {
      const batch = vectors.slice(i, i + batchSize);
      await this.index.upsert(batch);
    }

    // Update document status
    await this.documentRepository.update(documentId, {
      isVectorized: true,
      vectorId: `${document.id}_chunk_0`,
      chunkCount: chunks.length,
    });

    this.logger.log(
      `Vectorized document ${documentId}: ${chunks.length} chunks`,
    );
    return chunks.length;
  }

  async vectorizeAllDocuments(
    libraryId?: string,
  ): Promise<{ total: number; vectorized: number }> {
    const where: Record<string, unknown> = { isVectorized: false };
    if (libraryId) {
      where.libraryId = libraryId;
    }

    const documents = await this.documentRepository.find({ where });
    let vectorized = 0;

    for (const doc of documents) {
      try {
        await this.vectorizeDocument(doc.id);
        vectorized++;
      } catch (error) {
        this.logger.error(`Failed to vectorize document ${doc.id}`, error);
      }
    }

    return { total: documents.length, vectorized };
  }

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

    // Generate query embedding
    const queryEmbedding = await this.embeddings.embedQuery(query);

    // Build filter
    const filter: Record<string, string> = {};
    if (libraryName) {
      filter.libraryName = libraryName;
    }
    if (documentType) {
      filter.documentType = documentType;
    }

    // Query Pinecone
    const results = await this.index.query({
      vector: queryEmbedding,
      topK,
      includeMetadata: true,
      filter: Object.keys(filter).length > 0 ? filter : undefined,
    });

    // Filter by framework if specified (Pinecone doesn't support array contains)
    let matches = results.matches || [];
    if (framework) {
      matches = matches.filter((match) => {
        const frameworks =
          (match.metadata?.frameworks as string)?.split(',') || [];
        return frameworks.includes(framework) || frameworks.includes('all');
      });
    }

    // Map to SearchResult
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

  async deleteDocumentVectors(documentId: string): Promise<void> {
    // Get document to know chunk count
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
    });
    if (!document || !document.chunkCount) return;

    // Delete all chunks
    const idsToDelete = Array.from(
      { length: document.chunkCount },
      (_, i) => `${documentId}_chunk_${i}`,
    );

    await this.index.deleteMany(idsToDelete);

    // Update document status
    await this.documentRepository.update(documentId, {
      isVectorized: false,
      vectorId: null,
      chunkCount: 0,
    });

    this.logger.log(`Deleted vectors for document ${documentId}`);
  }

  async deleteLibraryVectors(libraryId: string): Promise<void> {
    // This requires a different approach - delete by filter or iterate
    const documents = await this.documentRepository.find({
      where: { libraryId, isVectorized: true },
    });

    for (const doc of documents) {
      await this.deleteDocumentVectors(doc.id);
    }

    this.logger.log(`Deleted all vectors for library ${libraryId}`);
  }

  async getIndexStats(): Promise<{
    totalVectors: number;
    dimension: number;
    indexFullness: number;
  }> {
    const stats = await this.index.describeIndexStats();
    return {
      totalVectors: stats.totalRecordCount || 0,
      dimension: stats.dimension || 1536,
      indexFullness: stats.indexFullness || 0,
    };
  }
}
