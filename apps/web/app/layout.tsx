import type { Metadata } from 'next';

import { TRPCProvider } from '../lib/trpc-provider';

import './globals.css';

export const metadata: Metadata = {
  title: 'DevDocs AI - 스마트 개발 라이브러리 어시스턴트',
  description:
    'AG Grid, Highcharts 등 인기 라이브러리의 공식 문서를 AI가 분석하여 맞춤형 답변, 코드 리뷰, 마이그레이션 가이드를 제공합니다.',
  keywords: [
    'AG Grid',
    'Highcharts',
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
    <html lang="ko">
      <body>
        <TRPCProvider>{children}</TRPCProvider>
      </body>
    </html>
  );
}
