import Link from 'next/link';
import {
  Search,
  Code2,
  GitCompare,
  Zap,
  ArrowRight,
  Terminal,
  FileCode,
  BookOpen,
  CheckCircle2,
} from 'lucide-react';

const features = [
  {
    icon: Search,
    title: 'AI 문서 검색',
    description: '자연어로 질문하면 관련 문서에서 정확한 답변을 찾아드립니다.',
    example: '"AG Grid 서버 사이드 페이지네이션 구현"',
  },
  {
    icon: Code2,
    title: '코드 분석',
    description: '작성한 코드의 문제점과 개선 방안을 분석합니다.',
    example: '베스트 프랙티스 & 성능 최적화 제안',
  },
  {
    icon: GitCompare,
    title: '버전 마이그레이션',
    description: '버전 업그레이드 시 Breaking Changes와 대응 방법을 안내합니다.',
    example: 'v30 → v34 마이그레이션 가이드',
  },
  {
    icon: FileCode,
    title: '프레임워크 맞춤',
    description: 'React, Vue, Angular에 맞는 코드 예제를 생성합니다.',
    example: '동일 기능, 다른 프레임워크 코드',
  },
];

const libraries = [
  {
    name: 'AG Grid',
    description: '엔터프라이즈 데이터 그리드',
    version: 'v34.x',
    status: 'ready',
  },
  {
    name: 'Highcharts',
    description: '인터랙티브 차트 라이브러리',
    version: 'v11.x',
    status: 'ready',
  },
  {
    name: 'tRPC',
    description: 'End-to-end 타입세이프 API',
    version: 'v11.x',
    status: 'indexing',
  },
  {
    name: 'TanStack Query',
    description: '비동기 상태 관리',
    version: 'v5.x',
    status: 'indexing',
  },
];

const useCases = [
  {
    title: '에러 해결',
    description: '에러 메시지를 붙여넣으면 원인과 해결책을 찾아드립니다.',
    command: '"TypeError: Cannot read property..."',
  },
  {
    title: 'API 사용법',
    description: '특정 API나 옵션의 사용법과 예제를 제공합니다.',
    command: '"getRowId 콜백 사용법"',
  },
  {
    title: '성능 최적화',
    description: '대용량 데이터 처리 시 성능 개선 방법을 제안합니다.',
    command: '"10만 행 렌더링 최적화"',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen">
      {/* Hero - 기능 중심 */}
      <section className="relative py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-sm text-[var(--secondary)] mb-4">
              <Zap className="w-4 h-4 text-[var(--primary)]" />
              <span>오픈소스 · 무료 · 가입 불필요</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold mb-4 leading-tight tracking-tight">
              라이브러리 문서를
              <br />
              <span className="gradient-text">AI로 검색하세요</span>
            </h1>

            <p className="text-lg text-[var(--secondary)] mb-8 max-w-xl">
              AG Grid, Highcharts 등의 공식 문서를 벡터 DB에 인덱싱하여 자연어
              검색과 코드 분석을 제공합니다.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/chat"
                className="btn btn-primary px-5 py-2.5 text-base"
              >
                AI와 대화하기
                <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
              <Link
                href="/libraries"
                className="btn btn-secondary px-5 py-2.5 text-base"
              >
                <BookOpen className="w-4 h-4 mr-1" />
                라이브러리 보기
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Terminal Demo */}
      <section className="py-12 border-t border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4">
          <div className="terminal-box max-w-3xl">
            <div className="terminal-header">
              <div
                className="terminal-dot"
                style={{ background: 'var(--accent-red)' }}
              />
              <div
                className="terminal-dot"
                style={{ background: 'var(--accent-yellow)' }}
              />
              <div
                className="terminal-dot"
                style={{ background: 'var(--accent-green)' }}
              />
              <span className="text-xs text-[var(--secondary)] ml-3">
                DevDocs AI
              </span>
            </div>
            <div className="p-4 space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <span className="text-[var(--accent-green)]">❯</span>
                <span>AG Grid에서 특정 행만 편집 가능하게 하려면?</span>
              </div>
              <div className="flex items-start gap-3 text-[var(--secondary)]">
                <span className="text-[var(--accent-purple)]">◆</span>
                <div>
                  <p className="mb-2">
                    <code className="text-[var(--accent-cyan)]">editable</code>{' '}
                    콜백을 사용하세요:
                  </p>
                  <pre className="bg-[var(--background)] rounded p-3 overflow-x-auto">
                    {`{
  field: 'price',
  editable: (params) => params.data.status === 'draft'
}`}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 border-t border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-2xl font-bold mb-8">주요 기능</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="feature-card p-5 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--card-hover)] transition-all"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-lg bg-[var(--primary)]/10 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[var(--primary)]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold mb-1">{feature.title}</h3>
                      <p className="text-sm text-[var(--secondary)] mb-2">
                        {feature.description}
                      </p>
                      <code className="text-xs bg-[var(--background)] px-2 py-1 rounded text-[var(--accent-cyan)]">
                        {feature.example}
                      </code>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Libraries */}
      <section className="py-16 border-t border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-bold">지원 라이브러리</h2>
            <Link
              href="/libraries"
              className="text-sm text-[var(--primary)] hover:underline"
            >
              전체 보기 →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {libraries.map((lib) => (
              <div
                key={lib.name}
                className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)]"
              >
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold">{lib.name}</h3>
                  <span className="text-xs text-[var(--secondary)]">
                    {lib.version}
                  </span>
                </div>
                <p className="text-sm text-[var(--secondary)] mb-3">
                  {lib.description}
                </p>
                <div className="flex items-center gap-1.5">
                  {lib.status === 'ready' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                      <span className="text-xs text-[var(--accent-green)]">
                        인덱싱 완료
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-[var(--accent-yellow)] border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs text-[var(--accent-yellow)]">
                        인덱싱 중
                      </span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Use Cases */}
      <section className="py-16 border-t border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-2xl font-bold mb-8">이런 질문에 답해드려요</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {useCases.map((useCase) => (
              <div
                key={useCase.title}
                className="p-5 rounded-xl border border-[var(--border)] bg-[var(--card)]"
              >
                <h3 className="font-semibold mb-2">{useCase.title}</h3>
                <p className="text-sm text-[var(--secondary)] mb-3">
                  {useCase.description}
                </p>
                <div className="flex items-center gap-2 text-xs">
                  <Terminal className="w-3.5 h-3.5 text-[var(--accent-purple)]" />
                  <code className="text-[var(--secondary)]">
                    {useCase.command}
                  </code>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 border-t border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <h2 className="text-2xl font-bold mb-3">지금 시작하세요</h2>
          <p className="text-[var(--secondary)] mb-6">
            별도 가입 없이 바로 사용할 수 있습니다
          </p>
          <Link
            href="/chat"
            className="btn btn-primary px-6 py-3 text-base inline-flex"
          >
            AI 채팅 시작하기
            <ArrowRight className="w-4 h-4 ml-2" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-6 border-t border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[var(--secondary)]">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[var(--primary)]" />
            <span>DevDocs AI</span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--foreground)] transition-colors"
            >
              GitHub
            </a>
            <span className="text-[var(--border)]">|</span>
            <span>SSU Portfolio</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
