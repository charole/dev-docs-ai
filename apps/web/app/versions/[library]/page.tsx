import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, AlertTriangle, Sparkles, Bug, Trash2 } from 'lucide-react';

interface VersionChange {
  id: string;
  version: string;
  changeType:
    | 'breaking'
    | 'deprecated'
    | 'removed'
    | 'added'
    | 'changed'
    | 'fixed';
  category: string;
  title: string;
  description: string;
}

interface LibraryInfo {
  name: string;
  displayName: string;
  latestVersion: string;
}

async function getLibraryInfo(
  libraryName: string,
): Promise<LibraryInfo | null> {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/crawler/libraries`,
      { next: { revalidate: 300 } },
    );
    if (!res.ok) return null;
    const libraries = await res.json();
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
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/version/${libraryName}/changes`,
      { next: { revalidate: 300 } },
    );
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

function getCategoryIcon(changeType: VersionChange['changeType']) {
  switch (changeType) {
    case 'breaking':
    case 'removed':
      return <AlertTriangle className="w-4 h-4 text-accent-red" />;
    case 'added':
      return <Sparkles className="w-4 h-4 text-accent-green" />;
    case 'fixed':
      return <Bug className="w-4 h-4 text-accent-yellow" />;
    case 'deprecated':
      return <Trash2 className="w-4 h-4 text-accent-purple" />;
    default:
      return <Sparkles className="w-4 h-4 text-secondary" />;
  }
}

function getCategoryLabel(changeType: VersionChange['changeType']) {
  switch (changeType) {
    case 'breaking':
      return 'Breaking Change';
    case 'removed':
      return '제거됨';
    case 'added':
      return '새 기능';
    case 'fixed':
      return '버그 수정';
    case 'deprecated':
      return 'Deprecated';
    case 'changed':
      return '변경됨';
    default:
      return changeType;
  }
}

function getCategoryColor(changeType: VersionChange['changeType']) {
  switch (changeType) {
    case 'breaking':
    case 'removed':
      return 'bg-accent-red/10 text-accent-red border-accent-red/20';
    case 'added':
      return 'bg-accent-green/10 text-accent-green border-accent-green/20';
    case 'fixed':
      return 'bg-accent-yellow/10 text-accent-yellow border-accent-yellow/20';
    case 'deprecated':
      return 'bg-accent-purple/10 text-accent-purple border-accent-purple/20';
    default:
      return 'bg-secondary/10 text-secondary border-secondary/20';
  }
}

// 버전별로 그룹화
function groupByVersion(changes: VersionChange[]) {
  const grouped = new Map<string, VersionChange[]>();
  for (const change of changes) {
    const existing = grouped.get(change.version) || [];
    existing.push(change);
    grouped.set(change.version, existing);
  }
  // 버전 내림차순 정렬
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

          <h1 className="text-2xl font-bold">{libraryInfo.displayName}</h1>
          <p className="text-secondary text-sm mt-1">
            최신 버전: {libraryInfo.latestVersion} · {changes.length}개 변경사항
          </p>
        </header>

        {/* Version Timeline */}
        {groupedChanges.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-secondary mb-4">
              등록된 버전 변경사항이 없습니다.
            </p>
            <code className="text-xs bg-card p-2 rounded">
              POST /version/seed
            </code>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedChanges.map(([version, versionChanges], idx) => (
              <article
                key={version}
                className="relative pl-6 border-l-2 border-border"
              >
                {/* Timeline dot */}
                <div
                  className={`absolute -left-2 top-0 w-4 h-4 rounded-full border-2 border-border ${
                    version.endsWith('.0.0')
                      ? 'bg-primary'
                      : version.endsWith('.0')
                        ? 'bg-accent-green'
                        : 'bg-secondary'
                  }`}
                />

                {/* Version header */}
                <div className="flex items-center gap-3 mb-3">
                  <h2 className="text-lg font-semibold font-mono">
                    v{version}
                  </h2>
                  <span
                    className={`text-xs px-2 py-0.5 rounded uppercase ${
                      version.endsWith('.0.0')
                        ? 'bg-primary/10 text-primary'
                        : version.endsWith('.0')
                          ? 'bg-accent-green/10 text-accent-green'
                          : 'bg-secondary/10 text-secondary'
                    }`}
                  >
                    {version.endsWith('.0.0')
                      ? 'major'
                      : version.endsWith('.0')
                        ? 'minor'
                        : 'patch'}
                  </span>
                </div>

                {/* Changes */}
                <div className="space-y-2">
                  {versionChanges.map((change) => (
                    <div
                      key={change.id}
                      className={`p-3 rounded-lg border ${getCategoryColor(change.changeType)}`}
                    >
                      <div className="flex items-start gap-2">
                        {getCategoryIcon(change.changeType)}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-medium opacity-70">
                              {getCategoryLabel(change.changeType)}
                            </span>
                          </div>
                          <p className="font-medium mt-0.5">{change.title}</p>
                          {change.description &&
                            change.description !== change.title && (
                              <p className="text-sm opacity-70 mt-1">
                                {change.description}
                              </p>
                            )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Spacer for timeline */}
                {idx < groupedChanges.length - 1 && <div className="h-6" />}
              </article>
            ))}
          </div>
        )}

        {/* CTA */}
        <div className="p-4 rounded-lg bg-card border border-border text-center">
          <p className="text-sm text-secondary mb-3">
            버전 업그레이드에 대해 더 자세한 내용이 궁금하신가요?
          </p>
          <Link
            href={`/chat?message=${encodeURIComponent(`${libraryInfo.displayName} 최신 버전 마이그레이션 가이드`)}`}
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
  const libraryInfo = await getLibraryInfo(library);

  if (!libraryInfo) {
    return { title: '페이지를 찾을 수 없습니다' };
  }

  return {
    title: `${libraryInfo.displayName} 버전 히스토리 - DevDocs AI`,
    description: `${libraryInfo.displayName}의 주요 버전 변경사항과 Breaking Changes를 확인하세요.`,
  };
}

export const revalidate = 300; // 5분
