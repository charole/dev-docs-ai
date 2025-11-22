import Link from 'next/link';
import { CheckCircle2, ExternalLink, BookOpen } from 'lucide-react';

interface Library {
  id: string;
  name: string;
  displayName: string;
  description: string;
  officialUrl: string;
  docsUrl: string;
  githubUrl: string;
  npmPackage: string;
  latestVersion: string;
  supportedFrameworks: string[];
  isActive: boolean;
}

async function getLibraries(): Promise<Library[]> {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/crawler/libraries`,
      { next: { revalidate: 60 } },
    );
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

export default async function LibrariesPage() {
  const libraries = await getLibraries();

  return (
    <div className="min-h-screen py-16 px-6">
      <div className="max-w-4xl mx-auto space-y-12">
        <header className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <BookOpen className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">지원 라이브러리</h1>
              <p className="text-secondary mt-1">
                AI 검색이 가능한 라이브러리 목록입니다
              </p>
            </div>
          </div>
        </header>

        {libraries.length === 0 ? (
          <div className="text-center py-20 text-secondary text-lg">
            등록된 라이브러리가 없습니다
          </div>
        ) : (
          <div className="grid gap-6">
            {libraries.map((lib) => (
              <article
                key={lib.id}
                className="p-6 rounded-xl border border-border bg-card"
              >
                <div className="flex items-start justify-between gap-6">
                  <div className="flex-1 min-w-0 space-y-4">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h2 className="text-xl font-semibold">
                        {lib.displayName}
                      </h2>
                      <span className="text-sm text-secondary bg-background px-3 py-1 rounded-lg font-mono">
                        v{lib.latestVersion}
                      </span>
                    </div>
                    
                    <p className="text-secondary leading-relaxed">
                      {lib.description}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {lib.supportedFrameworks.map((fw) => (
                        <span
                          key={fw}
                          className="text-sm bg-primary/10 text-primary px-3 py-1 rounded-lg capitalize font-medium"
                        >
                          {fw}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-4 text-sm pt-2">
                      <a
                        href={lib.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-secondary hover:text-foreground transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        공식 사이트
                      </a>
                      <a
                        href={lib.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-secondary hover:text-foreground transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        문서
                      </a>
                      <a
                        href={lib.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-secondary hover:text-foreground transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        GitHub
                      </a>
                      <span className="text-secondary font-mono">
                        npm: {lib.npmPackage}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-3 shrink-0">
                    {lib.isActive && (
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-green-500/10">
                        <CheckCircle2 className="w-4 h-4 text-green-500" />
                        <span className="text-sm text-green-500 font-medium">
                          활성
                        </span>
                      </div>
                    )}
                    <Link
                      href={`/chat?library=${lib.name}`}
                      className="px-4 py-2 text-sm font-semibold bg-primary text-white rounded-lg hover:opacity-90 transition-opacity"
                    >
                      AI 채팅
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export const revalidate = 60;
