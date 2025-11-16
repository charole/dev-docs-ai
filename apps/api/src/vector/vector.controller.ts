import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Delete,
  Body,
} from '@nestjs/common';
import { VectorService, SearchResult } from './vector.service';

@Controller('vector')
export class VectorController {
  constructor(private readonly vectorService: VectorService) {}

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
      framework?: string;
      documentType?: string;
      topK?: number;
    },
  ): Promise<SearchResult[]> {
    return this.vectorService.search(body.query, {
      libraryName: body.libraryName,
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
