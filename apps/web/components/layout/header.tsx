'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Sun, Moon, MessageSquare, BookOpen, GitCompare } from 'lucide-react';

const navItems = [
  { href: '/chat', label: '채팅', icon: MessageSquare },
  { href: '/libraries', label: '라이브러리', icon: BookOpen },
  { href: '/versions', label: '버전', icon: GitCompare },
];

export function Header() {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();

  // 채팅 페이지에서는 헤더 숨김
  if (pathname === '/chat') {
    return null;
  }

  return (
    <header className="fixed w-full top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-4 h-12 flex items-center justify-between">
        <Link href="/" className="font-semibold">
          DevDocs AI
        </Link>

        <div className="flex items-center gap-1">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-sm transition-colors ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-secondary hover:text-foreground hover:bg-card'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}

          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="p-2 rounded-md text-secondary hover:text-foreground hover:bg-card transition-colors ml-1"
            aria-label="테마 변경"
          >
            <Sun className="w-4 h-4 hidden dark:block" />
            <Moon className="w-4 h-4 block dark:hidden" />
          </button>
        </div>
      </div>
    </header>
  );
}
