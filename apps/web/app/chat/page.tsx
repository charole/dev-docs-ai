import { Suspense } from 'react';
import { ChatInterface } from '../../components/chat/chat-interface';
import type { Library } from '../../lib/api';

// Fetch libraries from API (Server Component)
async function getLibraries() {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/assistant/libraries`,
      {
        cache: 'no-store',
      },
    );
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

function ChatLoading() {
  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="spinner w-10 h-10" />
        <p className="text-secondary">로딩 중...</p>
      </div>
    </div>
  );
}

function ChatInterfaceWrapper({ libraries }: { libraries: Library[] }) {
  return (
    <Suspense fallback={<ChatLoading />}>
      <ChatInterface libraries={libraries} />
    </Suspense>
  );
}

export default async function ChatPage() {
  const libraries = await getLibraries();

  return <ChatInterfaceWrapper libraries={libraries} />;
}

export const dynamic = 'force-dynamic';
