'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Package } from 'lucide-react';
import type { Library } from '../../lib/api';

interface LibraryCardProps {
  library: Library;
}

const frameworkColors: Record<string, string> = {
  react: 'bg-[#61DAFB]/10 text-[#61DAFB] border-[#61DAFB]/30',
  vue: 'bg-[#42B883]/10 text-[#42B883] border-[#42B883]/30',
  angular: 'bg-[#DD0031]/10 text-[#DD0031] border-[#DD0031]/30',
  vanilla: 'bg-amber-500/10 text-amber-500 border-amber-500/30',
};

export function LibraryCard({ library }: LibraryCardProps) {
  return (
    <div className="card p-5 hover:border-[var(--primary)]/50 transition-colors">
      <div className="flex items-start gap-4">
        {library.logoUrl ? (
          <div className="w-11 h-11 rounded-lg bg-white p-1.5 shrink-0">
            <Image
              src={library.logoUrl}
              alt={library.displayName}
              width={44}
              height={44}
              className="w-full h-full object-contain"
              unoptimized
            />
          </div>
        ) : (
          <div className="w-11 h-11 rounded-lg bg-[var(--primary)]/10 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5 text-[var(--primary)]" />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="font-semibold group-hover:text-[var(--primary)] transition-colors">
              {library.displayName}
            </h3>
            {library.latestVersion && (
              <span className="badge text-xs">v{library.latestVersion}</span>
            )}
          </div>

          <p className="text-sm text-[var(--secondary)] line-clamp-2 mb-3">
            {library.description}
          </p>

          <div className="flex flex-wrap gap-1.5 mb-4">
            {library.supportedFrameworks.map((framework) => (
              <span
                key={framework}
                className={`text-xs px-2 py-0.5 rounded-full border ${
                  frameworkColors[framework] ||
                  'bg-[var(--card)] border-[var(--border)]'
                }`}
              >
                {framework}
              </span>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <Link
              href={`/chat?library=${library.name}`}
              className="btn btn-primary text-xs py-1.5 text-center"
            >
              AI에게 질문
            </Link>
            <Link
              href={`/libraries/${library.name}`}
              className="btn btn-ghost text-xs py-1.5 text-center"
            >
              자세히 보기
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LibraryCardSkeleton() {
  return (
    <div className="card p-5 animate-pulse">
      <div className="flex items-start gap-4">
        <div className="w-11 h-11 rounded-lg bg-[var(--border)]" />
        <div className="flex-1">
          <div className="h-5 w-28 bg-[var(--border)] rounded mb-2" />
          <div className="h-4 w-full bg-[var(--border)] rounded mb-1" />
          <div className="h-4 w-2/3 bg-[var(--border)] rounded mb-3" />
          <div className="flex gap-1.5">
            <div className="h-5 w-14 bg-[var(--border)] rounded-full" />
            <div className="h-5 w-14 bg-[var(--border)] rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
