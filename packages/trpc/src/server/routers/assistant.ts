import { z } from 'zod';

import { router, publicProcedure } from '../trpc';

/**
 * Assistant 관련 스키마 정의
 */
export const chatContextSchema = z.object({
  framework: z.enum(['react', 'vue', 'angular', 'vanilla']).optional(),
  libraryVersions: z.record(z.string()).optional(),
  projectType: z.string().optional(),
});

export const chatRequestSchema = z.object({
  sessionId: z.string().optional(),
  message: z.string().min(1).max(10000),
  context: chatContextSchema.optional(),
  libraryFilter: z.string().optional(),
});

export const analyzeCodeSchema = z.object({
  code: z.string().min(1).max(50000),
  libraryName: z.string().min(1),
  framework: z.string().min(1),
});

export const migrationGuideSchema = z.object({
  libraryName: z.string().min(1),
  fromVersion: z.string().min(1),
  toVersion: z.string().min(1),
  framework: z.string().min(1),
});

/**
 * Assistant tRPC 라우터
 * NestJS AssistantService와 연동됩니다
 */
export const createAssistantRouter = (assistantService: {
  getLibraries: () => Promise<unknown[]>;
  getSessions: () => Promise<unknown[]>;
  getSession: (sessionId: string) => Promise<unknown | null>;
  createSession: (context?: unknown) => Promise<unknown>;
  deleteSession: (sessionId: string) => Promise<boolean>;
  chat: (request: {
    sessionId?: string;
    message: string;
    context?: {
      framework?: 'react' | 'vue' | 'angular' | 'vanilla' | string;
      libraryVersions?: Record<string, string>;
      projectType?: string;
    };
    libraryFilter?: string;
  }) => Promise<unknown>;
  analyzeCode: (
    code: string,
    libraryName: string,
    framework: string,
  ) => Promise<string>;
  getMigrationGuide: (
    libraryName: string,
    fromVersion: string,
    toVersion: string,
    framework: string,
  ) => Promise<string>;
}) => {
  return router({
    /**
     * 지원하는 라이브러리 목록 조회
     */
    getLibraries: publicProcedure.query(async () => {
      return assistantService.getLibraries();
    }),

    /**
     * 모든 세션 목록 조회
     */
    getSessions: publicProcedure.query(async () => {
      return assistantService.getSessions();
    }),

    /**
     * 특정 세션 조회
     */
    getSession: publicProcedure
      .input(z.object({ sessionId: z.string().min(1) }))
      .query(async ({ input }) => {
        const session = await assistantService.getSession(input.sessionId);
        if (!session) {
          throw new Error('Session not found');
        }
        return session;
      }),

    /**
     * 새 세션 생성
     */
    createSession: publicProcedure
      .input(
        z.object({
          context: chatContextSchema.optional(),
        }),
      )
      .mutation(async ({ input }) => {
        return assistantService.createSession(input.context);
      }),

    /**
     * 세션 삭제
     */
    deleteSession: publicProcedure
      .input(z.object({ sessionId: z.string().min(1) }))
      .mutation(async ({ input }) => {
        const deleted = await assistantService.deleteSession(input.sessionId);
        if (!deleted) {
          throw new Error('Session not found');
        }
        return { success: true };
      }),

    /**
     * 채팅 (비스트리밍)
     */
    chat: publicProcedure
      .input(chatRequestSchema)
      .mutation(async ({ input }) => {
        return assistantService.chat({
          sessionId: input.sessionId,
          message: input.message,
          context: input.context
            ? {
                framework: input.context.framework as
                  | 'react'
                  | 'vue'
                  | 'angular'
                  | 'vanilla'
                  | undefined,
                libraryVersions: input.context.libraryVersions,
                projectType: input.context.projectType,
              }
            : undefined,
          libraryFilter: input.libraryFilter,
        });
      }),

    /**
     * 코드 분석
     */
    analyzeCode: publicProcedure
      .input(analyzeCodeSchema)
      .mutation(async ({ input }) => {
        const analysis = await assistantService.analyzeCode(
          input.code,
          input.libraryName,
          input.framework,
        );
        return { analysis };
      }),

    /**
     * 마이그레이션 가이드 생성
     */
    getMigrationGuide: publicProcedure
      .input(migrationGuideSchema)
      .mutation(async ({ input }) => {
        const guide = await assistantService.getMigrationGuide(
          input.libraryName,
          input.fromVersion,
          input.toVersion,
          input.framework,
        );
        return { guide };
      }),
  });
};

export type AssistantRouter = ReturnType<typeof createAssistantRouter>;
