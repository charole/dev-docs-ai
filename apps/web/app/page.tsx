import Link from 'next/link';
import {
  Sparkles,
  Code2,
  GitCompare,
  Zap,
  ArrowRight,
  MessageSquare,
  Github,
  Heart,
  Coffee,
} from 'lucide-react';

const features = [
  {
    icon: MessageSquare,
    title: 'AI 문서 검색',
    description: '자연어로 질문하면 관련 문서를 찾아 답변합니다.',
    color: 'var(--primary)',
  },
  {
    icon: Code2,
    title: '코드 리뷰',
    description: '작성한 코드의 개선점을 분석해 드립니다.',
    color: 'var(--accent-green)',
  },
  {
    icon: GitCompare,
    title: '마이그레이션 가이드',
    description: '버전 업그레이드 시 변경사항을 안내합니다.',
    color: 'var(--accent-purple)',
  },
  {
    icon: Zap,
    title: '프레임워크 맞춤',
    description: 'React, Vue, Angular 등에 맞는 코드를 제공합니다.',
    color: 'var(--accent-yellow)',
  },
];

const libraries = [
  { name: 'AG Grid', logo: '📊', description: '데이터 그리드 라이브러리' },
  { name: 'Highcharts', logo: '📈', description: '차트 라이브러리' },
];

export default function HomePage() {
  return (
    <div className="min-h-screen">
      {/* Hero Section - 심플하고 비상업적 */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 grid-pattern opacity-20" />

        <div className="relative max-w-5xl mx-auto px-4 py-16 sm:py-24">
          <div className="text-center max-w-3xl mx-auto">
            {/* 오픈소스 배지 */}
            <div className="inline-flex items-center gap-2 bg-card border border-border rounded-full px-3 py-1.5 mb-6 text-sm">
              <Heart className="w-4 h-4 text-accent-red" />
              <span className="text-secondary">
                오픈소스 프로젝트 · 무료로 사용하세요
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold mb-4 leading-tight">
              개발 문서, AI와 함께
            </h1>

            <p className="text-base sm:text-lg text-secondary mb-8 max-w-xl mx-auto">
              AG Grid, Highcharts 등 라이브러리 문서를 AI가 분석하여 필요한
              정보를 빠르게 찾아드립니다.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/chat"
                className="w-full sm:w-auto btn btn-primary px-6 py-2.5"
              >
                시작하기
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
              <a
                href="https://github.com"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto btn btn-secondary px-6 py-2.5"
              >
                <Github className="w-4 h-4 mr-2" />
                GitHub
              </a>
            </div>
          </div>

          {/* 간단한 데모 미리보기 */}
          <div className="mt-12 max-w-3xl mx-auto">
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              {/* 창 헤더 */}
              <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border bg-background">
                <div className="flex gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-secondary/30" />
                  <div className="w-2.5 h-2.5 rounded-full bg-secondary/30" />
                  <div className="w-2.5 h-2.5 rounded-full bg-secondary/30" />
                </div>
                <span className="text-xs text-secondary ml-2">DevDocs AI</span>
              </div>

              {/* 채팅 데모 */}
              <div className="p-4 space-y-3">
                <div className="flex gap-3">
                  <div className="w-7 h-7 rounded-md bg-primary/20 flex items-center justify-center shrink-0">
                    <span className="text-xs font-medium text-primary">Q</span>
                  </div>
                  <div className="bg-card-hover rounded-lg px-3 py-2 text-sm">
                    AG Grid에서 서버 사이드 페이지네이션 구현 방법
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="w-7 h-7 rounded-md bg-accent-purple/20 flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-accent-purple" />
                  </div>
                  <div className="flex-1 text-sm text-secondary">
                    rowModelType을 &apos;serverSide&apos;로 설정하고 pagination
                    옵션을 활성화하세요...
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 기능 소개 - 심플 그리드 */}
      <section className="py-16 border-t border-border">
        <div className="max-w-5xl mx-auto px-4">
          <h2 className="text-xl sm:text-2xl font-semibold text-center mb-10">
            제공하는 기능
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="p-4 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors"
                >
                  <div
                    className="w-9 h-9 rounded-md flex items-center justify-center mb-3"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${feature.color} 15%, transparent)`,
                    }}
                  >
                    <Icon
                      className="w-4.5 h-4.5"
                      style={{ color: feature.color }}
                    />
                  </div>
                  <h3 className="font-medium mb-1">{feature.title}</h3>
                  <p className="text-sm text-secondary">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 지원 라이브러리 */}
      <section className="py-16 border-t border-border">
        <div className="max-w-5xl mx-auto px-4">
          <h2 className="text-xl sm:text-2xl font-semibold text-center mb-3">
            지원 라이브러리
          </h2>
          <p className="text-sm text-secondary text-center mb-8">
            더 많은 라이브러리가 추가될 예정입니다
          </p>

          <div className="flex flex-col sm:flex-row justify-center gap-4 max-w-lg mx-auto">
            {libraries.map((lib) => (
              <div
                key={lib.name}
                className="flex-1 flex items-center gap-3 p-4 rounded-lg border border-border bg-card"
              >
                <div className="text-2xl">{lib.logo}</div>
                <div>
                  <h3 className="font-medium">{lib.name}</h3>
                  <p className="text-xs text-secondary">{lib.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA - 심플 */}
      <section className="py-16 border-t border-border">
        <div className="max-w-xl mx-auto px-4 text-center">
          <Coffee className="w-8 h-8 mx-auto mb-4 text-secondary" />
          <h2 className="text-xl font-semibold mb-2">사용해 보세요</h2>
          <p className="text-sm text-secondary mb-6">
            별도 가입 없이 바로 사용할 수 있습니다
          </p>
          <Link
            href="/chat"
            className="btn btn-primary px-6 py-2.5 inline-flex items-center"
          >
            <MessageSquare className="w-4 h-4 mr-2" />
            AI와 대화하기
          </Link>
        </div>
      </section>

      {/* Footer - 미니멀 */}
      <footer className="py-6 border-t border-border">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-secondary">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            <span>DevDocs AI</span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              GitHub
            </a>
            <span>·</span>
            <span>SSU Portfolio Project</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
