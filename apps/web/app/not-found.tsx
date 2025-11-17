'use client';

import Link from 'next/link';
import { Home, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[var(--background)] flex items-center justify-center px-4">
      <div className="text-center">
        <h1 className="text-9xl font-bold gradient-text mb-4">404</h1>
        <h2 className="text-2xl font-semibold mb-2">
          페이지를 찾을 수 없습니다
        </h2>
        <p className="text-[var(--secondary)] mb-8">
          요청하신 페이지가 존재하지 않거나 이동되었습니다.
        </p>
        <div className="flex justify-center gap-4">
          <Link href="/" className="btn btn-primary">
            <Home className="w-4 h-4 mr-2" />
            홈으로
          </Link>
          <button
            onClick={() => window.history.back()}
            className="btn btn-secondary"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            뒤로 가기
          </button>
        </div>
      </div>
    </div>
  );
}
