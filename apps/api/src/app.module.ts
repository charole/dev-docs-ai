import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import configuration from './config/configuration';
import { DatabaseModule } from './database/database.module';
import { CrawlerModule } from './crawler/crawler.module';
import { VectorModule } from './vector/vector.module';
import { AssistantModule } from './assistant/assistant.module';
import { VersionModule } from './version/version.module';
import { LinksModule } from './links/links.module';
import { TrpcModule } from './trpc/trpc.module';

import { AppService } from './app.service';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    DatabaseModule,
    CrawlerModule,
    VectorModule,
    AssistantModule,
    VersionModule,
    LinksModule,
    TrpcModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
