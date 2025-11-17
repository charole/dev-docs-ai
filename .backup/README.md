# 크롤링 관련 정보

# 1. PostgreSQL 시작

docker compose up -d

# 2. 개발 서버 실행

bun run dev

# 3. 라이브러리 시드 (최초 1회)

curl -X POST http://localhost:3000/crawler/libraries/seed

# 4. AG Grid 크롤링 시작

# 먼저 라이브러리 ID 확인

curl http://localhost:3000/crawler/libraries

# 크롤링 실행 (시간 소요 - 백그라운드 실행)

curl -X POST http://localhost:3000/crawler/crawl/{libraryId}

# 진행 상황 확인

curl http://localhost:3000/crawler/jobs

# 5. 벡터화 실행

curl -X POST http://localhost:3000/vector/vectorize-all

# 문서 통계 조회

curl http://localhost:3000/crawler/stats
curl "http://localhost:3000/crawler/stats?libraryId={libraryId}"
