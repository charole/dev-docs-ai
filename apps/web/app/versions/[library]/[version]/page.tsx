import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  AlertTriangle,
  Sparkles,
  Bug,
  Trash2,
  RefreshCw,
  ExternalLink,
  Shield,
} from 'lucide-react';

interface VersionChange {
  id: string;
  version: string;
  changeType:
    | 'breaking'
    | 'deprecated'
    | 'removed'
    | 'added'
    | 'changed'
    | 'fixed'
    | 'security';
  category: string;
  title: string;
  description: string;
  titleKo?: string;
  descriptionKo?: string;
  sourceUrl?: string;
  prUrl?: string;
}

interface VersionDetail {
  library: { name: string; displayName: string };
  version: string;
  changes: VersionChange[];
  stats: { total: number; breaking: number; added: number; fixed: number };
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

async function getVersionDetail(
  library: string,
  version: string,
): Promise<VersionDetail | null> {
  try {
    const res = await fetch(
      `${API_URL}/version/${library}/version/${version}`,
      { cache: 'force-cache' }, // SSG: 빌드 시점에 캐시
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data.error) return null;
    return data;
  } catch {
    return null;
  }
}

async function getAllVersionsForSSG(): Promise<
  { libraryName: string; versions: string[] }[]
> {
  try {
    const res = await fetch(`${API_URL}/version/ssg/all-versions`, {
      cache: 'force-cache',
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

// 빌드 시점에 모든 버전 페이지 생성
export async function generateStaticParams() {
  const allVersions = await getAllVersionsForSSG();

  const params: { library: string; version: string }[] = [];

  for (const lib of allVersions) {
    for (const version of lib.versions) {
      params.push({
        library: lib.libraryName,
        version: version,
      });
    }
  }

  return params;
}

function getCategoryIcon(changeType: VersionChange['changeType']) {
  const icons = {
    breaking: <AlertTriangle className="w-5 h-5" />,
    removed: <Trash2 className="w-5 h-5" />,
    added: <Sparkles className="w-5 h-5" />,
    fixed: <Bug className="w-5 h-5" />,
    deprecated: <Trash2 className="w-5 h-5" />,
    changed: <RefreshCw className="w-5 h-5" />,
    security: <Shield className="w-5 h-5" />,
  };
  return icons[changeType] || <RefreshCw className="w-5 h-5" />;
}

function getCategoryLabel(changeType: VersionChange['changeType']) {
  const labels: Record<VersionChange['changeType'], string> = {
    breaking: '⚠️ Breaking Change',
    removed: '🗑️ 제거됨',
    added: '✨ 신규 기능',
    fixed: '🐛 버그 수정',
    deprecated: '📦 Deprecated',
    changed: '🔄 변경됨',
    security: '🔒 보안',
  };
  return labels[changeType] || changeType;
}

function getCategoryColor(changeType: VersionChange['changeType']) {
  const colors: Record<VersionChange['changeType'], string> = {
    breaking: 'border-l-red-500 bg-red-500/5',
    removed: 'border-l-red-500 bg-red-500/5',
    added: 'border-l-green-500 bg-green-500/5',
    fixed: 'border-l-yellow-500 bg-yellow-500/5',
    deprecated: 'border-l-purple-500 bg-purple-500/5',
    changed: 'border-l-blue-500 bg-blue-500/5',
    security: 'border-l-orange-500 bg-orange-500/5',
  };
  return colors[changeType] || 'border-l-secondary bg-secondary/5';
}

export default async function VersionDetailPage({
  params,
}: {
  params: Promise<{ library: string; version: string }>;
}) {
  const { library, version } = await params;
  const detail = await getVersionDetail(library, version);

  if (!detail) {
    notFound();
  }

  // 타입별로 그룹화
  const groupedChanges: Record<string, VersionChange[]> = {};
  for (const change of detail.changes) {
    const key = change.changeType;
    if (!groupedChanges[key]) {
      groupedChanges[key] = [];
    }
    groupedChanges[key].push(change);
  }

  // 표시 순서
  const typeOrder: VersionChange['changeType'][] = [
    'breaking',
    'removed',
    'deprecated',
    'added',
    'changed',
    'fixed',
    'security',
  ];

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-secondary">
          <Link href="/versions" className="hover:text-foreground">
            버전 히스토리
          </Link>
          <span>/</span>
          <Link href={`/versions/${library}`} className="hover:text-foreground">
            {detail.library.displayName}
          </Link>
          <span>/</span>
          <span className="text-foreground font-medium">v{version}</span>
        </nav>

        {/* Header */}
        <header className="space-y-4">
          <Link
            href={`/versions/${library}`}
            className="inline-flex items-center gap-1 text-sm text-secondary hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {detail.library.displayName} 버전 목록
          </Link>

          <div>
            <h1 className="text-3xl font-bold">
              {detail.library.displayName}{' '}
              <span className="font-mono text-primary">v{version}</span>
            </h1>
            <p className="text-secondary mt-2">
              총 {detail.stats.total}개 변경사항
              {detail.stats.breaking > 0 && (
                <span className="text-red-500 ml-2">
                  • {detail.stats.breaking} Breaking Changes
                </span>
              )}
            </p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-card border border-border text-center">
              <div className="text-xl font-bold">{detail.stats.total}</div>
              <div className="text-xs text-secondary">전체</div>
            </div>
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-center">
              <div className="text-xl font-bold text-red-500">
                {detail.stats.breaking}
              </div>
              <div className="text-xs text-red-500/70">Breaking</div>
            </div>
            <div className="p-3 rounded-lg bg-green-500/10 border border-green-500/20 text-center">
              <div className="text-xl font-bold text-green-500">
                {detail.stats.added}
              </div>
              <div className="text-xs text-green-500/70">신규</div>
            </div>
            <div className="p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-center">
              <div className="text-xl font-bold text-yellow-500">
                {detail.stats.fixed}
              </div>
              <div className="text-xs text-yellow-500/70">수정</div>
            </div>
          </div>
        </header>

        {/* Changes by Type */}
        <div className="space-y-6">
          {typeOrder.map((type) => {
            const changes = groupedChanges[type];
            if (!changes || changes.length === 0) return null;

            return (
              <section key={type}>
                <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
                  {getCategoryIcon(type)}
                  {getCategoryLabel(type)}
                  <span className="text-sm font-normal text-secondary">
                    ({changes.length})
                  </span>
                </h2>

                <div className="space-y-3">
                  {changes.map((change) => (
                    <article
                      key={change.id}
                      className={`p-4 rounded-lg border-l-4 ${getCategoryColor(change.changeType)}`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-medium">
                            {change.titleKo || change.title}
                          </h3>
                          {(change.descriptionKo || change.description) &&
                            (change.descriptionKo || change.description) !==
                              (change.titleKo || change.title) && (
                              <p className="text-sm text-secondary mt-1">
                                {change.descriptionKo || change.description}
                              </p>
                            )}

                          {/* 원문 표시 (번역이 있는 경우) */}
                          {change.titleKo && (
                            <details className="mt-2">
                              <summary className="text-xs text-secondary cursor-pointer hover:text-foreground">
                                원문 보기
                              </summary>
                              <div className="mt-1 p-2 bg-background rounded text-xs text-secondary">
                                <p className="font-medium">{change.title}</p>
                                {change.description !== change.title && (
                                  <p className="mt-1">{change.description}</p>
                                )}
                              </div>
                            </details>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {change.prUrl && (
                            <a
                              href={change.prUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-secondary hover:text-primary"
                            >
                              #{change.prUrl.split('/').pop()}
                            </a>
                          )}
                          {change.sourceUrl && (
                            <a
                              href={change.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-secondary hover:text-primary"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {/* CTA */}
        <div className="p-4 rounded-lg bg-card border border-border text-center">
          <p className="text-sm text-secondary mb-3">
            이 버전으로 업그레이드 시 주의사항이 궁금하신가요?
          </p>
          <Link
            href={`/chat?message=${encodeURIComponent(`${detail.library.displayName} v${version} 업그레이드 가이드`)}`}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-primary text-white hover:opacity-90 transition-opacity"
          >
            <Sparkles className="w-4 h-4" />
            AI에게 질문하기
          </Link>
        </div>
      </div>
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ library: string; version: string }>;
}) {
  const { library, version } = await params;
  const detail = await getVersionDetail(library, version);

  if (!detail) {
    return { title: '페이지를 찾을 수 없습니다' };
  }

  return {
    title: `${detail.library.displayName} v${version} - DevDocs AI`,
    description: `${detail.library.displayName} v${version}의 ${detail.stats.total}개 변경사항을 확인하세요.`,
  };
}

// 완전한 SSG (ISR 없음)
export const dynamic = 'force-static';
export const revalidate = false;
