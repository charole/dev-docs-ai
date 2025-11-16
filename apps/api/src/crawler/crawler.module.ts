import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CrawlerService } from './crawler.service';
import { CrawlerController } from './crawler.controller';
import { Library, Document, CrawlJob } from '../database/entities';

@Module({
  imports: [TypeOrmModule.forFeature([Library, Document, CrawlJob])],
  providers: [CrawlerService],
  controllers: [CrawlerController],
  exports: [CrawlerService],
})
export class CrawlerModule {}

