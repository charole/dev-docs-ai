# DevDocs AI

개발 라이브러리 문서를 AI로 검색하고 질문할 수 있는 스마트 어시스턴트입니다.

- **지원 라이브러리**: AG Grid, Highcharts, tRPC, TanStack Query
- **주요 기능**: AI 채팅, 버전 히스토리, 마이그레이션 가이드

## 🏗️ 아키텍처

```
┌─────────────────────────────────────────────────────────────────┐
│                        DevDocs AI                               │
├─────────────────────────────────────────────────────────────────┤
│  apps/web (Next.js 15)          │  apps/api (NestJS)            │
│  - SSG/SSR 페이지               │  - REST API                   │
│  - AI 채팅 인터페이스           │  - 크롤러                     │
│  - 버전 히스토리                │  - LangChain + OpenAI         │
│                                 │  - 벡터 검색 (RAG)            │
├─────────────────────────────────────────────────────────────────┤
│  PostgreSQL (메타데이터)        │  Chroma/Pinecone (벡터 DB)    │
│  - libraries                    │  - 문서 임베딩                │
│  - documents                    │  - 시맨틱 검색                │
│  - version_changes              │                               │
└─────────────────────────────────────────────────────────────────┘
```

## 🚀 빠른 시작

### 1. 환경 설정

```bash
# 의존성 설치
bun install

# 환경 변수 설정
cp apps/api/.env.example apps/api/.env
```

**필수 환경 변수** (`apps/api/.env`):

```env
# OpenAI (필수)
OPENAI_API_KEY=sk-proj-xxxxx

# GitHub (권장 - rate limit 5000/hour)
GITHUB_TOKEN=ghp_xxxxx

# PostgreSQL
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USER=postgres
DATABASE_PASSWORD=postgres
DATABASE_NAME=mydb

# Vector Store (chroma 또는 pinecone 선택)
VECTOR_STORE=chroma
CHROMA_URL=http://localhost:8000
CHROMA_COLLECTION=doc-assistant

# Pinecone (VECTOR_STORE=pinecone일 때 사용)
PINECONE_API_KEY=pcsk_xxxxx
PINECONE_INDEX=doc-assistant
PINECONE_ENVIRONMENT=us-east-1
```

### 2. Docker 실행

```bash
docker-compose up -d
```

PostgreSQL (5432)과 Chroma (8000)가 실행됩니다.

### 3. 서버 실행

```bash
# 개발 모드
bun run dev

# API: http://localhost:3000
# Web: http://localhost:3001
```

## 📋 데이터 초기화 플로우

아래 순서대로 실행하세요:

### Step 1: 라이브러리 시드 데이터 생성

```bash
curl -X POST http://localhost:3000/crawler/seed-libraries
```

`libraries` 테이블에 AG Grid, Highcharts, tRPC, TanStack Query 정보가 생성됩니다.

**응답 예시:**

```json
[
  { "name": "ag-grid", "displayName": "AG Grid", ... },
  { "name": "highcharts", "displayName": "Highcharts", ... },
  ...
]
```

### Step 2: 버전 히스토리 동기화

GitHub Releases 또는 공식 changelog에서 버전 변경사항을 가져옵니다.

```bash
# 모든 라이브러리 동기화 (번역 포함)
curl -X POST "http://localhost:3000/version/sync-all?translate=true"

# 특정 라이브러리만 동기화
curl -X POST "http://localhost:3000/version/sync/tanstack-query?translate=true"

# 기존 데이터 덮어쓰기 (force)
curl -X POST "http://localhost:3000/version/sync/trpc?force=true&translate=true"
```

**옵션:**
| 파라미터 | 설명 |
|---------|------|
| `force=true` | 기존 데이터 삭제 후 다시 저장 |
| `translate=true` | LLM으로 한국어 번역 |

### Step 3: 문서 크롤링

라이브러리 공식 문서를 크롤링합니다.

```bash
# 특정 라이브러리 크롤링
curl -X POST http://localhost:3000/crawler/crawl/ag-grid

# 크롤링 상태 확인
curl http://localhost:3000/crawler/jobs
```

