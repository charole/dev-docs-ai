'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  Plus,
  Sparkles,
  Code2,
  GitCompare,
  MessageSquare,
  ChevronDown,
  ExternalLink,
  Loader2,
  X,
  Menu,
  Settings,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import {
  chat,
  parseStreamEvent,
  type ChatMessage,
  type Library,
  type StreamEvent,
} from '../../lib/api';

interface Message extends ChatMessage {
  isStreaming?: boolean;
}

interface ChatInterfaceProps {
  libraries: Library[];
  initialSessionId?: string;
}

export function ChatInterface({
  libraries,
  initialSessionId,
}: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>(
    initialSessionId,
  );
  const [selectedFramework, setSelectedFramework] = useState<string>('react');
  const [selectedLibrary, setSelectedLibrary] = useState<string | undefined>();
  const [showSettings, setShowSettings] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [currentSources, setCurrentSources] = useState<StreamEvent['sources']>(
    [],
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setCurrentSources([]);

    const assistantMessage: Message = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content: '',
      isStreaming: true,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, assistantMessage]);

    try {
      const response = await chat({
        sessionId,
        message: userMessage.content,
        context: {
          framework: selectedFramework,
        },
        libraryFilter: selectedLibrary,
      });

      if (!response.ok) throw new Error('Failed to send message');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) throw new Error('No reader available');

      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const event = parseStreamEvent(line);
          if (!event) continue;

          switch (event.type) {
            case 'session':
              if (event.sessionId) setSessionId(event.sessionId);
              break;
            case 'sources':
              setCurrentSources(event.sources || []);
              break;
            case 'content':
              setMessages((prev) => {
                const newMessages = [...prev];
                const lastMessage = newMessages[newMessages.length - 1];
                if (lastMessage && lastMessage.role === 'assistant') {
                  lastMessage.content += event.content || '';
                }
                return newMessages;
              });
              break;
            case 'done':
              setMessages((prev) => {
                const newMessages = [...prev];
                const lastMessage = newMessages[newMessages.length - 1];
                if (lastMessage && lastMessage.role === 'assistant') {
                  lastMessage.isStreaming = false;
                  lastMessage.id = event.messageId || lastMessage.id;
                  lastMessage.sources = currentSources;
                }
                return newMessages;
              });
              break;
            case 'error':
              throw new Error(event.error);
          }
        }
      }
    } catch (error) {
      console.error('Chat error:', error);
      setMessages((prev) => {
        const newMessages = [...prev];
        const lastMessage = newMessages[newMessages.length - 1];
        if (lastMessage && lastMessage.role === 'assistant') {
          lastMessage.content =
            '죄송합니다. 오류가 발생했습니다. 다시 시도해주세요.';
          lastMessage.isStreaming = false;
        }
        return newMessages;
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const startNewChat = () => {
    setMessages([]);
    setSessionId(undefined);
    setCurrentSources([]);
    setShowSidebar(false);
  };

  const QuickAction = ({
    icon: Icon,
    label,
    prompt,
  }: {
    icon: React.ElementType;
    label: string;
    prompt: string;
  }) => (
    <button
      onClick={() => setInput(prompt)}
      className="flex items-center gap-3 p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition-colors text-left"
    >
      <div className="p-1.5 rounded-md bg-[var(--primary)]/10 text-[var(--primary)]">
        <Icon size={16} />
      </div>
      <span className="text-sm text-[var(--secondary)]">{label}</span>
    </button>
  );

  return (
    <div className="flex h-screen bg-[var(--background)]">
      {/* Mobile Sidebar Overlay */}
      {showSidebar && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setShowSidebar(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:relative inset-y-0 left-0 z-50 w-64 border-r border-[var(--border)] bg-[var(--background)] flex flex-col transform transition-transform lg:transform-none ${
          showSidebar ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-3 border-b border-[var(--border)]">
          <button
            onClick={startNewChat}
            className="w-full btn btn-secondary flex items-center justify-center gap-2 text-sm"
          >
            <Plus size={16} />새 대화
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          <div className="text-xs font-medium text-[var(--secondary)] px-2 py-2">
            최근 대화
          </div>
          <div className="text-sm text-[var(--secondary)] text-center py-6">
            대화 기록이 없습니다
          </div>
        </div>

        <div className="p-3 border-t border-[var(--border)]">
          <button
            onClick={() => {
              setShowSettings(true);
              setShowSidebar(false);
            }}
            className="w-full btn btn-ghost flex items-center justify-start gap-2 text-sm"
          >
            <Settings size={16} />
            설정
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-12 border-b border-[var(--border)] flex items-center justify-between px-3 gap-2">
          <div className="flex items-center gap-2">
            {/* Mobile menu button */}
            <button
              onClick={() => setShowSidebar(true)}
              className="lg:hidden p-1.5 rounded-md hover:bg-[var(--card)]"
            >
              <Menu size={18} />
            </button>
            <h1 className="text-sm font-semibold">DevDocs AI</h1>
          </div>

          <div className="flex items-center gap-2">
            {/* Framework Selector */}
            <div className="relative">
              <select
                value={selectedFramework}
                onChange={(e) => setSelectedFramework(e.target.value)}
                className="appearance-none bg-[var(--card)] border border-[var(--border)] rounded-md px-2 py-1 pr-7 text-xs cursor-pointer hover:border-[var(--primary)]/50 transition-colors"
              >
                <option value="react">React</option>
                <option value="vue">Vue</option>
                <option value="angular">Angular</option>
                <option value="vanilla">Vanilla</option>
              </select>
              <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 pointer-events-none text-[var(--secondary)]" />
            </div>

            {/* Library Filter */}
            <div className="relative hidden sm:block">
              <select
                value={selectedLibrary || ''}
                onChange={(e) =>
                  setSelectedLibrary(e.target.value || undefined)
                }
                className="appearance-none bg-[var(--card)] border border-[var(--border)] rounded-md px-2 py-1 pr-7 text-xs cursor-pointer hover:border-[var(--primary)]/50 transition-colors"
              >
                <option value="">모든 라이브러리</option>
                {libraries.map((lib) => (
                  <option key={lib.id} value={lib.name}>
                    {lib.displayName}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 pointer-events-none text-[var(--secondary)]" />
            </div>
          </div>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-4">
              <div className="max-w-md w-full space-y-6">
                <div className="text-center space-y-3">
                  <div className="inline-flex p-3 rounded-xl bg-[var(--primary)]/10">
                    <Sparkles className="w-8 h-8 text-[var(--primary)]" />
                  </div>
                  <h2 className="text-xl font-semibold">
                    무엇을 도와드릴까요?
                  </h2>
                  <p className="text-sm text-[var(--secondary)]">
                    라이브러리 사용법, 코드 리뷰, 마이그레이션 가이드 등을
                    물어보세요.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <QuickAction
                    icon={Code2}
                    label="코드 리뷰"
                    prompt="다음 코드를 리뷰해주세요:\n\n```typescript\n// 코드를 여기에\n```"
                  />
                  <QuickAction
                    icon={GitCompare}
                    label="마이그레이션"
                    prompt="AG Grid v30에서 v34로 업그레이드 방법"
                  />
                  <QuickAction
                    icon={MessageSquare}
                    label="사용법 질문"
                    prompt="AG Grid 서버 사이드 페이지네이션 구현 방법"
                  />
                  <QuickAction
                    icon={Sparkles}
                    label="트러블슈팅"
                    prompt="다음 에러 해결 방법:\n\n[에러 메시지]"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-4 px-4 space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${
                    message.role === 'user' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                      message.role === 'user'
                        ? 'bg-[var(--primary)]'
                        : 'bg-[var(--accent-purple)]'
                    }`}
                  >
                    {message.role === 'user' ? (
                      <span className="text-xs font-medium text-white">U</span>
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-white" />
                    )}
                  </div>

                  <div
                    className={`flex-1 space-y-2 min-w-0 ${
                      message.role === 'user' ? 'text-right' : ''
                    }`}
                  >
                    <div
                      className={`inline-block text-left max-w-full ${
                        message.role === 'user'
                          ? 'bg-[var(--primary)] text-white rounded-xl rounded-tr-sm px-3 py-2'
                          : ''
                      }`}
                    >
                      {message.role === 'user' ? (
                        <p className="text-sm whitespace-pre-wrap break-words">
                          {message.content}
                        </p>
                      ) : (
                        <div className="markdown-content text-sm">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeHighlight]}
                          >
                            {message.content}
                          </ReactMarkdown>
                          {message.isStreaming && (
                            <span className="inline-block w-1.5 h-4 bg-[var(--primary)] ml-0.5 animate-pulse" />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Sources */}
                    {message.role === 'assistant' &&
                      message.sources &&
                      message.sources.length > 0 &&
                      !message.isStreaming && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          <span className="text-xs text-[var(--secondary)]">
                            참고:
                          </span>
                          {message.sources.slice(0, 3).map((source, idx) => (
                            <a
                              key={idx}
                              href={source.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs bg-[var(--card)] border border-[var(--border)] rounded-full px-2 py-0.5 hover:border-[var(--primary)]/50 transition-colors"
                            >
                              {source.title.substring(0, 20)}
                              {source.title.length > 20 && '...'}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ))}
                        </div>
                      )}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="border-t border-[var(--border)] p-3">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
            <div className="relative">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="질문을 입력하세요..."
                rows={1}
                className="w-full resize-none bg-[var(--card)] border border-[var(--border)] rounded-lg px-3 py-2.5 pr-10 text-sm focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]/20 transition-all"
                style={{ minHeight: '44px', maxHeight: '120px' }}
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md bg-[var(--primary)] text-white disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-xs text-[var(--secondary)] text-center mt-2">
              Shift+Enter로 줄바꿈
            </p>
          </form>
        </div>
      </main>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-xl p-5 w-full max-w-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">설정</h3>
              <button
                onClick={() => setShowSettings(false)}
                className="p-1.5 hover:bg-[var(--background)] rounded-md transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  기본 프레임워크
                </label>
                <select
                  value={selectedFramework}
                  onChange={(e) => setSelectedFramework(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-md px-3 py-2 text-sm"
                >
                  <option value="react">React</option>
                  <option value="vue">Vue</option>
                  <option value="angular">Angular</option>
                  <option value="vanilla">Vanilla JS</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">
                  라이브러리 필터
                </label>
                <select
                  value={selectedLibrary || ''}
                  onChange={(e) =>
                    setSelectedLibrary(e.target.value || undefined)
                  }
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-md px-3 py-2 text-sm"
                >
                  <option value="">모든 라이브러리</option>
                  {libraries.map((lib) => (
                    <option key={lib.id} value={lib.name}>
                      {lib.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowSettings(false)}
                className="btn btn-primary text-sm"
              >
                저장
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
