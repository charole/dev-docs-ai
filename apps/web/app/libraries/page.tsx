import { Suspense } from 'react';
import { Header } from '../../components/layout/header';
import {
  LibraryCard,
  LibraryCardSkeleton,
} from '../../components/library/library-card';
import type { Library } from '../../lib/api';

// SSR - 라이브러리 목록을 서버에서 가져옴
async function getLibraries(): Promise<Library[]> {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/assistant/libraries`,
      { next: { revalidate: 3600 } }, // 1시간마다 재검증
    );
    if (!res.ok) return [];
    return res.json();
  } catch {
    // 개발 중에는 목업 데이터 반환
    return [
      {
        id: '1',
        name: 'ag-grid',
        displayName: 'AG Grid',
        description:
          'The best JavaScript Data Grid in the world. High-performance, feature-rich, and fully customizable.',
        logoUrl: 'https://www.ag-grid.com/images/ag-grid-logo.png',
        latestVersion: '34.3.0',
        supportedFrameworks: ['react', 'vue', 'angular', 'vanilla'],
      },
      {
        id: '2',
        name: 'highcharts',
        displayName: 'Highcharts',
        description:
          'Powerful data visualization library for real-world apps. Fast, flexible, and trusted by major companies.',
        logoUrl: 'https://www.highcharts.com/media/logo.svg',
        latestVersion: '11.4.0',
        supportedFrameworks: ['react', 'vue', 'angular', 'vanilla'],
      },
    ];
  }
}

function LibraryListSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {[1, 2, 3, 4].map((i) => (
        <LibraryCardSkeleton key={i} />
      ))}
    </div>
  );
}

async function LibraryList() {
  const libraries = await getLibraries();

  if (libraries.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-[var(--secondary)]">등록된 라이브러리가 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {libraries.map((library) => (
        <LibraryCard key={library.id} library={library} />
      ))}
    </div>
  );
}

export default function LibrariesPage() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <Header />

      <main className="max-w-6xl mx-auto px-4 py-12">
        <div className="mb-10">
          <h1 className="text-3xl font-bold mb-3">
            지원 <span className="gradient-text">라이브러리</span>
          </h1>
          <p className="text-[var(--secondary)]">
            AI 어시스턴트가 지원하는 개발 라이브러리 목록입니다. 각 라이브러리에
            대해 질문하고, 코드 리뷰를 받고, 마이그레이션 가이드를 확인하세요.
          </p>
        </div>

        <Suspense fallback={<LibraryListSkeleton />}>
          <LibraryList />
        </Suspense>
      </main>
    </div>
  );
}

// ISR - 정적 생성 + 주기적 재검증
export const revalidate = 3600;