⚠️ 크롤링은 시간이 오래 걸릴 수 있습니다 (라이브러리당 수분~수십분).

### Step 4: 벡터화

크롤링된 문서를 벡터 DB에 저장합니다.

```bash
# 벡터화 실행
curl -X POST http://localhost:3000/vector/vectorize

# 벡터 DB 상태 확인
curl http://localhost:3000/vector/stats
```

**벡터 스토어 선택:**

- **Chroma (기본값)**: 로컬 실행, 무료, Docker로 실행
- **Pinecone**: 클라우드 서비스, 더 안정적인 필터링

**Pinecone으로 전환:**

1. `.env` 파일 수정:

   ```env
   VECTOR_STORE=pinecone
   PINECONE_API_KEY=pcsk_xxxxx
   PINECONE_INDEX=doc-assistant
   PINECONE_ENVIRONMENT=us-east-1
   ```

2. Pinecone 인덱스 생성 (Pinecone 대시보드에서):
   - Dimension: `3072` (text-embedding-3-large)
   - Metric: `cosine`

3. 서버 재시작 후 벡터화 재실행:
   ```bash
   curl -X POST http://localhost:3000/vector/vectorize
   ```

⚠️ **주의**: 벡터 스토어를 변경하면 기존 벡터 데이터는 사용할 수 없습니다. 새로 벡터화해야 합니다.

### Step 5: AI 어시스턴트 사용

```bash
# 채팅 세션 생성
curl -X POST http://localhost:3000/assistant/sessions

# 질문하기 (스트리밍)
curl -X POST http://localhost:3000/assistant/chat \
  -H "Content-Type: application/json" \
  -d '{"sessionId": "...", "message": "AG Grid에서 서버사이드 페이지네이션 구현 방법"}'
```

웹 UI: http://localhost:3001/chat

## 📚 API 엔드포인트

### Crawler

| Method | Endpoint                  | 설명                        |
| ------ | ------------------------- | --------------------------- |
| POST   | `/crawler/seed-libraries` | 라이브러리 시드 데이터 생성 |
| GET    | `/crawler/libraries`      | 라이브러리 목록             |
| POST   | `/crawler/crawl/:library` | 문서 크롤링 시작            |
| GET    | `/crawler/jobs`           | 크롤링 작업 목록            |

### Version

| Method | Endpoint                               | 설명                       |
| ------ | -------------------------------------- | -------------------------- |
| POST   | `/version/sync/:library`               | GitHub에서 버전 동기화     |
| POST   | `/version/sync-all`                    | 모든 라이브러리 동기화     |
| POST   | `/version/sync-auto/:library`          | 설정에 따라 자동 소스 선택 |
| GET    | `/version/summary`                     | 버전 요약                  |
| GET    | `/version/:library/versions`           | 버전 목록                  |
| GET    | `/version/:library/changes`            | 변경사항 목록              |
| GET    | `/version/:library/version/:version`   | 버전 상세                  |
| POST   | `/version/:library/translate/:version` | 버전 번역                  |

### Vector

| Method | Endpoint            | 설명         |
| ------ | ------------------- | ------------ |
| POST   | `/vector/vectorize` | 문서 벡터화  |
| GET    | `/vector/stats`     | 벡터 DB 통계 |
| POST   | `/vector/search`    | 시맨틱 검색  |

### Assistant

| Method | Endpoint                  | 설명                           |
| ------ | ------------------------- | ------------------------------ |
| POST   | `/assistant/sessions`     | 채팅 세션 생성                 |
| POST   | `/assistant/chat`         | AI 채팅 (스트리밍)             |
| POST   | `/assistant/chat/stream`  | AI 채팅 (SSE)                  |
| GET    | `/assistant/sessions/:id` | 세션 히스토리                  |
| POST   | `/assistant/debug/search` | 벡터DB 검색 결과 확인 (디버그) |

### GitHub Issues

