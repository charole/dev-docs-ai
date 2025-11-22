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
  GitBranch,
} from 'lucide-react';
import { encodeVersionForUrl } from '../../../lib/version-utils';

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
  sourceUrl?: string;
  prUrl?: string;
}

interface LibraryInfo {
  id: string;
  name: string;
  displayName: string;
  latestVersion: string;
  githubUrl?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

async function getLibraries(): Promise<LibraryInfo[]> {
  try {
    const res = await fetch(`${API_URL}/crawler/libraries`, {
      cache: 'force-cache',
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

async function getLibraryInfo(
  libraryName: string,
): Promise<LibraryInfo | null> {
  try {
    const libraries = await getLibraries();
    return (
      libraries.find((lib: LibraryInfo) => lib.name === libraryName) || null
    );
  } catch {
    return null;
  }
}

async function getVersionChanges(
  libraryName: string,
): Promise<VersionChange[]> {
  try {
    const res = await fetch(`${API_URL}/version/${libraryName}/changes`, {
      cache: 'force-cache',
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

// 빌드 시점에 모든 라이브러리 페이지 생성
export async function generateStaticParams() {
  const libraries = await getLibraries();
  return libraries.map((lib) => ({
    library: lib.name,
  }));
}

function getCategoryIcon(changeType: VersionChange['changeType']) {
  switch (changeType) {
    case 'breaking':
    case 'removed':
      return <AlertTriangle className="w-4 h-4" />;
    case 'added':
      return <Sparkles className="w-4 h-4" />;
    case 'fixed':
      return <Bug className="w-4 h-4" />;
    case 'deprecated':
      return <Trash2 className="w-4 h-4" />;
    case 'security':
      return <AlertTriangle className="w-4 h-4" />;
    default:
      return <RefreshCw className="w-4 h-4" />;
  }
}

function getCategoryLabel(changeType: VersionChange['changeType']) {
  const labels: Record<VersionChange['changeType'], string> = {
    breaking: 'Breaking',
    removed: '제거됨',
    added: '신규',
    fixed: '수정',
    deprecated: 'Deprecated',
    changed: '변경',
    security: '보안',
  };
  return labels[changeType] || changeType;
}

function getCategoryColor(changeType: VersionChange['changeType']) {
  const colors: Record<VersionChange['changeType'], string> = {
    breaking: 'bg-red-500/10 text-red-400 border-red-500/30',
    removed: 'bg-red-500/10 text-red-400 border-red-500/30',
    added: 'bg-green-500/10 text-green-400 border-green-500/30',
    fixed: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30',
    deprecated: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
    changed: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    security: 'bg-orange-500/10 text-orange-400 border-orange-500/30',
  };
  return (
    colors[changeType] || 'bg-secondary/10 text-secondary border-secondary/20'
  );
}

function getVersionType(version: string): 'major' | 'minor' | 'patch' {
  const parts = version.split('.');
  if (parts[1] === '0' && parts[2] === '0') return 'major';
  if (parts[2] === '0') return 'minor';
  return 'patch';
}

// 버전별로 그룹화
function groupByVersion(changes: VersionChange[]) {
  const grouped = new Map<string, VersionChange[]>();
  for (const change of changes) {
    const existing = grouped.get(change.version) || [];
    existing.push(change);
    grouped.set(change.version, existing);
  }
  return Array.from(grouped.entries()).sort((a, b) => {
    const partsA = a[0].split('.').map(Number);
    const partsB = b[0].split('.').map(Number);
    for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
      const diff = (partsB[i] || 0) - (partsA[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  });
}

export default async function LibraryVersionPage({
  params,
}: {
  params: Promise<{ library: string }>;
}) {
  const { library } = await params;
  const [libraryInfo, changes] = await Promise.all([
    getLibraryInfo(library),
    getVersionChanges(library),
  ]);

  if (!libraryInfo) {
    notFound();
  }

  const groupedChanges = groupByVersion(changes);
  const breakingCount = changes.filter(
    (c) => c.changeType === 'breaking' || c.changeType === 'removed',
  ).length;

  return (
    <div className="min-h-screen py-16 px-6">
      <div className="max-w-4xl mx-auto space-y-10">
        {/* Header */}
        <header className="space-y-6">
          <Link
            href="/versions"
            className="inline-flex items-center gap-2 text-sm text-secondary hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            버전 히스토리
          </Link>

          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <h1 className="text-3xl font-bold">{libraryInfo.displayName}</h1>
              <p className="text-secondary mt-2">
                최신 v{libraryInfo.latestVersion} · {changes.length}개 변경사항 ·{' '}
                {groupedChanges.length}개 버전
              </p>
            </div>

            {libraryInfo.githubUrl && (
              <a
                href={`${libraryInfo.githubUrl}/releases`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 text-sm text-secondary hover:text-primary bg-card border border-border rounded-lg transition-colors"
              >
                <GitBranch className="w-4 h-4" />
                GitHub Releases
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {/* Stats Bar */}
          <div className="flex items-center gap-6 text-sm flex-wrap">
            <span className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-green-500/10 text-green-500">
              <Sparkles className="w-4 h-4" />
              {changes.filter((c) => c.changeType === 'added').length} 신규
            </span>
            <span className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-yellow-500/10 text-yellow-500">
              <Bug className="w-4 h-4" />
              {changes.filter((c) => c.changeType === 'fixed').length} 수정
            </span>
            {breakingCount > 0 && (
              <span className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/10 text-red-500">
                <AlertTriangle className="w-4 h-4" />
                {breakingCount} Breaking
              </span>
            )}
          </div>
        </header>

        {/* Version Timeline */}
        {groupedChanges.length === 0 ? (
          <div className="text-center py-20 space-y-6">
            <RefreshCw className="w-16 h-16 text-secondary mx-auto" />
            <div>
              <p className="text-lg text-secondary mb-2">
                등록된 버전 변경사항이 없습니다.
              </p>
              <p className="text-sm text-secondary">
                GitHub Releases 동기화가 필요합니다.
              </p>
            </div>
            <code className="text-sm bg-card border border-border px-4 py-2 rounded-lg inline-block font-mono">
              POST /version/sync/{library}
            </code>
          </div>
        ) : (
          <div className="space-y-8">
            {groupedChanges.map(([version, versionChanges], idx) => {
              const versionType = getVersionType(version);
              const hasBreaking = versionChanges.some(
                (c) =>
                  c.changeType === 'breaking' || c.changeType === 'removed',
              );

              return (
                <article
                  key={version}
                  className="relative pl-8 border-l-2 border-border"
                >
                  {/* Timeline dot */}
                  <div
                    className={`absolute -left-2.5 top-1 w-5 h-5 rounded-full border-2 ${
                      hasBreaking
                        ? 'bg-red-500 border-red-500'
                        : versionType === 'major'
                          ? 'bg-primary border-primary'
                          : versionType === 'minor'
                            ? 'bg-green-500 border-green-500'
                            : 'bg-secondary border-border'
                    }`}
                  />

                  {/* Version header */}
                  <div className="flex items-center gap-3 mb-4 flex-wrap">
                    <Link
                      href={`/versions/${library}/${encodeVersionForUrl(version)}`}
                      className="text-xl font-bold font-mono hover:text-primary transition-colors"
                    >
                      v{version}
                    </Link>
                    <span
                      className={`text-xs px-2.5 py-1 rounded-lg uppercase font-semibold ${
                        versionType === 'major'
                          ? 'bg-primary/10 text-primary'
                          : versionType === 'minor'
                            ? 'bg-green-500/10 text-green-500'
                            : 'bg-secondary/10 text-secondary'
                      }`}
                    >
                      {versionType}
                    </span>
                    {hasBreaking && (
                      <span className="text-xs px-2.5 py-1 rounded-lg bg-red-500/10 text-red-500 uppercase font-semibold">
                        Breaking
                      </span>
                    )}
                    <span className="text-sm text-secondary">
                      {versionChanges.length}개 변경
                    </span>
                    <Link
                      href={`/versions/${library}/${encodeVersionForUrl(version)}`}
                      className="text-sm text-primary hover:underline ml-auto font-medium"
                    >
                      상세 보기 →
                    </Link>
                  </div>

                  {/* Changes */}
                  <div className="space-y-3">
                    {versionChanges.map((change) => (
                      <div
                        key={change.id}
                        className={`p-4 rounded-xl border ${getCategoryColor(change.changeType)}`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="shrink-0 mt-0.5">
                            {getCategoryIcon(change.changeType)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-3 flex-wrap mb-1.5">
                              <span className="text-xs font-semibold opacity-80">
                                {getCategoryLabel(change.changeType)}
                              </span>
                              {change.prUrl && (
                                <a
                                  href={change.prUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs opacity-60 hover:opacity-100 transition-opacity font-mono"
                                >
                                  #{change.prUrl.split('/').pop()}
                                </a>
                              )}
                            </div>
                            <p className="text-sm font-medium leading-relaxed">
                              {change.title}
                            </p>
                          </div>
                          {change.sourceUrl && (
                            <a
                              href={change.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 p-1.5 opacity-50 hover:opacity-100 transition-opacity"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {idx < groupedChanges.length - 1 && <div className="h-2" />}
                </article>
              );
            })}
          </div>
        )}

        {/* CTA */}
        <div className="p-8 rounded-xl bg-card border border-border text-center">
          <p className="text-secondary mb-4">
            버전 업그레이드에 대해 더 자세한 내용이 궁금하신가요?
          </p>
          <Link
            href={`/chat?message=${encodeURIComponent(`${libraryInfo.displayName} 최신 버전 마이그레이션 가이드`)}`}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-xl bg-primary text-white hover:opacity-90 transition-opacity"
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
  params: Promise<{ library: string }>;
}) {
  const { library } = await params;
  const libraryInfo = await getLibraryInfo(library);

  if (!libraryInfo) {
    return { title: '페이지를 찾을 수 없습니다' };
  }

  return {
    title: `${libraryInfo.displayName} 버전 히스토리 - DevDocs AI`,
    description: `${libraryInfo.displayName}의 주요 버전 변경사항과 Breaking Changes를 확인하세요.`,
  };
}

// 완전한 SSG (ISR 없음)
export const dynamic = 'force-static';
export const revalidate = false;
