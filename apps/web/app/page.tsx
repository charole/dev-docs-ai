import Link from 'next/link';
import {
  Sparkles,
  Code2,
  GitCompare,
  Zap,
  ArrowRight,
  MessageSquare,
  CheckCircle2,
} from 'lucide-react';

const features = [
  {
    icon: MessageSquare,
    title: 'AI 기반 문서 검색',
    description: '자연어로 질문하면 관련 문서를 찾아 맞춤형 답변을 제공합니다.',
    color: 'var(--primary)',
  },
  {
    icon: Code2,
    title: '스마트 코드 리뷰',
    description:
      '코드를 붙여넣으면 베스트 프랙티스에 맞게 개선점을 제안합니다.',
    color: 'var(--accent-green)',
  },
  {
    icon: GitCompare,
    title: '마이그레이션 가이드',
    description:
      '버전 업그레이드 시 필요한 변경사항과 가이드를 자동으로 생성합니다.',
    color: 'var(--accent-purple)',
  },
  {
    icon: Zap,
    title: '프레임워크 맞춤',
    description:
      'React, Vue, Angular 등 사용 중인 프레임워크에 맞는 코드를 제공합니다.',
    color: 'var(--accent-yellow)',
  },
];

const libraries = [
  { name: 'AG Grid', logo: '📊', description: '고성능 데이터 그리드' },
  { name: 'Highcharts', logo: '📈', description: '강력한 차트 라이브러리' },
];

export default function HomePage() {
  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        {/* Background Effects */}
        <div className="absolute inset-0 grid-pattern opacity-30" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[var(--primary)] rounded-full blur-[200px] opacity-10" />

        <div className="relative max-w-7xl mx-auto px-4 py-24 sm:py-32">
          <div className="text-center max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-2 bg-[var(--card)] border border-[var(--border)] rounded-full px-4 py-1.5 mb-6 animate-fade-in">
              <Sparkles className="w-4 h-4 text-[var(--primary)]" />
              <span className="text-sm text-[var(--secondary)]">
                AI 기반 개발 라이브러리 어시스턴트
              </span>
            </div>

            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold mb-6 leading-tight animate-fade-in"
              style={{ animationDelay: '0.1s' }}
            >
              개발 문서를
              <br />
              <span className="gradient-text">더 똑똑하게</span> 활용하세요
            </h1>

            <p
              className="text-lg sm:text-xl text-[var(--secondary)] mb-8 max-w-2xl mx-auto animate-fade-in"
              style={{ animationDelay: '0.2s' }}
            >
              AG Grid, Highcharts 등 인기 라이브러리의 공식 문서를 AI가 분석하여
              <br className="hidden sm:block" />
              맞춤형 답변, 코드 리뷰, 마이그레이션 가이드를 제공합니다.
            </p>

            <div
              className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in"
              style={{ animationDelay: '0.3s' }}
            >
              <Link
                href="/chat"
                className="btn btn-primary px-8 py-3 text-base font-semibold"
              >
                시작하기
                <ArrowRight className="w-5 h-5 ml-2" />
              </Link>
              <Link
                href="/libraries"
                className="btn btn-secondary px-8 py-3 text-base font-semibold"
              >
                라이브러리 둘러보기
              </Link>
            </div>
          </div>

          {/* Demo Preview */}
          <div
            className="mt-16 max-w-5xl mx-auto animate-fade-in"
            style={{ animationDelay: '0.4s' }}
          >
            <div className="relative rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden shadow-2xl shadow-[var(--primary-glow)]">
              {/* Window Header */}
              <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--border)]">
                <div className="flex gap-2">
                  <div className="w-3 h-3 rounded-full bg-[var(--accent-red)]" />
                  <div className="w-3 h-3 rounded-full bg-[var(--accent-yellow)]" />
                  <div className="w-3 h-3 rounded-full bg-[var(--accent-green)]" />
                </div>
                <span className="text-sm text-[var(--secondary)] ml-2">
                  DevDocs AI
                </span>
              </div>

              {/* Chat Demo */}
              <div className="p-6 space-y-4">
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[var(--primary)] flex items-center justify-center flex-shrink-0">
                    <span className="text-xs font-bold text-white">U</span>
                  </div>
                  <div className="bg-[var(--primary)] text-white rounded-2xl rounded-tl-md px-4 py-2 max-w-md">
                    AG Grid에서 서버 사이드 페이지네이션을 구현하는 방법을
                    알려주세요.
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[var(--accent-purple)] flex items-center justify-center flex-shrink-0">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                  <div className="flex-1 space-y-3">
                    <p className="text-[var(--foreground)]">
                      AG Grid에서 서버 사이드 페이지네이션을 구현하려면 다음
                      단계를 따르세요:
                    </p>
                    <div className="bg-[var(--background)] rounded-lg p-4 font-mono text-sm overflow-x-auto">
                      <pre className="text-[var(--accent-green)]">{`const gridOptions = {
  rowModelType: 'serverSide',
  pagination: true,
  paginationPageSize: 100,
  cacheBlockSize: 100,
}`}</pre>
                    </div>
                    <div className="flex gap-2">
                      <span className="badge badge-primary">
                        공식 문서 기반
                      </span>
                      <span className="badge">React 코드</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-24 bg-[var(--card)]">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              단순 검색을 넘어선{' '}
              <span className="gradient-text">AI 어시스턴트</span>
            </h2>
            <p className="text-[var(--secondary)] max-w-2xl mx-auto">
              공식 문서만으로는 해결하기 어려웠던 문제들을 AI가 도와드립니다.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="card p-6 hover:translate-y-[-4px] transition-transform"
                  style={{ animationDelay: `${index * 0.1}s` }}
                >
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center mb-4"
                    style={{ backgroundColor: `${feature.color}20` }}
                  >
                    <Icon
                      className="w-6 h-6"
                      style={{ color: feature.color }}
                    />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-[var(--secondary)]">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Supported Libraries */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              지원하는 라이브러리
            </h2>
            <p className="text-[var(--secondary)]">
              지속적으로 더 많은 라이브러리가 추가될 예정입니다.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-6 max-w-2xl mx-auto">
            {libraries.map((lib) => (
              <div key={lib.name} className="card p-6 flex items-center gap-4">
                <div className="text-4xl">{lib.logo}</div>
                <div>
                  <h3 className="font-semibold text-lg">{lib.name}</h3>
                  <p className="text-sm text-[var(--secondary)]">
                    {lib.description}
                  </p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-[var(--accent-green)] ml-auto" />
              </div>
            ))}
          </div>

          <p className="text-center text-[var(--secondary)] mt-8">
            더 많은 라이브러리를 원하시나요?{' '}
            <a
              href="https://github.com"
              className="text-[var(--primary)] hover:underline"
            >
              요청하기
            </a>
          </p>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 bg-[var(--card)]">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">
            지금 바로 시작하세요
          </h2>
          <p className="text-[var(--secondary)] mb-8 max-w-xl mx-auto">
            복잡한 설정 없이 바로 AI 어시스턴트와 대화를 시작할 수 있습니다.
          </p>
          <Link
            href="/chat"
            className="btn btn-primary px-8 py-3 text-base font-semibold inline-flex items-center"
          >
            <MessageSquare className="w-5 h-5 mr-2" />
            AI와 대화 시작하기
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 border-t border-[var(--border)]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-[var(--primary)]" />
            <span className="font-semibold">DevDocs AI</span>
          </div>
          <p className="text-sm text-[var(--secondary)]">
            © 2024 SSU Portfolio. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
