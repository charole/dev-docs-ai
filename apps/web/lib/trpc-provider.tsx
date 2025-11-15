'use client';

import { useState } from 'react';
import {
  trpc,
  QueryClient,
  QueryClientProvider,
  httpBatchLink,
  superjson,
} from '@repo/trpc/react';

function getBaseUrl() {
  if (typeof window !== 'undefined') {
    // 브라우저에서 실행 중
    return '';
  }
  // SSR
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
}

export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 1000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [
        httpBatchLink({
          url: `${getBaseUrl()}/trpc`,
          transformer: superjson,
        }),
      ],
    }),
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  );
}
