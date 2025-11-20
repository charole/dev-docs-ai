import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, AlertTriangle, Sparkles, Bug, Trash2 } from 'lucide-react';
import {
  getVersionsForLibrary,
  getAllLibraryNames,
  type VersionChange,
} from '../../../lib/version-data';

// SSG: 빌드 타임에 모든 라이브러리 페이지 생성
export async function generateStaticParams() {
  const libraries = getAllLibraryNames();
  return libraries.map((library) => ({ library }));
}

// SSG: 정적 생성
export const dynamic = 'force-static';

function getCategoryIcon(category: VersionChange['highlights'][0]['category']) {
  switch (category) {
    case 'breaking':
      return <AlertTriangle className="w-4 h-4 text-accent-red" />;
    case 'feature':
      return <Sparkles className="w-4 h-4 text-accent-green" />;
    case 'fix':
      return <Bug className="w-4 h-4 text-accent-yellow" />;
    case 'deprecation':
      return <Trash2 className="w-4 h-4 text-accent-purple" />;
  }
}

function getCategoryLabel(
  category: VersionChange['highlights'][0]['category'],
) {
  switch (category) {
    case 'breaking':
      return 'Breaking Change';
    case 'feature':
      return '새 기능';
    case 'fix':
      return '버그 수정';
    case 'deprecation':
      return 'Deprecation';
  }
}

function getCategoryColor(
  category: VersionChange['highlights'][0]['category'],
) {
  switch (category) {
    case 'breaking':
      return 'bg-accent-red/10 text-accent-red border-accent-red/20';
    case 'feature':
      return 'bg-accent-green/10 text-accent-green border-accent-green/20';
    case 'fix':
      return 'bg-accent-yellow/10 text-accent-yellow border-accent-yellow/20';
    case 'deprecation':
      return 'bg-accent-purple/10 text-accent-purple border-accent-purple/20';
  }
}

export default async function LibraryVersionPage({
  params,
}: {
  params: Promise<{ library: string }>;
}) {
  const { library } = await params;
  const data = getVersionsForLibrary(library);

  if (!data) {
    notFound();
  }

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Header */}
        <header>
          <Link
            href="/versions"
            className="inline-flex items-center gap-1 text-sm text-secondary hover:text-foreground transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            버전 히스토리
          </Link>

          <h1 className="text-2xl font-bold">{data.displayName}</h1>
          <p className="text-secondary text-sm mt-1">
            주요 버전 변경사항 ({data.versions.length}개 버전)
          </p>
        </header>

        {/* Version Timeline */}
        <div className="space-y-6">
          {data.versions.map((version, idx) => (
            <article
              key={version.version}
              className="relative pl-6 border-l-2 border-border"
            >
              {/* Timeline dot */}
              <div
                className={`absolute -left-2 top-0 w-4 h-4 rounded-full border-2 border-border ${
                  version.type === 'major'
                    ? 'bg-primary'
                    : version.type === 'minor'
                      ? 'bg-accent-green'
                      : 'bg-secondary'
                }`}
              />

              {/* Version header */}
              <div className="flex items-center gap-3 mb-3">
                <h2 className="text-lg font-semibold font-mono">
                  v{version.version}
                </h2>
                <span
                  className={`text-xs px-2 py-0.5 rounded uppercase ${
                    version.type === 'major'
                      ? 'bg-primary/10 text-primary'
                      : version.type === 'minor'
                        ? 'bg-accent-green/10 text-accent-green'
                        : 'bg-secondary/10 text-secondary'
                  }`}
                >
                  {version.type}
                </span>
                <span className="text-xs text-secondary">{version.date}</span>
              </div>

              {/* Changes */}
              <div className="space-y-2">
                {version.highlights.map((highlight, hIdx) => (
                  <div
                    key={hIdx}
                    className={`p-3 rounded-lg border ${getCategoryColor(highlight.category)}`}
                  >
                    <div className="flex items-start gap-2">
                      {getCategoryIcon(highlight.category)}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium opacity-70">
                            {getCategoryLabel(highlight.category)}
                          </span>
                        </div>
                        <p className="font-medium mt-0.5">{highlight.title}</p>
                        {highlight.description && (
                          <p className="text-sm opacity-70 mt-1">
                            {highlight.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Spacer for timeline */}
              {idx < data.versions.length - 1 && <div className="h-6" />}
            </article>
          ))}
        </div>

        {/* CTA */}
        <div className="p-4 rounded-lg bg-card border border-border text-center">
          <p className="text-sm text-secondary mb-3">
            버전 업그레이드에 대해 더 자세한 내용이 궁금하신가요?
          </p>
          <Link
            href={`/chat?message=${encodeURIComponent(`${data.displayName} 최신 버전 마이그레이션 가이드`)}`}
            className="btn btn-primary text-sm"
          >
            AI에게 질문하기
          </Link>
        </div>
      </div>
    </div>
  );
}

// 메타데이터 생성
export async function generateMetadata({
  params,
}: {
  params: Promise<{ library: string }>;
}) {
  const { library } = await params;
  const data = getVersionsForLibrary(library);

  if (!data) {
    return { title: '페이지를 찾을 수 없습니다' };
  }

  return {
    title: `${data.displayName} 버전 히스토리 - DevDocs AI`,
    description: `${data.displayName}의 주요 버전 변경사항과 Breaking Changes를 확인하세요.`,
  };
}
