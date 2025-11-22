import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { GitHubService } from './github.service';
import { GithubIssueService } from './github-issue.service';
import { GithubIssueController } from './github-issue.controller';
import { Library } from '../database/entities/library.entity';

@Module({
  imports: [
    ConfigModule,
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([Library]),
  ],
  controllers: [GithubIssueController],
  providers: [GitHubService, GithubIssueService],
  exports: [GitHubService, GithubIssueService],
})
export class GitHubModule {}
