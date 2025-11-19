import type { Metadata } from 'next';

import { TRPCProvider } from '../lib/trpc-provider';
import { ThemeProvider } from '../components/theme-provider';
import { Header } from '../components/layout/header';

import './globals.css';

export const metadata: Metadata = {
  title: 'DevDocs AI - 개발 라이브러리 AI 어시스턴트',
  description:
    'AG Grid, Highcharts, tRPC, TanStack Query 문서를 AI로 검색하고 분석하세요. 코드 리뷰, 버전 마이그레이션 가이드를 무료로 제공합니다.',
  keywords: [
    'AG Grid',
    'Highcharts',
    'tRPC',
    'TanStack Query',
    'React Query',
    'AI',
    '개발 문서',
    '코드 리뷰',
    '마이그레이션',
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>
        <TRPCProvider>
          <ThemeProvider>
            <Header />
            <main>{children}</main>
          </ThemeProvider>
        </TRPCProvider>
      </body>
    </html>
  );
}
