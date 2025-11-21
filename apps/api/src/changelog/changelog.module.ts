import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ChangelogCrawlerService } from './changelog-crawler.service';

@Module({
  imports: [ConfigModule],
  providers: [ChangelogCrawlerService],
  exports: [ChangelogCrawlerService],
})
export class ChangelogModule {}
