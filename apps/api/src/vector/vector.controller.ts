import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Delete,
  Body,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VectorService, SearchResult } from './vector.service';
import { Library } from '../database/entities/library.entity';

@Controller('vector')
export class VectorController {
  constructor(
    private readonly vectorService: VectorService,
    @InjectRepository(Library)
    private readonly libraryRepository: Repository<Library>,
  ) {}

  @Post('vectorize/:documentId')
  async vectorizeDocument(
    @Param('documentId') documentId: string,
  ): Promise<{ chunks: number }> {
    const chunks = await this.vectorService.vectorizeDocument(documentId);
    return { chunks };
  }

  @Post('vectorize-all')
  async vectorizeAllDocuments(
    @Query('libraryId') libraryId?: string,
  ): Promise<{ total: number; vectorized: number }> {
    return this.vectorService.vectorizeAllDocuments(libraryId);
  }

  @Post('search')
  async search(
    @Body()
    body: {
      query: string;
      libraryName?: string;
      libraryId?: string;
      framework?: string;
      documentType?: string;
      topK?: number;
    },
  ): Promise<SearchResult[]> {
    // libraryName을 libraryId로 변환 (libraryId가 없을 때만)
    let libraryId = body.libraryId;
    if (!libraryId && body.libraryName) {
      const library = await this.libraryRepository.findOne({
        where: { name: body.libraryName },
      });
      libraryId = library?.id;
    }

    return this.vectorService.search(body.query, {
      libraryId,
      framework: body.framework,
      documentType: body.documentType,
      topK: body.topK,
    });
  }

  @Delete('document/:documentId')
  async deleteDocumentVectors(
    @Param('documentId') documentId: string,
  ): Promise<{ success: boolean }> {
    await this.vectorService.deleteDocumentVectors(documentId);
    return { success: true };
  }

  @Delete('library/:libraryId')
  async deleteLibraryVectors(
    @Param('libraryId') libraryId: string,
  ): Promise<{ success: boolean }> {
    await this.vectorService.deleteLibraryVectors(libraryId);
    return { success: true };
  }

  @Get('stats')
  async getStats() {
    return this.vectorService.getIndexStats();
  }
}
