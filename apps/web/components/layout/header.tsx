'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Code2, MessageSquare, BookOpen, Zap } from 'lucide-react';

const navItems = [
  { href: '/', label: 'Home', icon: Zap },
  { href: '/chat', label: 'AI 어시스턴트', icon: MessageSquare },
  { href: '/libraries', label: '라이브러리', icon: BookOpen },
  { href: '/tools', label: '도구', icon: Code2 },
];

export function Header() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border)] glass">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--gradient-primary)] flex items-center justify-center">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-bold gradient-text">DevDocs AI</span>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== '/' && pathname.startsWith(item.href));
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-[var(--primary-glow)] text-[var(--primary)]'
                    : 'text-[var(--secondary)] hover:text-[var(--foreground)] hover:bg-[var(--card)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-sm"
          >
            GitHub
          </a>
        </div>
      </div>
    </header>
  );
}
