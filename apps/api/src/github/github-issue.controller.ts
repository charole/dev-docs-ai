import { Controller, Post, Get, Query, Param } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GithubIssueService } from './github-issue.service';
import { Library } from '../database/entities/library.entity';

@Controller('issues')
export class GithubIssueController {
  constructor(
    private readonly githubIssueService: GithubIssueService,
    @InjectRepository(Library)
    private readonly libraryRepository: Repository<Library>,
  ) {}

  /**
   * 모든 라이브러리의 GitHub Issues 동기화
   * 15일마다 자동 실행되지만 수동으로도 호출 가능
   *
   * @example POST /issues/sync-all
   * @example POST /issues/sync-all?minReactions=5 (인기 이슈만)
   */
  @Post('sync-all')
  async syncAllIssues(
    @Query('minReactions') minReactions?: string,
    @Query('maxPages') maxPages?: string,
  ) {
    return this.githubIssueService.syncAllLibraries({
      minReactions: minReactions ? parseInt(minReactions, 10) : 0,
      maxPages: maxPages ? parseInt(maxPages, 10) : 0,
    });
  }

  /**
   * 특정 라이브러리의 GitHub Issues 동기화
   *
   * @example POST /issues/sync/ag-grid
   * @example POST /issues/sync/ag-grid?minReactions=5&maxPages=10
   */
  @Post('sync/:libraryName')
  async syncLibraryIssues(
    @Param('libraryName') libraryName: string,
    @Query('minReactions') minReactions?: string,
    @Query('maxPages') maxPages?: string,
  ) {
    const library = await this.libraryRepository.findOne({
      where: { name: libraryName },
    });

    if (!library) {
      return { error: `Library not found: ${libraryName}` };
    }

    const issueCount = await this.githubIssueService.syncLibraryIssues(
      library,
      {
        minReactions: minReactions ? parseInt(minReactions, 10) : 0,
        maxPages: maxPages ? parseInt(maxPages, 10) : 0,
      },
    );

    return { name: libraryName, issueCount };
  }

  /**
   * 유사 이슈 검색
   *
   * @example GET /issues/search?q=serverSideRowModel error&library=ag-grid&topK=5
   */
  @Get('search')
  async searchIssues(
    @Query('q') query: string,
    @Query('library') libraryName?: string,
    @Query('topK') topK?: string,
    @Query('state') state?: 'open' | 'closed' | 'all',
  ) {
    if (!query) {
      return { error: 'Query parameter "q" is required' };
    }

    const results = await this.githubIssueService.searchSimilarIssues(query, {
      libraryName,
      topK: topK ? parseInt(topK, 10) : 5,
      state: state || 'all',
    });

    return {
      query,
      results: results.map((r) => ({
        issueNumber: r.issue.issueNumber,
        title: r.issue.title,
        url: r.issue.url,
        library: r.issue.libraryDisplayName,
        state: r.issue.state,
        labels: r.issue.labels,
        reactions: r.issue.reactions,
        similarity: Math.round(r.similarity * 100) / 100,
      })),
    };
  }

  /**
   * Issues 통계 조회
   *
   * @example GET /issues/stats
   */
  @Get('stats')
  async getStats() {
    return this.githubIssueService.getStats();
  }
}
