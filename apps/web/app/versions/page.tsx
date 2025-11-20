import Link from 'next/link';
import { GitCompare, ChevronRight } from 'lucide-react';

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
      { next: { revalidate: 300 } }, // 5분 캐시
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
      <div className="max-w-2xl mx-auto space-y-8">
        <header>
          <div className="flex items-center gap-2 mb-2">
            <GitCompare className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-bold">버전 히스토리</h1>
          </div>
          <p className="text-secondary text-sm">
            라이브러리별 주요 버전 변경사항을 확인하세요
          </p>
        </header>

        {summaries.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-secondary mb-4">
              버전 데이터가 없습니다. 시드 데이터를 추가해주세요.
            </p>
            <code className="text-xs bg-card p-2 rounded">
              POST /version/seed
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
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-medium">{lib.libraryDisplayName}</h2>
                    <span className="text-xs text-secondary bg-background px-2 py-0.5 rounded">
                      {lib.latestVersion}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-secondary">
                    <span>{lib.totalChanges}개 변경사항</span>
                    {lib.breakingChanges > 0 && (
                      <span className="text-accent-red">
                        {lib.breakingChanges}개 Breaking
                      </span>
                    )}
                    <span>{lib.versions.length}개 버전</span>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-secondary group-hover:text-primary transition-colors" />
              </Link>
            ))}
          </div>
        )}

        <div className="p-4 rounded-lg bg-card border border-border">
          <h3 className="font-medium mb-2">📌 안내</h3>
          <ul className="text-sm text-secondary space-y-1">
            <li>• Breaking Changes와 신규 기능을 한눈에 확인하세요</li>
            <li>• 버전 업그레이드 전 확인을 권장합니다</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export const revalidate = 300; // 5분
