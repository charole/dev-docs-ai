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
import {
  decodeVersionFromUrl,
  encodeVersionForUrl,
} from '../../../../lib/version-utils';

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
    // 버전에 특수 문자가 포함될 수 있으므로 URL 인코딩
    const encodedVersion = encodeURIComponent(version);
    const res = await fetch(
      `${API_URL}/version/${library}/version/${encodedVersion}`,
      {
        // ISR을 사용하므로 revalidate 시간 동안 캐시
        // 하지만 번역이 추가된 경우를 위해 짧은 revalidate 시간 사용
        next: { revalidate: 3600 }, // 1시간마다 재검증
      },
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
// Next.js는 기본적으로 최대 1000개까지만 생성하므로, 최신 버전 우선으로 생성
// 나머지는 동적 라우팅으로 처리
export async function generateStaticParams() {
  const allVersions = await getAllVersionsForSSG();

  const params: { library: string; version: string }[] = [];

  for (const lib of allVersions) {
    for (const version of lib.versions) {
      params.push({
        library: lib.libraryName,
        // URL에서 슬래시를 ~로 인코딩하여 경로 충돌 방지
        version: encodeVersionForUrl(version),
      });
    }
  }

  // 최대 1000개까지만 SSG로 생성
  // 나머지는 동적 라우팅을 이용해 ISR 방식으로 처리 (dynamicParams = true)
  return params.slice(0, 1000);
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
  const { library, version: encodedVersion } = await params;
  // URL에서 인코딩된 버전을 디코딩 (~ -> /)
  const version = decodeVersionFromUrl(encodedVersion);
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
    <div className="min-h-screen py-16 px-6">
      <div className="max-w-4xl mx-auto space-y-10">
        {/* Back Button */}
        <Link
          href={`/versions/${library}`}
          className="inline-flex items-center gap-2 text-sm text-secondary hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {detail.library.displayName}로 돌아가기
        </Link>

        {/* Breadcrumb */}
        <nav className="flex items-center gap-3 text-sm text-secondary">
          <Link
            href="/versions"
            className="hover:text-foreground transition-colors"
          >
            버전 히스토리
          </Link>
          <span>/</span>
          <Link
            href={`/versions/${library}`}
            className="hover:text-foreground transition-colors"
          >
            {detail.library.displayName}
          </Link>
          <span>/</span>
          <span className="text-foreground font-medium">v{version}</span>
        </nav>

        {/* Header */}
        <header className="space-y-6">
          <div>
            <h1 className="text-4xl font-bold">
              {detail.library.displayName}{' '}
              <span className="font-mono text-primary">v{version}</span>
            </h1>
            <p className="text-lg text-secondary mt-3">
              총 {detail.stats.total}개 변경사항
              {detail.stats.breaking > 0 && (
                <span className="text-red-500 ml-3">
                  • {detail.stats.breaking} Breaking Changes
                </span>
              )}
            </p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-4 gap-4">
            <div className="p-5 rounded-xl bg-card border border-border text-center">
              <div className="text-3xl font-bold">{detail.stats.total}</div>
              <div className="text-sm text-secondary mt-1">전체</div>
            </div>
            <div className="p-5 rounded-xl bg-red-500/10 border border-red-500/20 text-center">
              <div className="text-3xl font-bold text-red-500">
                {detail.stats.breaking}
              </div>
              <div className="text-sm text-red-500/70 mt-1">Breaking</div>
            </div>
            <div className="p-5 rounded-xl bg-green-500/10 border border-green-500/20 text-center">
              <div className="text-3xl font-bold text-green-500">
                {detail.stats.added}
              </div>
              <div className="text-sm text-green-500/70 mt-1">신규</div>
            </div>
            <div className="p-5 rounded-xl bg-yellow-500/10 border border-yellow-500/20 text-center">
              <div className="text-3xl font-bold text-yellow-500">
                {detail.stats.fixed}
              </div>
              <div className="text-sm text-yellow-500/70 mt-1">수정</div>
            </div>
          </div>
        </header>

        {/* Changes by Type */}
        <div className="space-y-10">
          {typeOrder.map((type) => {
            const changes = groupedChanges[type];
            if (!changes || changes.length === 0) return null;

            return (
              <section key={type}>
                <h2 className="text-xl font-semibold mb-5 flex items-center gap-3">
                  {getCategoryIcon(type)}
                  {getCategoryLabel(type)}
                  <span className="text-base font-normal text-secondary">
                    ({changes.length})
                  </span>
                </h2>

                <div className="space-y-4">
                  {changes.map((change) => (
                    <article
                      key={change.id}
                      className={`p-5 rounded-xl border-l-4 ${getCategoryColor(change.changeType)}`}
                    >
                      <div className="flex items-start justify-between gap-6">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-base leading-relaxed">
                            {change.titleKo || change.title}
                          </h3>
                          {(change.descriptionKo || change.description) &&
                            (change.descriptionKo || change.description) !==
                              (change.titleKo || change.title) && (
                              <p className="text-sm text-secondary mt-2 leading-relaxed">
                                {change.descriptionKo || change.description}
                              </p>
                            )}

                          {/* 원문 표시 (번역이 있는 경우에만) */}
                          {(change.titleKo || change.descriptionKo) && (
                            <details className="mt-3">
                              <summary className="text-xs text-secondary cursor-pointer hover:text-foreground transition-colors">
                                원문 보기
                              </summary>
                              <div className="mt-2 p-3 bg-background rounded-lg text-sm text-secondary">
                                <p className="font-medium">{change.title}</p>
                                {change.description &&
                                  change.description !== change.title && (
                                    <p className="mt-1.5">
                                      {change.description}
                                    </p>
                                  )}
                              </div>
                            </details>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {change.prUrl && (
                            <a
                              href={change.prUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-secondary hover:text-primary transition-colors font-mono"
                            >
                              #{change.prUrl.split('/').pop()}
                            </a>
                          )}
                          {change.sourceUrl && (
                            <a
                              href={change.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-secondary hover:text-primary transition-colors"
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
        <div className="p-8 rounded-xl bg-card border border-border text-center">
          <p className="text-secondary mb-5">
            이 버전으로 업그레이드 시 주의사항이 궁금하신가요?
          </p>
          <Link
            href={`/chat?message=${encodeURIComponent(`${detail.library.displayName} v${version} 업그레이드 가이드`)}`}
            className="btn btn-primary inline-flex items-center gap-2"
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
  const { library, version: encodedVersion } = await params;
  const version = decodeVersionFromUrl(encodedVersion);
  const detail = await getVersionDetail(library, version);

  if (!detail) {
    return { title: '페이지를 찾을 수 없습니다' };
  }

  return {
    title: `${detail.library.displayName} v${version} - DevDocs AI`,
    description: `${detail.library.displayName} v${version}의 ${detail.stats.total}개 변경사항을 확인하세요.`,
  };
}

// SSG + ISR 하이브리드 방식:
// - generateStaticParams의 1000개는 빌드 시점에 SSG로 생성
// - 나머지 경로는 ISR로 처리 (요청 시 생성 후 캐시)
export const dynamicParams = true;
export const dynamic = 'force-static';
export const revalidate = 3600; // 1시간마다 재검증 (ISR)
