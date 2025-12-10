# tRPC 사용 현황 검토

## 현재 상태

### ✅ 구현된 부분

- **tRPC 인프라**: 완전히 설정되어 있음
  - `packages/trpc`: tRPC 공유 패키지
  - `apps/api/src/trpc`: NestJS tRPC 통합
  - `apps/web/lib/trpc-provider.tsx`: React Query 통합
  - `apps/web/app/layout.tsx`: TRPCProvider 적용

- **Links 라우터**: tRPC로 구현됨
  - `packages/trpc/src/server/routers/links.ts`
  - `apps/web/components/links-list.tsx`에서 사용 중

### ❌ 미구현된 부분

- **대부분의 API가 REST로 구현됨**
  - Assistant API (채팅, 세션 관리)
  - Version API (버전 히스토리, 변경사항)
  - Crawler API
  - Vector API

## 문제점

1. **일관성 부족**: Links만 tRPC, 나머지는 REST
2. **타입 안전성 손실**: REST API는 타입 안전성이 보장되지 않음
3. **중복 코드**: API URL, 에러 처리 등이 여러 곳에 분산

## 권장 사항

### 옵션 1: tRPC로 완전 마이그레이션 (권장)

- 모든 API를 tRPC 라우터로 구현
- 타입 안전성 보장
- 코드 생성 자동화
- 단점: 초기 작업량 많음

### 옵션 2: 하이브리드 유지

- 중요한 API만 tRPC로 마이그레이션
- 나머지는 REST 유지
- 단점: 일관성 부족

### 옵션 3: REST로 통일

- tRPC 제거하고 REST로 통일
- 단점: 타입 안전성 손실

## 현재 코드 구조

```
apps/web/lib/
├── api/              # REST API 함수들 (새로 분리됨)
│   ├── assistant.ts
│   ├── version.ts
│   ├── crawler.ts
│   └── utils.ts
├── types/            # 타입 정의 (새로 분리됨)
│   ├── assistant.ts
│   ├── library.ts
│   ├── version.ts
│   └── index.ts
├── constants/        # 상수 정의 (새로 분리됨)
│   └── api.ts
└── trpc.ts          # tRPC 클라이언트 (Links만 사용)
```

## 다음 단계

1. **즉시**: 현재 구조 유지 (REST + tRPC 하이브리드)
2. **향후**: 점진적으로 tRPC로 마이그레이션 고려
