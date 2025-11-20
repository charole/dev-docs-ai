import Link from 'next/link';
import { GitCompare, ChevronRight } from 'lucide-react';

// 지원 라이브러리 (SSG용 정적 데이터)
const SUPPORTED_LIBRARIES = [
  {
    name: 'ag-grid',
    displayName: 'AG Grid',
    description: '엔터프라이즈급 데이터 그리드',
    currentVersion: '34.x',
  },
  {
    name: 'highcharts',
    displayName: 'Highcharts',
    description: '인터랙티브 차트 라이브러리',
    currentVersion: '11.x',
  },
  {
    name: 'tanstack-query',
    displayName: 'TanStack Query',
    description: '비동기 상태 관리',
    currentVersion: '5.x',
  },
  {
    name: 'trpc',
    displayName: 'tRPC',
    description: 'End-to-end 타입세이프 API',
    currentVersion: '11.x',
  },
];

export default function VersionsPage() {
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

        <div className="space-y-3">
          {SUPPORTED_LIBRARIES.map((lib) => (
            <Link
              key={lib.name}
              href={`/versions/${lib.name}`}
              className="flex items-center justify-between p-4 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors group"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-medium">{lib.displayName}</h2>
                  <span className="text-xs text-secondary bg-background px-2 py-0.5 rounded">
                    {lib.currentVersion}
                  </span>
                </div>
                <p className="text-sm text-secondary mt-1">{lib.description}</p>
              </div>
              <ChevronRight className="w-5 h-5 text-secondary group-hover:text-primary transition-colors" />
            </Link>
          ))}
        </div>

        <div className="p-4 rounded-lg bg-card border border-border">
          <h3 className="font-medium mb-2">📌 안내</h3>
          <ul className="text-sm text-secondary space-y-1">
            <li>• 공식 Changelog에서 주요 변경사항을 수집합니다</li>
            <li>• Breaking Changes와 신규 기능을 한눈에 확인하세요</li>
            <li>• 버전 업그레이드 전 확인을 권장합니다</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
