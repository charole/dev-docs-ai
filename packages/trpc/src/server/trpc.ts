import { initTRPC } from '@trpc/server';
import superjson from 'superjson';

/**
 * tRPC Context - 요청마다 전달되는 컨텍스트
 * NestJS에서 확장하여 사용할 수 있습니다
 */
export interface Context {
  // 필요에 따라 확장 (예: user, session 등)
}

/**
 * tRPC 초기화
 */
const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape }) {
    return shape;
  },
});

/**
 * 라우터 생성을 위한 헬퍼
 */
export const router = t.router;

/**
 * Public procedure - 인증 없이 접근 가능
 */
export const publicProcedure = t.procedure;

/**
 * Middleware 생성을 위한 헬퍼
 */
export const middleware = t.middleware;

/**
 * 라우터 병합을 위한 헬퍼
 */
export const mergeRouters = t.mergeRouters;
