import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Header } from '../../../components/layout/header';
import {
  ArrowLeft,
  ExternalLink,
  Github,
  Package,
  MessageSquare,
  Code2,
  GitCompare,
  BookOpen,
  Zap,
} from 'lucide-react';
import type { Library } from '../../../lib/api';

interface LibraryPageProps {
  params: Promise<{ name: string }>;
}

// SSG - 라이브러리 상세 정보 (정적 생성)
async function getLibrary(name: string): Promise<Library | null> {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/crawler/libraries`,
      { next: { revalidate: 3600 } },
    );
    if (!res.ok) return null;
    const libraries = await res.json();
    return libraries.find((lib: Library) => lib.name === name) || null;
  } catch {
    // 개발 중 목업 데이터
    const mockLibraries: Record<string, Library> = {
      'ag-grid': {
        id: '1',
        name: 'ag-grid',
        displayName: 'AG Grid',
        description:
          'The best JavaScript Data Grid in the world. High-performance, feature-rich, and fully customizable. Used by 90% of Fortune 500 companies.',
        logoUrl: 'https://www.ag-grid.com/images/ag-grid-logo.png',
        latestVersion: '34.3.0',
        supportedFrameworks: ['react', 'vue', 'angular', 'vanilla'],
      },
      highcharts: {
        id: '2',
        name: 'highcharts',
        displayName: 'Highcharts',
        description:
          "Powerful data visualization library for real-world apps. Fast to implement, endlessly flexible, and trusted by 80 of the world's largest 100 companies.",
        logoUrl: 'https://www.highcharts.com/media/logo.svg',
        latestVersion: '11.4.0',
        supportedFrameworks: ['react', 'vue', 'angular', 'vanilla'],
      },
    };
    return mockLibraries[name] || null;
  }
}

const frameworkBadgeColors: Record<string, string> = {
  react: 'bg-[#61DAFB]/10 text-[#61DAFB] border-[#61DAFB]/30',
  vue: 'bg-[#42B883]/10 text-[#42B883] border-[#42B883]/30',
  angular: 'bg-[#DD0031]/10 text-[#DD0031] border-[#DD0031]/30',
  vanilla:
    'bg-[var(--accent-yellow)]/10 text-[var(--accent-yellow)] border-[var(--accent-yellow)]/30',
};

const quickActions = [
  {
    icon: MessageSquare,
    title: 'AI에게 질문하기',
    description: '사용법, 설정, 문제 해결 등 무엇이든 물어보세요',
    href: (name: string) => `/chat?library=${name}`,
    color: 'var(--primary)',
  },
  {
    icon: Code2,
    title: '코드 리뷰 받기',
    description: '작성한 코드를 AI가 분석하고 개선점을 제안합니다',
    href: (name: string) => `/chat?library=${name}&intent=review`,
    color: 'var(--accent-green)',
  },
  {
    icon: GitCompare,
    title: '마이그레이션 가이드',
    description: '버전 업그레이드 시 필요한 변경사항을 확인하세요',
    href: (name: string) => `/chat?library=${name}&intent=migration`,
    color: 'var(--accent-purple)',
  },
];

const popularTopics = {
  'ag-grid': [
    {
      title: '서버 사이드 페이지네이션 구현',
      query: 'AG Grid에서 서버 사이드 페이지네이션을 구현하는 방법',
    },
    {
      title: '커스텀 셀 렌더러 만들기',
      query: 'AG Grid 커스텀 셀 렌더러 만드는 방법',
    },
    { title: '테마 커스터마이징', query: 'AG Grid 테마 커스터마이징 방법' },
    { title: '필터링과 정렬', query: 'AG Grid 필터링과 정렬 기능 구현' },
    {
      title: '행 선택 및 이벤트 처리',
      query: 'AG Grid 행 선택 이벤트 처리 방법',
    },
    {
      title: '대용량 데이터 최적화',
      query: 'AG Grid 대용량 데이터 성능 최적화',
    },
  ],
  highcharts: [
    { title: '반응형 차트 만들기', query: 'Highcharts 반응형 차트 구현 방법' },
    {
      title: '실시간 데이터 업데이트',
      query: 'Highcharts 실시간 데이터 업데이트 방법',
    },
    { title: '커스텀 툴팁 구현', query: 'Highcharts 커스텀 툴팁 만드는 방법' },
    { title: '드릴다운 차트', query: 'Highcharts 드릴다운 차트 구현' },
    { title: '차트 내보내기', query: 'Highcharts 차트 이미지/PDF 내보내기' },
    { title: '다중 축 차트', query: 'Highcharts 다중 Y축 차트 만들기' },
  ],
};

export default async function LibraryDetailPage({ params }: LibraryPageProps) {
  const { name } = await params;
  const library = await getLibrary(name);

  if (!library) {
    notFound();
  }

  const topics = popularTopics[name as keyof typeof popularTopics] || [];

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <Header />

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Back Link */}
        <Link
          href="/libraries"
          className="inline-flex items-center gap-2 text-[var(--secondary)] hover:text-[var(--foreground)] mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          라이브러리 목록으로
        </Link>

        {/* Hero Section */}
        <div className="card p-8 mb-8">
          <div className="flex flex-col md:flex-row gap-6">
            {/* Logo */}
            <div className="flex-shrink-0">
              {library.logoUrl ? (
                <div className="w-24 h-24 rounded-2xl bg-white p-2 relative">
                  <Image
                    src={library.logoUrl}
                    alt={library.displayName}
                    fill
                    className="object-contain p-2"
                    unoptimized
                  />
                </div>
              ) : (
                <div className="w-24 h-24 rounded-2xl bg-[var(--primary-glow)] flex items-center justify-center">
                  <Package className="w-12 h-12 text-[var(--primary)]" />
                </div>
              )}
            </div>

            {/* Info */}
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-2">
                <h1 className="text-3xl font-bold">{library.displayName}</h1>
                {library.latestVersion && (
                  <span className="badge badge-primary">
                    v{library.latestVersion}
                  </span>
                )}
              </div>

              <p className="text-[var(--secondary)] mb-4 max-w-2xl">
                {library.description}
              </p>

              {/* Frameworks */}
              <div className="flex flex-wrap gap-2 mb-4">
                {library.supportedFrameworks.map((framework) => (
                  <span
                    key={framework}
                    className={`px-3 py-1 rounded-full border text-sm font-medium ${
                      frameworkBadgeColors[framework] ||
                      'bg-[var(--card)] border-[var(--border)]'
                    }`}
                  >
                    {framework.charAt(0).toUpperCase() + framework.slice(1)}
                  </span>
                ))}
              </div>

              {/* External Links */}
              <div className="flex gap-3">
                <a
                  href={`https://www.${library.name}.com`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary text-sm"
                >
                  <ExternalLink className="w-4 h-4 mr-1" />
                  공식 문서
                </a>
                <a
                  href={`https://github.com/${library.name}/${library.name}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost text-sm"
                >
                  <Github className="w-4 h-4 mr-1" />
                  GitHub
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold mb-4">빠른 시작</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.title}
                  href={action.href(library.name)}
                  className="card p-5 group hover:translate-y-[-2px] transition-all"
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center mb-3"
                    style={{ backgroundColor: `${action.color}20` }}
                  >
                    <Icon className="w-5 h-5" style={{ color: action.color }} />
                  </div>
                  <h3 className="font-semibold mb-1 group-hover:text-[var(--primary)] transition-colors">
                    {action.title}
                  </h3>
                  <p className="text-sm text-[var(--secondary)]">
                    {action.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Popular Topics */}
        {topics.length > 0 && (
          <section className="mb-12">
            <h2 className="text-xl font-semibold mb-4">인기 주제</h2>
            <div className="grid md:grid-cols-2 gap-3">
              {topics.map((topic) => (
                <Link
                  key={topic.title}
                  href={`/chat?library=${library.name}&q=${encodeURIComponent(topic.query)}`}
                  className="card p-4 flex items-center gap-3 group hover:border-[var(--primary)]"
                >
                  <div className="w-8 h-8 rounded-lg bg-[var(--primary-glow)] flex items-center justify-center flex-shrink-0">
                    <BookOpen className="w-4 h-4 text-[var(--primary)]" />
                  </div>
                  <span className="text-sm font-medium group-hover:text-[var(--primary)] transition-colors">
                    {topic.title}
                  </span>
                  <Zap className="w-4 h-4 text-[var(--secondary)] ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* CTA */}
        <section className="card p-8 text-center bg-gradient-to-r from-[var(--primary-glow)] to-transparent">
          <h2 className="text-2xl font-bold mb-3">
            {library.displayName}에 대해 더 알고 싶으신가요?
          </h2>
          <p className="text-[var(--secondary)] mb-6">
            AI 어시스턴트에게 무엇이든 물어보세요. 공식 문서 기반의 정확한
            답변을 제공합니다.
          </p>
          <Link
            href={`/chat?library=${library.name}`}
            className="btn btn-primary px-6 py-2.5 inline-flex items-center"
          >
            <MessageSquare className="w-5 h-5 mr-2" />
            AI와 대화 시작하기
          </Link>
        </section>
      </main>
    </div>
  );
}

// SSG - 정적 경로 생성
export async function generateStaticParams() {
  return [{ name: 'ag-grid' }, { name: 'highcharts' }];
}

export const revalidate = 3600;