| Method | Endpoint                | 설명                        |
| ------ | ----------------------- | --------------------------- |
| POST   | `/issues/sync-all`      | 모든 라이브러리 이슈 동기화 |
| POST   | `/issues/sync/:library` | 특정 라이브러리 이슈 동기화 |
| GET    | `/issues/search?q=...`  | 유사 이슈 검색              |
| GET    | `/issues/stats`         | 이슈 통계                   |

## 🗄️ 데이터베이스 스키마

### libraries

라이브러리 기본 정보 및 크롤링 설정

| 필드            | 설명                           |
| --------------- | ------------------------------ |
| name            | 고유 식별자 (ag-grid, trpc 등) |
| displayName     | 표시 이름                      |
| changelogSource | `github` \| `website`          |
| changelogUrl    | changelog URL                  |
| crawlConfig     | 크롤링 설정 (JSON)             |

### documents

크롤링된 문서

| 필드         | 설명          |
| ------------ | ------------- |
| libraryId    | 라이브러리 FK |
| url          | 문서 URL      |
| content      | 문서 내용     |
| isVectorized | 벡터화 여부   |

### version_changes

버전 변경사항

| 필드          | 설명                      |
| ------------- | ------------------------- |
| libraryId     | 라이브러리 FK             |
| libraryName   | 라이브러리 이름           |
| version       | 버전 번호                 |
| changeType    | breaking, added, fixed 등 |
| title         | 변경사항 제목 (영어)      |
| titleKo       | 제목 (한국어 번역)        |
| description   | 설명 (영어)               |
| descriptionKo | 설명 (한국어 번역)        |

## 🔧 개발

```bash
# 린트
bun run lint

# 빌드
bun run build

# 테스트
bun run test
```

## 📁 프로젝트 구조

```
ssu-portfolio/
├── apps/
│   ├── api/                 # NestJS API 서버
│   │   ├── src/
│   │   │   ├── assistant/   # AI 어시스턴트
│   │   │   ├── crawler/     # 문서 크롤러
│   │   │   ├── changelog/   # 웹사이트 changelog 크롤러
│   │   │   ├── database/    # TypeORM 엔티티
│   │   │   ├── github/      # GitHub API
│   │   │   ├── vector/      # 벡터 DB (Chroma/Pinecone)
│   │   │   └── version/     # 버전 관리
│   │   └── .env
│   └── web/                 # Next.js 웹 앱
│       └── app/
│           ├── chat/        # AI 채팅 페이지
│           ├── libraries/   # 라이브러리 목록
│           └── versions/    # 버전 히스토리 (SSG)
├── packages/
│   ├── ui/                  # 공유 UI 컴포넌트
│   └── trpc/                # tRPC 설정
├── docker-compose.yml
└── turbo.json
```

## 🐛 GitHub Issues 트래킹

GitHub Issues를 벡터 DB에 저장하여 AI가 유사한 이슈를 찾아줍니다.

### 자동 동기화

**15일마다** 자동으로 GitHub Issues를 수집합니다 (매월 1일, 16일 새벽 3시).

- **모든 이슈** 수집 (open + closed)
- Chroma 벡터 DB에 임베딩하여 저장
- PostgreSQL에는 저장하지 않음 (벡터 DB만 사용)

### 수동 동기화

```bash
# 모든 라이브러리의 Issues 동기화 (모든 이슈 가져오기)
curl -X POST "http://localhost:3000/issues/sync-all"

# 특정 라이브러리만 동기화
curl -X POST "http://localhost:3000/issues/sync/ag-grid"

# 인기 이슈만 필터링 (반응 5개 이상)
curl -X POST "http://localhost:3000/issues/sync-all?minReactions=5"

# 페이지 수 제한 (빠른 테스트용)
curl -X POST "http://localhost:3000/issues/sync/ag-grid?maxPages=10"
```

### 유사 이슈 검색

