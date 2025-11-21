import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { VersionService } from './version.service';
import { ChangeType } from '../database/entities';

const VALID_CHANGE_TYPES: ChangeType[] = [
  'breaking',
  'deprecated',
  'removed',
  'added',
  'changed',
  'fixed',
  'security',
];

function isValidChangeType(value: string | undefined): value is ChangeType {
  return (
    value !== undefined && VALID_CHANGE_TYPES.includes(value as ChangeType)
  );
}

@Controller('version')
export class VersionController {
  constructor(private readonly versionService: VersionService) {}

  /**
   * 버전 변경사항 시드 데이터 저장
   */
  @Post('seed')
  async seedVersionChanges() {
    const count = await this.versionService.seedVersionChanges();
    return { seeded: count };
  }

  /**
   * GitHub Releases에서 특정 라이브러리 버전 동기화
   * @query force=true: 기존 데이터 삭제 후 다시 저장
   * @query translate=true: LLM으로 한국어 번역 포함
   */
  @Post('sync/:libraryIdOrName')
  async syncFromGitHub(
    @Param('libraryIdOrName') libraryIdOrName: string,
    @Query('maxPages') maxPages?: string,
    @Query('force') force?: string,
    @Query('translate') translate?: string,
  ) {
    const result = await this.versionService.syncFromGitHub(libraryIdOrName, {
      maxPages: maxPages ? parseInt(maxPages, 10) : undefined,
      force: force === 'true',
      translate: translate === 'true',
    });
    return result;
  }

  /**
   * GitHub Releases에서 모든 라이브러리 버전 동기화
   * @query force=true: 기존 데이터 삭제 후 다시 저장
   * @query translate=true: LLM으로 한국어 번역 포함
   */
  @Post('sync-all')
  async syncAllFromGitHub(
    @Query('force') force?: string,
    @Query('translate') translate?: string,
  ) {
    return this.versionService.syncAllFromGitHub({
      force: force === 'true',
      translate: translate === 'true',
    });
  }

  /**
   * 라이브러리 설정에 따라 적절한 소스에서 버전 동기화
   * (changelogSource: github | website)
   */
  @Post('sync-auto/:libraryIdOrName')
  async syncVersionChanges(
    @Param('libraryIdOrName') libraryIdOrName: string,
    @Query('force') force?: string,
    @Query('translate') translate?: string,
  ) {
    return this.versionService.syncVersionChanges(libraryIdOrName, {
      force: force === 'true',
      translate: translate === 'true',
    });
  }

  /**
   * 모든 라이브러리의 버전 변경사항 요약
   */
  @Get('summary')
  async getAllVersionsSummary() {
    return this.versionService.getAllVersionsSummary();
  }

  /**
   * Changelog 문서에서 버전 변경사항 파싱
   */
  @Post('parse/:libraryIdOrName')
  async parseChangelog(@Param('libraryIdOrName') libraryIdOrName: string) {
    const count =
      await this.versionService.parseChangelogForLibrary(libraryIdOrName);
    return { parsed: count };
  }

  /**
   * 라이브러리의 버전 목록 조회
   */
  @Get(':libraryIdOrName/versions')
  async getVersions(@Param('libraryIdOrName') libraryIdOrName: string) {
    return this.versionService.getVersionList(libraryIdOrName);
  }

  /**
   * 특정 버전 또는 모든 변경사항 조회
   */
  @Get(':libraryIdOrName/changes')
  async getChanges(
    @Param('libraryIdOrName') libraryIdOrName: string,
    @Query('version') version?: string,
    @Query('type') changeType?: string,
  ) {
    return this.versionService.getVersionChanges(
      libraryIdOrName,
      version,
      isValidChangeType(changeType) ? changeType : undefined,
    );
  }

  /**
   * 두 버전 간 비교
   */
  @Get(':libraryIdOrName/compare')
  async compareVersions(
    @Param('libraryIdOrName') libraryIdOrName: string,
    @Query('from') fromVersion: string,
    @Query('to') toVersion: string,
  ) {
    if (!fromVersion || !toVersion) {
      return { error: 'from and to query parameters are required' };
    }
    return this.versionService.compareVersions(
      libraryIdOrName,
      fromVersion,
      toVersion,
    );
  }

  /**
   * Breaking Changes 요약
   */
  @Get(':libraryIdOrName/breaking-changes')
  async getBreakingChangesSummary(
    @Param('libraryIdOrName') libraryIdOrName: string,
    @Query('from') fromVersion: string,
    @Query('to') toVersion: string,
  ) {
    if (!fromVersion || !toVersion) {
      return { error: 'from and to query parameters are required' };
    }
    return this.versionService.getBreakingChangesSummary(
      libraryIdOrName,
      fromVersion,
      toVersion,
    );
  }

  /**
   * 사용자 코드와 충돌 분석
   */
  @Post(':libraryIdOrName/analyze-conflicts')
  async analyzeConflicts(
    @Param('libraryIdOrName') libraryIdOrName: string,
    @Body()
    body: {
      fromVersion: string;
      toVersion: string;
      code: string;
    },
  ) {
    return this.versionService.analyzeConflicts(
      libraryIdOrName,
      body.fromVersion,
      body.toVersion,
      body.code,
    );
  }

  /**
   * 특정 버전 상세 정보 (SSG용)
   */
  @Get(':libraryIdOrName/version/:version')
  async getVersionDetail(
    @Param('libraryIdOrName') libraryIdOrName: string,
    @Param('version') version: string,
  ) {
    const detail = await this.versionService.getVersionDetail(
      libraryIdOrName,
      version,
    );
    if (!detail) {
      return { error: 'Version not found' };
    }
    return detail;
  }

  /**
   * 특정 버전 한국어 번역
   */
  @Post(':libraryIdOrName/translate/:version')
  async translateVersion(
    @Param('libraryIdOrName') libraryIdOrName: string,
    @Param('version') version: string,
  ) {
    return this.versionService.translateVersion(libraryIdOrName, version);
  }

  /**
   * 라이브러리의 모든 버전 번역
   */
  @Post(':libraryIdOrName/translate-all')
  async translateAllVersions(
    @Param('libraryIdOrName') libraryIdOrName: string,
  ) {
    return this.versionService.translateAllVersions(libraryIdOrName);
  }

  /**
   * SSG용: 모든 버전 목록
   */
  @Get('ssg/all-versions')
  async getAllVersionsForSSG() {
    return this.versionService.getAllVersionsForSSG();
  }
}
