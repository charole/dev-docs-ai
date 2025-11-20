'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import {
  MessageSquare,
  BookOpen,
  GitCompare,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

interface Library {
  id: string;
  name: string;
  displayName: string;
  description: string;
  latestVersion: string;
  isActive: boolean;
}

interface VectorStats {
  totalVectors: number;
  storeType: string;
}

export default function HomePage() {
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [stats, setStats] = useState<VectorStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [libRes, statsRes] = await Promise.all([
          fetch(
            `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/crawler/libraries`,
          ),
          fetch(
            `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/vector/stats`,
          ),
        ]);

        if (libRes.ok) {
          const libs = await libRes.json();
          setLibraries(libs);
        }
        if (statsRes.ok) {
          const s = await statsRes.json();
          setStats(s);
        }
      } catch (e) {
        console.error('Failed to fetch data:', e);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-2xl mx-auto space-y-12">
        {/* Header */}
        <header className="text-center space-y-4">
          <h1 className="text-3xl font-bold">DevDocs AI</h1>
          <p className="text-secondary">
            라이브러리 문서를 AI로 검색하고 질문하세요
          </p>
        </header>

        {/* Quick Actions */}
        <nav className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            href="/chat"
            className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors"
          >
            <MessageSquare className="w-5 h-5 text-primary" />
            <div>
              <div className="font-medium">AI 채팅</div>
              <div className="text-xs text-secondary">문서 검색 & 질문</div>
            </div>
          </Link>

          <Link
            href="/libraries"
            className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors"
          >
            <BookOpen className="w-5 h-5 text-primary" />
            <div>
              <div className="font-medium">라이브러리</div>
              <div className="text-xs text-secondary">지원 목록 보기</div>
            </div>
          </Link>

          <Link
            href="/versions"
            className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors"
          >
            <GitCompare className="w-5 h-5 text-primary" />
            <div>
              <div className="font-medium">버전 히스토리</div>
              <div className="text-xs text-secondary">변경사항 확인</div>
            </div>
          </Link>
        </nav>

        {/* Status */}
        <section className="p-4 rounded-lg border border-border bg-card">
          <h2 className="font-medium mb-3">시스템 현황</h2>

          {loading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-secondary" />
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-secondary">인덱싱된 벡터</span>
                <span className="font-mono">
                  {stats?.totalVectors.toLocaleString() || 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-secondary">벡터 스토어</span>
                <span className="font-mono uppercase">
                  {stats?.storeType || '-'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-secondary">지원 라이브러리</span>
                <span className="font-mono">{libraries.length}</span>
              </div>
            </div>
          )}
        </section>

        {/* Libraries */}
        <section>
          <h2 className="font-medium mb-3">지원 라이브러리</h2>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-secondary" />
            </div>
          ) : libraries.length === 0 ? (
            <p className="text-sm text-secondary text-center py-8">
              등록된 라이브러리가 없습니다
            </p>
          ) : (
            <div className="space-y-2">
              {libraries.map((lib) => (
                <Link
                  key={lib.id}
                  href={`/libraries/${lib.name}`}
                  className="flex items-center justify-between p-3 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                      {lib.displayName.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-medium">{lib.displayName}</div>
                      <div className="text-xs text-secondary">
                        {lib.latestVersion}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-accent-green" />
                    <span className="text-xs text-accent-green">활성</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="text-center text-xs text-secondary pt-4 border-t border-border">
          <p>SSU Portfolio Project · Open Source</p>
        </footer>
      </div>
    </div>
  );
}
