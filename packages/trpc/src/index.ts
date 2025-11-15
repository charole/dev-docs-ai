// 서버 관련 exports
export {
  router,
  publicProcedure,
  middleware,
  mergeRouters,
  type Context,
  createLinksRouter,
  linkSchema,
  createLinkSchema,
  updateLinkSchema,
  type Link,
  type CreateLinkInput,
  type UpdateLinkInput,
  type LinksRouter,
} from './server';

// 타입 exports
export type { AppRouter, RouterInputs, RouterOutputs } from './types';

// Zod re-export (validation에 사용)
export { z } from 'zod';
