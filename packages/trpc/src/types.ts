import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';

import type {
  router,
  LinksRouter,
  AssistantRouter,
  VersionRouter,
} from './server';

/**
 * 앱 전체 라우터 타입
 * NestJS에서 실제 라우터를 구성할 때 이 타입과 일치해야 합니다
 */
export type AppRouter = ReturnType<
  typeof router<{
    links: LinksRouter;
    assistant: AssistantRouter;
    version: VersionRouter;
  }>
>;

/**
 * 라우터 입력 타입 추론 헬퍼
 */
export type RouterInputs = inferRouterInputs<AppRouter>;

/**
 * 라우터 출력 타입 추론 헬퍼
 */
export type RouterOutputs = inferRouterOutputs<AppRouter>;
