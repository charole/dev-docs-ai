import { z } from 'zod';
import { isChangeType, type ChangeType } from '@repo/types';

import { router, publicProcedure } from '../trpc';

/**
 * Version 관련 스키마 정의
 */
export const changeTypeSchema = z.enum([
  'breaking',
  'deprecated',
  'removed',
  'added',
  'changed',
  'fixed',
  'security',
]);

/**
 * Version tRPC 라우터
 * NestJS VersionService와 연동됩니다
 */
export const createVersionRouter = (versionService: {
  getVersionChanges: (
    libraryIdOrName: string,
    version?: string,
    changeType?:
      | 'breaking'
      | 'deprecated'
      | 'removed'
      | 'added'
      | 'changed'
      | 'fixed'
      | 'security',
  ) => Promise<unknown[]>;
  getVersionDetail: (
    libraryIdOrName: string,
    version: string,
  ) => Promise<unknown | null>;
  getAllVersionsSummary: () => Promise<unknown[]>;
  getAllVersionsForSSG: () => Promise<unknown[]>;
}) => {
  return router({
    /**
     * 라이브러리의 버전 변경사항 조회
     */
    getChanges: publicProcedure
      .input(
        z.object({
          libraryIdOrName: z.string().min(1),
          version: z.string().optional(),
          changeType: changeTypeSchema.optional(),
        }),
      )
      .query(async ({ input }) => {
        const changeType: ChangeType | undefined = input.changeType
          ? isChangeType(input.changeType)
            ? input.changeType
            : undefined
          : undefined;
        return versionService.getVersionChanges(
          input.libraryIdOrName,
          input.version,
          changeType,
        );
      }),

    /**
     * 특정 버전 상세 정보 조회
     */
    getVersionDetail: publicProcedure
      .input(
        z.object({
          libraryIdOrName: z.string().min(1),
          version: z.string().min(1),
        }),
      )
      .query(async ({ input }) => {
        const detail = await versionService.getVersionDetail(
          input.libraryIdOrName,
          input.version,
        );
        if (!detail) {
          throw new Error('Version not found');
        }
        return detail;
      }),

    /**
     * 모든 라이브러리의 버전 변경사항 요약
     */
    getSummary: publicProcedure.query(async () => {
      return versionService.getAllVersionsSummary();
    }),

    /**
     * SSG용: 모든 버전 목록
     */
    getAllVersionsForSSG: publicProcedure.query(async () => {
      return versionService.getAllVersionsForSSG();
    }),
  });
};

export type VersionRouter = ReturnType<typeof createVersionRouter>;
