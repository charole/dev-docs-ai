import Link from 'next/link';
import {
  GitCompare,
  ChevronRight,
  AlertTriangle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';

interface VersionSummary {
  libraryName: string;
  libraryDisplayName: string;
  latestVersion: string;
  totalChanges: number;
  breakingChanges: number;
  versions: { version: string; changeCount: number }[];
}

async function getVersionsSummary(): Promise<VersionSummary[]> {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/version/summary`,
      { next: { revalidate: 300 } },
    );
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

export default async function VersionsPage() {
  const summaries = await getVersionsSummary();

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Header */}
        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <GitCompare className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-bold">버전 히스토리</h1>
          </div>
          <p className="text-secondary text-sm">
            GitHub Releases에서 자동 수집된 라이브러리별 변경사항
          </p>
        </header>

        {/* Stats */}
        {summaries.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 rounded-lg border border-border bg-card text-center">
              <div className="text-2xl font-bold text-primary">
                {summaries.reduce((acc, s) => acc + s.versions.length, 0)}
              </div>
              <div className="text-xs text-secondary mt-1">총 버전</div>
            </div>
            <div className="p-4 rounded-lg border border-border bg-card text-center">
              <div className="text-2xl font-bold text-foreground">
                {summaries.reduce((acc, s) => acc + s.totalChanges, 0)}
              </div>
              <div className="text-xs text-secondary mt-1">변경사항</div>
            </div>
            <div className="p-4 rounded-lg border border-border bg-card text-center">
              <div className="text-2xl font-bold text-accent-red">
                {summaries.reduce((acc, s) => acc + s.breakingChanges, 0)}
              </div>
              <div className="text-xs text-secondary mt-1">Breaking</div>
            </div>
          </div>
        )}

        {/* Library List */}
        {summaries.length === 0 ? (
          <div className="text-center py-12 space-y-4">
            <RefreshCw className="w-12 h-12 text-secondary mx-auto" />
            <div>
              <p className="text-secondary mb-2">버전 데이터가 없습니다.</p>
              <p className="text-xs text-secondary">
                GitHub Releases 동기화가 필요합니다.
              </p>
            </div>
            <code className="text-xs bg-card border border-border p-2 rounded inline-block">
              POST /version/sync-all
            </code>
          </div>
        ) : (
          <div className="space-y-3">
            {summaries.map((lib) => (
              <Link
                key={lib.libraryName}
                href={`/versions/${lib.libraryName}`}
                className="flex items-center justify-between p-4 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h2 className="font-medium">{lib.libraryDisplayName}</h2>
                    <span className="text-xs text-secondary bg-background px-2 py-0.5 rounded font-mono">
                      v{lib.latestVersion}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-secondary">
                    <span className="flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {lib.versions.length} 버전
                    </span>
                    <span>{lib.totalChanges} 변경사항</span>
                    {lib.breakingChanges > 0 && (
                      <span className="flex items-center gap-1 text-accent-red">
                        <AlertTriangle className="w-3 h-3" />
                        {lib.breakingChanges} breaking
                      </span>
                    )}
                  </div>

                  {/* Recent versions preview */}
                  {lib.versions.length > 0 && (
                    <div className="flex items-center gap-1.5 mt-2">
                      {lib.versions.slice(0, 5).map((v) => (
                        <span
                          key={v.version}
                          className="text-xs px-1.5 py-0.5 rounded bg-background text-secondary font-mono"
                        >
                          {v.version}
                        </span>
                      ))}
                      {lib.versions.length > 5 && (
                        <span className="text-xs text-secondary">
                          +{lib.versions.length - 5}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <ChevronRight className="w-5 h-5 text-secondary group-hover:text-primary transition-colors shrink-0 ml-4" />
              </Link>
            ))}
          </div>
        )}

        {/* Info Box */}
        <div className="p-4 rounded-lg bg-card border border-border">
          <h3 className="font-medium mb-2 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-primary" />
            자동 동기화
          </h3>
          <ul className="text-sm text-secondary space-y-1">
            <li>• GitHub Releases API에서 버전 정보 자동 수집</li>
            <li>• Breaking Changes, 신규 기능, 버그 수정 자동 분류</li>
            <li>• 5분마다 캐시 갱신 (ISR)</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export const revalidate = 300;