```bash
# 에러 메시지로 유사 이슈 검색
curl "http://localhost:3000/issues/search?q=serverSideRowModel%20error&library=ag-grid"

# 결과 예시
{
  "query": "serverSideRowModel error",
  "results": [
    {
      "issueNumber": 12345,
      "title": "Cannot read property 'x' of undefined when using serverSideRowModel",
      "url": "https://github.com/ag-grid/ag-grid/issues/12345",
      "library": "AG Grid",
      "state": "closed",
      "labels": ["bug", "server-side"],
      "reactions": 15,
      "similarity": 0.87
    }
  ]
}
```

### 옵션

| 파라미터       | 설명                            | 기본값        |
| -------------- | ------------------------------- | ------------- |
| `minReactions` | 최소 반응 수 (인기 이슈 필터링) | 0 (모든 이슈) |
| `maxPages`     | 최대 페이지 수 (페이지당 100건) | 0 (무제한)    |
| `library`      | 특정 라이브러리 필터            | 전체          |
| `state`        | `open`, `closed`, `all`         | all           |
| `topK`         | 검색 결과 개수                  | 5             |

## 💡 Changelog 소스 설정

라이브러리마다 changelog 소스가 다릅니다:

| 라이브러리     | Source    | 이유                            |
| -------------- | --------- | ------------------------------- |
| AG Grid        | `website` | GitHub Release에 상세 내용 없음 |
| Highcharts     | `github`  | GitHub Release에 상세 내용 있음 |
| tRPC           | `github`  | GitHub Release에 상세 내용 있음 |
| TanStack Query | `github`  | GitHub Release에 상세 내용 있음 |

AG Grid처럼 공식 changelog 페이지가 있는 경우:

```bash
# 자동으로 website에서 가져옴
curl -X POST "http://localhost:3000/version/sync-auto/ag-grid"
```

## 🔍 벡터DB 참조 확인 방법

AI 채팅이 Chroma 벡터DB를 제대로 참조하는지 확인하는 방법:

### 1. 웹 UI에서 확인

채팅 인터페이스에서 AI 응답 하단에 **"벡터DB에서 참조한 문서"** 섹션이 표시됩니다:

- ✅ 문서가 있으면: 참조한 문서 목록과 유사도 점수 표시
- ⚠️ 문서가 없으면: "벡터DB에서 관련 문서를 찾지 못했습니다" 경고 표시

### 2. API 로그 확인

API 서버 로그에서 다음 메시지를 확인:

```bash
# 벡터 검색 시작
[DEBUG] Searching vector DB for: "질문 내용" (library: ag-grid, framework: react)

# 검색 결과
[DEBUG] Found 5 relevant documents from vector DB
[DEBUG] Top result: AG Grid Server-Side Row Model (score: 0.87)

# 결과 없을 때
[WARN] No documents found in vector DB for query: "질문 내용"
```

### 3. 디버그 엔드포인트 사용

실제 채팅에서 사용되는 벡터 검색 결과를 직접 확인:

```bash
curl -X POST "http://localhost:3000/assistant/debug/search" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "AG Grid 서버사이드 페이지네이션",
    "libraryName": "ag-grid",
    "framework": "react",
    "topK": 5
  }'
```

**응답 예시:**

```json
{
  "query": "AG Grid 서버사이드 페이지네이션",
  "filters": {
    "libraryName": "ag-grid",
    "framework": "react",
    "topK": 5
  },
  "results": [
    {
      "documentId": "...",
      "title": "Server-Side Row Model",
      "url": "https://www.ag-grid.com/...",
      "score": 0.87,
      "relevancePercentage": 87,
      "contentPreview": "...",
      "libraryName": "ag-grid",
      "documentType": "guide"
    }
  ],
  "totalResults": 5,
  "hasResults": true,
  "vectorStoreType": "chroma"
}
```

### 4. SSE 응답 확인

스트리밍 채팅에서 `sources` 이벤트 확인:

```bash
curl -X POST "http://localhost:3000/assistant/chat/stream" \
  -H "Content-Type: application/json" \
  -d '{"message": "질문", "libraryFilter": "ag-grid"}'
```

응답에서 `data: {"type":"sources","sources":[...]}` 이벤트를 확인하세요.

## 📝 라이선스

MIT
