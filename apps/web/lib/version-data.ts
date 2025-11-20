// 버전 히스토리 정적 데이터 (SSG용)
// 이 데이터는 DB에 저장되지 않고 빌드 타임에 정적으로 생성됩니다

export interface VersionChange {
  version: string;
  date: string;
  type: 'major' | 'minor' | 'patch';
  highlights: {
    category: 'breaking' | 'feature' | 'fix' | 'deprecation';
    title: string;
    description?: string;
  }[];
}

export interface LibraryVersions {
  name: string;
  displayName: string;
  versions: VersionChange[];
}

// AG Grid 버전 히스토리
export const AG_GRID_VERSIONS: VersionChange[] = [
  {
    version: '34.0.0',
    date: '2024-12',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'React 18+ 필수',
        description: 'React 17 이하 버전 지원 중단',
      },
      {
        category: 'feature',
        title: 'Integrated Charts 개선',
        description: '차트 통합 기능 대폭 개선',
      },
      {
        category: 'feature',
        title: 'Pivot Mode 성능 향상',
        description: '대용량 데이터 피벗 처리 속도 개선',
      },
    ],
  },
  {
    version: '33.0.0',
    date: '2024-10',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'gridOptions 일부 속성 제거',
        description: 'suppressRowTransform 등 deprecated 속성 제거',
      },
      {
        category: 'feature',
        title: 'Master Detail 개선',
        description: '중첩 그리드 성능 및 UX 개선',
      },
    ],
  },
  {
    version: '32.0.0',
    date: '2024-07',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'Column API 변경',
        description: 'columnApi가 gridApi로 통합됨',
      },
      {
        category: 'feature',
        title: 'Server-Side Row Model 개선',
        description: '무한 스크롤 성능 향상',
      },
      {
        category: 'deprecation',
        title: 'suppressDragLeaveHidesColumns 제거 예정',
      },
    ],
  },
  {
    version: '31.0.0',
    date: '2024-03',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'License Key 형식 변경',
        description: '새로운 라이센스 키 형식 적용 필요',
      },
      {
        category: 'feature',
        title: 'Sticky Rows',
        description: '특정 행을 상단에 고정하는 기능',
      },
    ],
  },
  {
    version: '30.0.0',
    date: '2023-11',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'ESM Only',
        description: 'CommonJS 빌드 제거, ESM만 지원',
      },
      {
        category: 'feature',
        title: 'Tree Shaking 개선',
        description: '번들 크기 대폭 감소',
      },
      {
        category: 'feature',
        title: 'Theming System 개편',
        description: 'CSS Variables 기반 테마 시스템',
      },
    ],
  },
];

// Highcharts 버전 히스토리
export const HIGHCHARTS_VERSIONS: VersionChange[] = [
  {
    version: '11.4.0',
    date: '2024-11',
    type: 'minor',
    highlights: [
      {
        category: 'feature',
        title: 'Treegraph 시리즈 추가',
        description: '새로운 트리 구조 시각화',
      },
      {
        category: 'fix',
        title: 'Accessibility 개선',
        description: '스크린 리더 지원 향상',
      },
    ],
  },
  {
    version: '11.0.0',
    date: '2023-08',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'IE11 지원 중단',
        description: 'Internet Explorer 완전 지원 중단',
      },
      {
        category: 'feature',
        title: 'ES Modules 지원',
        description: '모던 번들러와의 호환성 개선',
      },
      {
        category: 'feature',
        title: 'Dark Mode 테마',
        description: '내장 다크 모드 테마 추가',
      },
    ],
  },
  {
    version: '10.0.0',
    date: '2022-03',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'TypeScript 타입 정의 변경',
        description: '일부 인터페이스 구조 변경',
      },
      {
        category: 'feature',
        title: 'Breadcrumb 네비게이션',
        description: 'Drilldown 시 경로 표시',
      },
    ],
  },
];

// TanStack Query 버전 히스토리
export const TANSTACK_QUERY_VERSIONS: VersionChange[] = [
  {
    version: '5.0.0',
    date: '2023-10',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'cacheTime → gcTime 변경',
        description: '캐시 관련 옵션명 변경',
      },
      {
        category: 'breaking',
        title: 'useQuery 반환값 변경',
        description: 'isLoading 대신 isPending 사용',
      },
      {
        category: 'feature',
        title: 'Suspense 기본 지원',
        description: 'useSuspenseQuery 추가',
      },
      {
        category: 'feature',
        title: 'Optimistic Updates 개선',
        description: '더 간편한 낙관적 업데이트',
      },
    ],
  },
  {
    version: '4.0.0',
    date: '2022-07',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'react-query → @tanstack/react-query',
        description: '패키지명 변경',
      },
      {
        category: 'feature',
        title: 'Tracked Queries',
        description: '쿼리 상태 추적 개선',
      },
    ],
  },
];

// tRPC 버전 히스토리
export const TRPC_VERSIONS: VersionChange[] = [
  {
    version: '11.0.0',
    date: '2024-03',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'httpBatchLink 기본값 변경',
        description: '배치 링크 동작 방식 변경',
      },
      {
        category: 'feature',
        title: 'Server Actions 지원',
        description: 'Next.js Server Actions와 통합',
      },
      {
        category: 'feature',
        title: 'FormData 지원',
        description: '파일 업로드 등 FormData 처리',
      },
    ],
  },
  {
    version: '10.0.0',
    date: '2022-10',
    type: 'major',
    highlights: [
      {
        category: 'breaking',
        title: 'Procedure 문법 변경',
        description: 'router 정의 방식 변경',
      },
      {
        category: 'feature',
        title: 'Subscriptions 개선',
        description: 'WebSocket 구독 기능 강화',
      },
    ],
  },
];

export function getVersionsForLibrary(
  libraryName: string,
): LibraryVersions | null {
  const libraries: Record<
    string,
    { displayName: string; versions: VersionChange[] }
  > = {
    'ag-grid': { displayName: 'AG Grid', versions: AG_GRID_VERSIONS },
    highcharts: { displayName: 'Highcharts', versions: HIGHCHARTS_VERSIONS },
    'tanstack-query': {
      displayName: 'TanStack Query',
      versions: TANSTACK_QUERY_VERSIONS,
    },
    trpc: { displayName: 'tRPC', versions: TRPC_VERSIONS },
  };

  const lib = libraries[libraryName];
  if (!lib) return null;

  return {
    name: libraryName,
    displayName: lib.displayName,
    versions: lib.versions,
  };
}

export function getAllLibraryNames(): string[] {
  return ['ag-grid', 'highcharts', 'tanstack-query', 'trpc'];
}
