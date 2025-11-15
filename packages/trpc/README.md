# @repo/trpc

NestJS와 Next.js 간의 타입 안전한 API 통신을 위한 tRPC 패키지입니다.

## 구조

```
packages/trpc/
├── src/
│   ├── server/          # 서버 측 라우터 및 설정
│   │   ├── trpc.ts      # tRPC 초기화
│   │   └── routers/     # 도메인별 라우터
│   ├── client/          # Vanilla 클라이언트
│   ├── react/           # React Query 통합 클라이언트
│   └── types.ts         # 공통 타입 정의
└── dist/                # 빌드 결과물
```

## 사용법

### NestJS (서버)

```typescript
// trpc.router.ts
import { router, createLinksRouter } from '@repo/trpc/server';

const appRouter = router({
  links: createLinksRouter(linksService),
});
```

### Next.js (클라이언트)

```tsx
// 컴포넌트에서 사용
'use client';

import { trpc } from '@repo/trpc/react';

function MyComponent() {
  const { data, isLoading } = trpc.links.list.useQuery();

  // ...
}
```

## 새로운 라우터 추가하기

1. `packages/trpc/src/server/routers/` 에 새 라우터 파일 생성
2. `packages/trpc/src/server/routers/index.ts` 에서 export
3. `apps/api/src/trpc/trpc.router.ts` 에서 라우터 등록
4. `packages/trpc/src/types.ts` 에서 AppRouter 타입 업데이트

## 의존성

- `@trpc/server` - tRPC 서버
- `@trpc/client` - tRPC 클라이언트
- `@trpc/react-query` - React Query 통합
- `@tanstack/react-query` - 서버 상태 관리
- `superjson` - JSON 직렬화 (Date 등 지원)
- `zod` - 스키마 검증
