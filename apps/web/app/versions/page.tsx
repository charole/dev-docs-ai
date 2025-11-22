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
    <div className="min-h-screen py-16 px-6">
      <div className="max-w-4xl mx-auto space-y-12">
        {/* Header */}
        <header className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <GitCompare className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">버전 히스토리</h1>
              <p className="text-secondary mt-1">
                GitHub Releases에서 자동 수집된 라이브러리별 변경사항
              </p>
            </div>
          </div>
        </header>

        {/* Stats */}
        {summaries.length > 0 && (
          <div className="grid grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-border bg-card text-center">
              <div className="text-4xl font-bold text-primary">
                {summaries.reduce((acc, s) => acc + s.versions.length, 0)}
              </div>
              <div className="text-sm text-secondary mt-2">총 버전</div>
            </div>
            <div className="p-6 rounded-xl border border-border bg-card text-center">
              <div className="text-4xl font-bold text-foreground">
                {summaries.reduce((acc, s) => acc + s.totalChanges, 0)}
              </div>
              <div className="text-sm text-secondary mt-2">변경사항</div>
            </div>
            <div className="p-6 rounded-xl border border-border bg-card text-center">
              <div className="text-4xl font-bold text-red-500">
                {summaries.reduce((acc, s) => acc + s.breakingChanges, 0)}
              </div>
              <div className="text-sm text-secondary mt-2">Breaking</div>
            </div>
          </div>
        )}

        {/* Library List */}
        {summaries.length === 0 ? (
          <div className="text-center py-16 space-y-6">
            <RefreshCw className="w-16 h-16 text-secondary mx-auto" />
            <div>
              <p className="text-lg text-secondary mb-2">
                버전 데이터가 없습니다.
              </p>
              <p className="text-sm text-secondary">
                GitHub Releases 동기화가 필요합니다.
              </p>
            </div>
            <code className="text-sm bg-card border border-border px-4 py-2 rounded-lg inline-block font-mono">
              POST /version/sync-all
            </code>
          </div>
        ) : (
          <div className="space-y-4">
            {summaries.map((lib) => (
              <Link
                key={lib.libraryName}
                href={`/versions/${lib.libraryName}`}
                className="flex items-center justify-between p-6 rounded-xl border border-border bg-card hover:border-primary/50 transition-all group"
              >
                <div className="flex-1 min-w-0 space-y-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="text-xl font-semibold">
                      {lib.libraryDisplayName}
                    </h2>
                    <span className="text-sm text-secondary bg-background px-3 py-1 rounded-lg font-mono">
                      v{lib.latestVersion}
                    </span>
                  </div>

                  <div className="flex items-center gap-6 text-sm text-secondary">
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4" />
                      {lib.versions.length} 버전
                    </span>
                    <span>{lib.totalChanges} 변경사항</span>
                    {lib.breakingChanges > 0 && (
                      <span className="flex items-center gap-2 text-red-500 font-medium">
                        <AlertTriangle className="w-4 h-4" />
                        {lib.breakingChanges} breaking
                      </span>
                    )}
                  </div>

                  {/* Recent versions preview */}
                  {lib.versions.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      {lib.versions.slice(0, 5).map((v) => (
                        <span
                          key={v.version}
                          className="text-xs px-2.5 py-1 rounded-lg bg-background text-secondary font-mono"
                        >
                          {v.version}
                        </span>
                      ))}
                      {lib.versions.length > 5 && (
                        <span className="text-sm text-secondary">
                          +{lib.versions.length - 5}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <ChevronRight className="w-6 h-6 text-secondary group-hover:text-primary transition-colors shrink-0 ml-6" />
              </Link>
            ))}
          </div>
        )}

        {/* Info Box */}
        <div className="p-6 rounded-xl bg-card border border-border">
          <h3 className="font-semibold text-lg mb-4 flex items-center gap-3">
            <RefreshCw className="w-5 h-5 text-primary" />
            자동 동기화
          </h3>
          <ul className="text-secondary space-y-2">
            <li className="flex items-start gap-2">
              <span className="text-primary">•</span>
              GitHub Releases API에서 버전 정보 자동 수집
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary">•</span>
              Breaking Changes, 신규 기능, 버그 수정 자동 분류
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary">•</span>
              5분마다 캐시 갱신 (ISR)
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export const revalidate = 300;
