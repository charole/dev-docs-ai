'use client';

import { useState } from 'react';
import { Header } from '../../components/layout/header';
import {
  Code2,
  GitCompare,
  Loader2,
  Sparkles,
  Copy,
  Check,
  ChevronDown,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { analyzeCode, getMigrationGuide } from '../../lib/api';

type TabType = 'code-review' | 'migration';

const frameworks = ['react', 'vue', 'angular', 'vanilla'];
const libraries = [
  {
    name: 'ag-grid',
    displayName: 'AG Grid',
    versions: ['34.3.0', '34.0.0', '33.0.0', '32.0.0', '31.0.0', '30.0.0'],
  },
  {
    name: 'highcharts',
    displayName: 'Highcharts',
    versions: ['11.4.0', '11.0.0', '10.0.0', '9.0.0'],
  },
];

export default function ToolsPage() {
  const [activeTab, setActiveTab] = useState<TabType>('code-review');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Code Review state
  const [code, setCode] = useState('');
  const [selectedLibrary, setSelectedLibrary] = useState<string>(
    libraries[0]?.name ?? 'ag-grid',
  );
  const [selectedFramework, setSelectedFramework] = useState<string>(
    frameworks[0] ?? 'react',
  );

  // Migration state
  const [fromVersion, setFromVersion] = useState('');
  const [toVersion, setToVersion] = useState('');

  const handleCodeReview = async () => {
    if (!code.trim()) return;

    setIsLoading(true);
    setResult(null);

    try {
      const response = await analyzeCode(
        code,
        selectedLibrary,
        selectedFramework,
      );
      setResult(response.analysis);
    } catch {
      setResult('오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMigration = async () => {
    if (!fromVersion || !toVersion) return;

    setIsLoading(true);
    setResult(null);

    try {
      const response = await getMigrationGuide(
        selectedLibrary,
        fromVersion,
        toVersion,
        selectedFramework,
      );
      setResult(response.guide);
    } catch {
      setResult('오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (result) {
      navigator.clipboard.writeText(result);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const currentLibrary =
    libraries.find((l) => l.name === selectedLibrary) ?? libraries[0];

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <Header />

      <main className="max-w-5xl mx-auto px-4 py-12">
        <div className="mb-10">
          <h1 className="text-3xl font-bold mb-3">
            AI <span className="gradient-text">개발 도구</span>
          </h1>
          <p className="text-[var(--secondary)]">
            코드 리뷰, 마이그레이션 가이드 등 개발에 필요한 AI 도구를
            활용하세요.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-8">
          <button
            onClick={() => {
              setActiveTab('code-review');
              setResult(null);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all ${
              activeTab === 'code-review'
                ? 'bg-[var(--primary)] text-white'
                : 'bg-[var(--card)] text-[var(--secondary)] hover:text-[var(--foreground)]'
            }`}
          >
            <Code2 className="w-4 h-4" />
            코드 리뷰
          </button>
          <button
            onClick={() => {
              setActiveTab('migration');
              setResult(null);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all ${
              activeTab === 'migration'
                ? 'bg-[var(--primary)] text-white'
                : 'bg-[var(--card)] text-[var(--secondary)] hover:text-[var(--foreground)]'
            }`}
          >
            <GitCompare className="w-4 h-4" />
            마이그레이션 가이드
          </button>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Input Section */}
          <div className="space-y-4">
            {/* Common Selectors */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  라이브러리
                </label>
                <div className="relative">
                  <select
                    value={selectedLibrary}
                    onChange={(e) => setSelectedLibrary(e.target.value)}
                    className="w-full appearance-none bg-[var(--card)] border border-[var(--border)] rounded-lg px-3 py-2.5 cursor-pointer hover:border-[var(--primary)] transition-colors"
                  >
                    {libraries.map((lib) => (
                      <option key={lib.name} value={lib.name}>
                        {lib.displayName}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-[var(--secondary)]" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  프레임워크
                </label>
                <div className="relative">
                  <select
                    value={selectedFramework}
                    onChange={(e) => setSelectedFramework(e.target.value)}
                    className="w-full appearance-none bg-[var(--card)] border border-[var(--border)] rounded-lg px-3 py-2.5 cursor-pointer hover:border-[var(--primary)] transition-colors"
                  >
                    {frameworks.map((fw) => (
                      <option key={fw} value={fw}>
                        {fw.charAt(0).toUpperCase() + fw.slice(1)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-[var(--secondary)]" />
                </div>
              </div>
            </div>

            {activeTab === 'code-review' ? (
              <>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    리뷰할 코드
                  </label>
                  <textarea
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="분석할 코드를 붙여넣으세요..."
                    className="w-full h-80 bg-[var(--card)] border border-[var(--border)] rounded-lg p-4 font-mono text-sm resize-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-glow)] transition-all"
                  />
                </div>

                <button
                  onClick={handleCodeReview}
                  disabled={!code.trim() || isLoading}
                  className="w-full btn btn-primary py-3 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin mr-2" />
                      분석 중...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5 mr-2" />
                      코드 분석하기
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      현재 버전
                    </label>
                    <div className="relative">
                      <select
                        value={fromVersion}
                        onChange={(e) => setFromVersion(e.target.value)}
                        className="w-full appearance-none bg-[var(--card)] border border-[var(--border)] rounded-lg px-3 py-2.5 cursor-pointer hover:border-[var(--primary)] transition-colors"
                      >
                        <option value="">선택하세요</option>
                        {currentLibrary.versions.map((v) => (
                          <option key={v} value={v}>
                            v{v}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-[var(--secondary)]" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">
                      대상 버전
                    </label>
                    <div className="relative">
                      <select
                        value={toVersion}
                        onChange={(e) => setToVersion(e.target.value)}
                        className="w-full appearance-none bg-[var(--card)] border border-[var(--border)] rounded-lg px-3 py-2.5 cursor-pointer hover:border-[var(--primary)] transition-colors"
                      >
                        <option value="">선택하세요</option>
                        {currentLibrary.versions.map((v) => (
                          <option key={v} value={v}>
                            v{v}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-[var(--secondary)]" />
                    </div>
                  </div>
                </div>

                <div className="card p-4 bg-[var(--background)]">
                  <h3 className="font-medium mb-2">마이그레이션 정보</h3>
                  <p className="text-sm text-[var(--secondary)]">
                    {fromVersion && toVersion
                      ? `${currentLibrary.displayName} v${fromVersion} → v${toVersion} 업그레이드 가이드를 생성합니다.`
                      : '현재 버전과 대상 버전을 선택해주세요.'}
                  </p>
                </div>

                <button
                  onClick={handleMigration}
                  disabled={!fromVersion || !toVersion || isLoading}
                  className="w-full btn btn-primary py-3 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin mr-2" />
                      가이드 생성 중...
                    </>
                  ) : (
                    <>
                      <GitCompare className="w-5 h-5 mr-2" />
                      가이드 생성하기
                    </>
                  )}
                </button>
              </>
            )}
          </div>

          {/* Result Section */}
          <div className="card bg-[var(--background)] border-[var(--border)]">
            <div className="flex items-center justify-between p-4 border-b border-[var(--border)]">
              <h3 className="font-semibold">결과</h3>
              {result && (
                <button
                  onClick={copyToClipboard}
                  className="btn btn-ghost text-sm py-1.5"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 mr-1 text-[var(--accent-green)]" />
                      복사됨
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 mr-1" />
                      복사
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="p-4 h-[500px] overflow-y-auto">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center h-full">
                  <div className="spinner w-10 h-10 mb-4" />
                  <p className="text-[var(--secondary)]">
                    AI가 분석 중입니다...
                  </p>
                </div>
              ) : result ? (
                <div className="markdown-content animate-fade-in">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    rehypePlugins={[rehypeHighlight]}
                  >
                    {result}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <div className="w-16 h-16 rounded-2xl bg-[var(--card)] flex items-center justify-center mb-4">
                    {activeTab === 'code-review' ? (
                      <Code2 className="w-8 h-8 text-[var(--secondary)]" />
                    ) : (
                      <GitCompare className="w-8 h-8 text-[var(--secondary)]" />
                    )}
                  </div>
                  <p className="text-[var(--secondary)]">
                    {activeTab === 'code-review'
                      ? '코드를 입력하고 분석 버튼을 클릭하세요'
                      : '버전을 선택하고 가이드 생성 버튼을 클릭하세요'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
