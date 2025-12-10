/**
 * Server Components에서 tRPC를 사용하기 위한 헬퍼
 * Next.js App Router의 Server Components에서 직접 호출 가능
 */

import { createTRPCProxyClient, httpBatchLink } from '@trpc/client';
import superjson from 'superjson';
import type { AppRouter } from '@repo/trpc/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

/**
 * Server Components에서 사용할 tRPC 클라이언트
 */
export const trpcServer = createTRPCProxyClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${API_URL}/trpc`,
      transformer: superjson,
    }),
  ],
});
