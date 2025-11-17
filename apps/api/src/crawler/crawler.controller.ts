import { Controller, Get, Post, Param, Body, Query } from '@nestjs/common';
import { CrawlerService } from './crawler.service';
import { Library } from '../database/entities';

@Controller('crawler')
export class CrawlerController {
  constructor(private readonly crawlerService: CrawlerService) {}

  @Get('libraries')
  async getAllLibraries(): Promise<Library[]> {
    return this.crawlerService.getAllLibraries();
  }

  @Get('stats')
  async getDocumentStats(@Query('libraryId') libraryId?: string) {
    return this.crawlerService.getDocumentStats(libraryId);
  }

  @Get('libraries/:id')
  async getLibrary(@Param('id') id: string) {
    return this.crawlerService.getLibrary(id);
  }

  @Post('libraries')
  async createLibrary(@Body() data: Partial<Library>) {
    return this.crawlerService.createLibrary(data);
  }

  @Post('libraries/seed')
  async seedLibraries() {
    return this.crawlerService.seedLibraries();
  }

  @Post('seed-libraries')
  async seedLibrariesAlias() {
    return this.crawlerService.seedLibraries();
  }

  @Post('crawl/:libraryIdOrName')
  async startCrawl(@Param('libraryIdOrName') libraryIdOrName: string) {
    return this.crawlerService.startCrawlJob(libraryIdOrName);
  }

  @Post('start/:libraryName')
  async startCrawlByName(@Param('libraryName') libraryName: string) {
    return this.crawlerService.startCrawlJob(libraryName);
  }

  @Get('jobs')
  async getCrawlJobs(@Query('libraryId') libraryId?: string) {
    return this.crawlerService.getCrawlJobs(libraryId);
  }

  @Get('jobs/:jobId')
  async getCrawlJob(@Param('jobId') jobId: string) {
    return this.crawlerService.getCrawlJob(jobId);
  }
}
