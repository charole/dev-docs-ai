import Link from 'next/link';
import { CheckCircle2, ExternalLink } from 'lucide-react';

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
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <header>
          <h1 className="text-2xl font-bold mb-2">지원 라이브러리</h1>
          <p className="text-secondary text-sm">
            AI 검색이 가능한 라이브러리 목록입니다
          </p>
        </header>

        {libraries.length === 0 ? (
          <div className="text-center py-12 text-secondary">
            등록된 라이브러리가 없습니다
          </div>
        ) : (
          <div className="space-y-4">
            {libraries.map((lib) => (
              <article
                key={lib.id}
                className="p-5 rounded-lg border border-border bg-card"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h2 className="text-lg font-semibold">
                        {lib.displayName}
                      </h2>
                      <span className="text-xs text-secondary bg-background px-2 py-0.5 rounded">
                        {lib.latestVersion}
                      </span>
                    </div>
                    <p className="text-sm text-secondary mb-3">
                      {lib.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {lib.supportedFrameworks.map((fw) => (
                        <span
                          key={fw}
                          className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded capitalize"
                        >
                          {fw}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs">
                      <a
                        href={lib.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-secondary hover:text-foreground transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        공식 사이트
                      </a>
                      <a
                        href={lib.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-secondary hover:text-foreground transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        문서
                      </a>
                      <a
                        href={lib.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-secondary hover:text-foreground transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        GitHub
                      </a>
                      <span className="text-secondary">
                        npm: {lib.npmPackage}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    {lib.isActive && (
                      <div className="flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4 text-accent-green" />
                        <span className="text-xs text-accent-green">활성</span>
                      </div>
                    )}
                    <Link
                      href={`/chat?library=${lib.name}`}
                      className="text-xs btn btn-primary px-3 py-1.5"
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
