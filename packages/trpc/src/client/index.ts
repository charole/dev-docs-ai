import { createTRPCClient, httpBatchLink, type TRPCLink } from '@trpc/client';
import superjson from 'superjson';

import type { AppRouter } from '../types';

export type { AppRouter };

/**
 * Vanilla tRPC 클라이언트 생성
 * React 없이 사용할 때 활용
 */
export const createClient = (url: string) => {
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url,
        transformer: superjson,
      }),
    ],
  });
};

export { httpBatchLink, type TRPCLink };
