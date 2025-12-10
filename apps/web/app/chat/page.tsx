import { Suspense } from 'react';
import { ChatInterface } from '../../components/chat/chat-interface';
import { getLibraries } from '../../lib/api/assistant';
import type { Library } from '../../lib/types/library';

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
