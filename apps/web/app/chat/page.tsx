'use client';

import { Suspense } from 'react';
import { ChatInterface } from '../../components/chat/chat-interface';
import { trpc } from '../../lib/trpc';
import type { Library } from '@repo/types';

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

function ChatInterfaceWrapper() {
  const { data: libraries = [], isLoading } =
    trpc.assistant.getLibraries.useQuery();

  if (isLoading) {
    return <ChatLoading />;
  }

  return (
    <Suspense fallback={<ChatLoading />}>
      <ChatInterface libraries={libraries as Library[]} />
    </Suspense>
  );
}

export default function ChatPage() {
  return <ChatInterfaceWrapper />;
}
