import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  Library,
  Document,
  CrawlJob,
  ChatSession,
  ChatMessage,
  VersionChange,
} from './entities';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('database.host'),
        port: configService.get<number>('database.port'),
        username: configService.get<string>('database.username'),
        password: configService.get<string>('database.password'),
        database: configService.get<string>('database.name'),
        entities: [Library, Document, CrawlJob, ChatSession, ChatMessage, VersionChange],
        synchronize: configService.get<string>('nodeEnv') === 'development',
        logging: configService.get<string>('nodeEnv') === 'development',
      }),
    }),
    TypeOrmModule.forFeature([
      Library,
      Document,
      CrawlJob,
      ChatSession,
      ChatMessage,
      VersionChange,
    ]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
