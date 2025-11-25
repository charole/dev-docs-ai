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

interface IssueStats {
  totalIssues: number;
  libraries: { name: string; issueCount: number }[];
}

interface CombinedStats {
  documentVectors: number;
  issueVectors: number;
  totalVectors: number;
  storeType: string;
}

export default function HomePage() {
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [stats, setStats] = useState<CombinedStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
        const [libRes, vectorStatsRes, issueStatsRes] = await Promise.all([
          fetch(`${apiUrl}/crawler/libraries`),
          fetch(`${apiUrl}/vector/stats`),
          fetch(`${apiUrl}/issues/stats`),
        ]);

        if (libRes.ok) {
          const libs = await libRes.json();
          setLibraries(libs);
        }

        // 문서 벡터 + 이슈 벡터 합산
        let documentVectors = 0;
        let issueVectors = 0;
        let storeType = 'chroma';

        if (vectorStatsRes.ok) {
          const vectorStats: VectorStats = await vectorStatsRes.json();
          documentVectors = vectorStats.totalVectors || 0;
          storeType = vectorStats.storeType;
        }

        if (issueStatsRes.ok) {
          const issueStats: IssueStats = await issueStatsRes.json();
          issueVectors = issueStats.totalIssues || 0;
        }

        setStats({
          documentVectors,
          issueVectors,
          totalVectors: documentVectors + issueVectors,
          storeType,
        });
      } catch (e) {
        console.error('Failed to fetch data:', e);
        // 에러 발생 시에도 기본값 설정하여 UI가 깨지지 않도록
        setLibraries([]);
        setStats({
          documentVectors: 0,
          issueVectors: 0,
          totalVectors: 0,
          storeType: 'unknown',
        });
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  return (
    <div className="min-h-screen py-16 px-6">
      <div className="max-w-3xl mx-auto space-y-16">
        {/* Header */}
        <header className="text-center space-y-6">
          <h1 className="text-4xl font-bold tracking-tight">DevDocs AI</h1>
          <p className="text-lg text-secondary">
            라이브러리 문서를 AI로 검색하고 질문하세요
          </p>
        </header>

        {/* Quick Actions */}
        <nav className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            href="/chat"
            className="flex items-center gap-4 p-6 rounded-xl border border-border bg-card hover:border-primary/50 hover:bg-card/80 transition-all"
          >
            <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <MessageSquare className="w-6 h-6 text-primary" />
            </div>
            <div>
              <div className="font-semibold text-lg">AI 채팅</div>
              <div className="text-sm text-secondary">문서 검색 & 질문</div>
            </div>
          </Link>

          <Link
            href="/libraries"
            className="flex items-center gap-4 p-6 rounded-xl border border-border bg-card hover:border-primary/50 hover:bg-card/80 transition-all"
          >
            <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <BookOpen className="w-6 h-6 text-primary" />
            </div>
            <div>
              <div className="font-semibold text-lg">라이브러리</div>
              <div className="text-sm text-secondary">지원 목록 보기</div>
            </div>
          </Link>

          <Link
            href="/versions"
            className="flex items-center gap-4 p-6 rounded-xl border border-border bg-card hover:border-primary/50 hover:bg-card/80 transition-all"
          >
            <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <GitCompare className="w-6 h-6 text-primary" />
            </div>
            <div>
              <div className="font-semibold text-lg">버전 히스토리</div>
              <div className="text-sm text-secondary">변경사항 확인</div>
            </div>
          </Link>
        </nav>

        {/* Status */}
        <section className="p-6 rounded-xl border border-border bg-card">
          <h2 className="font-semibold text-lg mb-6">시스템 현황</h2>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-secondary" />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="text-center p-4 rounded-lg bg-background">
                <div className="text-2xl font-bold font-mono text-primary">
                  {stats?.totalVectors.toLocaleString() || 0}
                </div>
                <div className="text-sm text-secondary mt-1">전체 벡터</div>
              </div>
              <div className="text-center p-4 rounded-lg bg-background">
                <div className="text-2xl font-bold font-mono">
                  {stats?.documentVectors.toLocaleString() || 0}
                </div>
                <div className="text-sm text-secondary mt-1">문서 벡터</div>
              </div>
              <div className="text-center p-4 rounded-lg bg-background">
                <div className="text-2xl font-bold font-mono">
                  {stats?.issueVectors.toLocaleString() || 0}
                </div>
                <div className="text-sm text-secondary mt-1">이슈 벡터</div>
              </div>
              <div className="text-center p-4 rounded-lg bg-background">
                <div className="text-2xl font-bold font-mono text-primary">
                  {libraries.length}
                </div>
                <div className="text-sm text-secondary mt-1">
                  지원 라이브러리
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Libraries */}
        <section>
          <h2 className="font-semibold text-lg mb-6">지원 라이브러리</h2>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-secondary" />
            </div>
          ) : libraries.length === 0 ? (
            <p className="text-secondary text-center py-12">
              등록된 라이브러리가 없습니다
            </p>
          ) : (
            <div className="grid gap-4">
              {libraries.map((lib) => (
                <Link
                  key={lib.id}
                  href={`/versions/${lib.name}`}
                  className="flex items-center justify-between p-5 rounded-xl border border-border bg-card hover:border-primary/30 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                      {lib.displayName.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-semibold text-base">
                        {lib.displayName}
                      </div>
                      <div className="text-sm text-secondary mt-0.5">
                        {lib.latestVersion}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                    <span className="text-sm text-green-500 font-medium">
                      활성
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="text-center text-sm text-secondary pt-8 border-t border-border">
          <p>SSU Portfolio Project · Open Source</p>
        </footer>
      </div>
    </div>
  );
}
