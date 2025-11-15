import { createTRPCReact, type CreateTRPCReact } from '@trpc/react-query';

import type { AppRouter } from '../types';

/**
 * React용 tRPC 클라이언트
 * React Query와 통합된 hooks를 제공합니다
 */
export const trpc: CreateTRPCReact<AppRouter, unknown> =
  createTRPCReact<AppRouter>();

export { QueryClient, QueryClientProvider } from '@tanstack/react-query';
export { httpBatchLink } from '@trpc/client';
export { default as superjson } from 'superjson';
