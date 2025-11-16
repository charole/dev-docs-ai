'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  Plus,
  History,
  Settings,
  Sparkles,
  Code2,
  GitCompare,
  MessageSquare,
  ChevronDown,
  ExternalLink,
  Loader2,
  X,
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

    // Create streaming assistant message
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
      className="flex items-center gap-3 p-4 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] transition-all group"
    >
      <div className="p-2 rounded-lg bg-[var(--primary-glow)] text-[var(--primary)] group-hover:scale-110 transition-transform">
        <Icon size={20} />
      </div>
      <span className="text-sm font-medium text-[var(--secondary)] group-hover:text-[var(--foreground)]">
        {label}
      </span>
    </button>
  );

  return (
    <div className="flex h-screen bg-[var(--background)]">
      {/* Sidebar */}
      <aside className="w-64 border-r border-[var(--border)] flex flex-col">
        <div className="p-4 border-b border-[var(--border)]">
          <button
            onClick={startNewChat}
            className="w-full btn btn-secondary flex items-center justify-center gap-2"
          >
            <Plus size={18} />새 대화
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          <div className="text-xs font-medium text-[var(--secondary)] px-2 py-2">
            최근 대화
          </div>
          {/* Chat history would go here */}
          <div className="text-sm text-[var(--secondary)] text-center py-8">
            대화 기록이 없습니다
          </div>
        </div>

        <div className="p-4 border-t border-[var(--border)]">
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="w-full btn btn-ghost flex items-center justify-start gap-2"
          >
            <Settings size={18} />
            설정
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col">
        {/* Header */}
        <header className="h-14 border-b border-[var(--border)] flex items-center justify-between px-4 glass">
          <div className="flex items-center gap-4">
            <h1 className="text-lg font-semibold gradient-text">DevDocs AI</h1>
            <span className="badge badge-primary">Beta</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Framework Selector */}
            <div className="relative">
              <select
                value={selectedFramework}
                onChange={(e) => setSelectedFramework(e.target.value)}
                className="appearance-none bg-[var(--card)] border border-[var(--border)] rounded-lg px-3 py-1.5 pr-8 text-sm cursor-pointer hover:border-[var(--primary)] transition-colors"
              >
                <option value="react">React</option>
                <option value="vue">Vue</option>
                <option value="angular">Angular</option>
                <option value="vanilla">Vanilla JS</option>
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-[var(--secondary)]" />
            </div>

            {/* Library Filter */}
            <div className="relative">
              <select
                value={selectedLibrary || ''}
                onChange={(e) =>
                  setSelectedLibrary(e.target.value || undefined)
                }
                className="appearance-none bg-[var(--card)] border border-[var(--border)] rounded-lg px-3 py-1.5 pr-8 text-sm cursor-pointer hover:border-[var(--primary)] transition-colors"
              >
                <option value="">모든 라이브러리</option>
                {libraries.map((lib) => (
                  <option key={lib.id} value={lib.name}>
                    {lib.displayName}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-[var(--secondary)]" />
            </div>
          </div>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8">
              <div className="max-w-2xl w-full space-y-8">
                <div className="text-center space-y-4">
                  <div className="inline-flex p-4 rounded-2xl bg-[var(--primary-glow)]">
                    <Sparkles className="w-12 h-12 text-[var(--primary)]" />
                  </div>
                  <h2 className="text-3xl font-bold">
                    <span className="gradient-text">DevDocs AI</span>와
                    대화하세요
                  </h2>
                  <p className="text-[var(--secondary)] max-w-md mx-auto">
                    AG Grid, Highcharts 등 개발 라이브러리에 대한 질문에
                    답변하고, 코드 리뷰와 마이그레이션 가이드를 제공합니다.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <QuickAction
                    icon={Code2}
                    label="코드 리뷰 받기"
                    prompt="다음 AG Grid 코드를 리뷰해주세요:\n\n```typescript\n// 여기에 코드를 붙여넣으세요\n```"
                  />
                  <QuickAction
                    icon={GitCompare}
                    label="마이그레이션 가이드"
                    prompt="AG Grid를 v30에서 v34로 업그레이드하려고 합니다. 마이그레이션 가이드를 알려주세요."
                  />
                  <QuickAction
                    icon={MessageSquare}
                    label="사용 방법 질문"
                    prompt="AG Grid에서 서버 사이드 정렬과 필터링을 구현하는 방법을 알려주세요."
                  />
                  <QuickAction
                    icon={History}
                    label="트러블슈팅"
                    prompt="AG Grid에서 다음 에러가 발생합니다:\n\n[에러 메시지를 여기에 붙여넣으세요]\n\n원인과 해결 방법을 알려주세요."
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto py-6 px-4 space-y-6">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-4 animate-fade-in ${
                    message.role === 'user' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      message.role === 'user'
                        ? 'bg-[var(--primary)]'
                        : 'bg-[var(--accent-purple)]'
                    }`}
                  >
                    {message.role === 'user' ? (
                      <span className="text-sm font-bold text-white">U</span>
                    ) : (
                      <Sparkles className="w-4 h-4 text-white" />
                    )}
                  </div>

                  <div
                    className={`flex-1 space-y-2 ${
                      message.role === 'user' ? 'text-right' : ''
                    }`}
                  >
                    <div
                      className={`inline-block text-left max-w-full ${
                        message.role === 'user'
                          ? 'bg-[var(--primary)] text-white rounded-2xl rounded-tr-md px-4 py-2'
                          : ''
                      }`}
                    >
                      {message.role === 'user' ? (
                        <p className="whitespace-pre-wrap">{message.content}</p>
                      ) : (
                        <div className="markdown-content">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeHighlight]}
                          >
                            {message.content}
                          </ReactMarkdown>
                          {message.isStreaming && (
                            <span className="inline-block w-2 h-5 bg-[var(--primary)] ml-1 animate-pulse" />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Sources */}
                    {message.role === 'assistant' &&
                      message.sources &&
                      message.sources.length > 0 &&
                      !message.isStreaming && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          <span className="text-xs text-[var(--secondary)]">
                            참고:
                          </span>
                          {message.sources.map((source, idx) => (
                            <a
                              key={idx}
                              href={source.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs bg-[var(--card)] border border-[var(--border)] rounded-full px-2 py-1 hover:border-[var(--primary)] transition-colors"
                            >
                              {source.title.substring(0, 30)}
                              {source.title.length > 30 && '...'}
                              <ExternalLink className="w-3 h-3" />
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
        <div className="border-t border-[var(--border)] p-4">
          <form onSubmit={handleSubmit} className="max-w-4xl mx-auto">
            <div className="relative">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="질문을 입력하세요... (Shift+Enter로 줄바꿈)"
                rows={1}
                className="w-full resize-none bg-[var(--card)] border border-[var(--border)] rounded-xl px-4 py-3 pr-12 focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-glow)] transition-all"
                style={{ minHeight: '52px', maxHeight: '200px' }}
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-[var(--primary)] text-white disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </button>
            </div>
            <p className="text-xs text-[var(--secondary)] text-center mt-2">
              DevDocs AI는 공식 문서 기반으로 답변하지만, 항상 공식 문서를
              확인하세요.
            </p>
          </form>
        </div>
      </main>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-6 w-full max-w-md m-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">설정</h3>
              <button
                onClick={() => setShowSettings(false)}
                className="p-2 hover:bg-[var(--card-hover)] rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  기본 프레임워크
                </label>
                <select
                  value={selectedFramework}
                  onChange={(e) => setSelectedFramework(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg px-3 py-2"
                >
                  <option value="react">React</option>
                  <option value="vue">Vue</option>
                  <option value="angular">Angular</option>
                  <option value="vanilla">Vanilla JS</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  라이브러리 버전
                </label>
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="AG Grid"
                      className="flex-1 bg-[var(--background)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
                      defaultValue="ag-grid-react"
                      readOnly
                    />
                    <input
                      type="text"
                      placeholder="버전"
                      className="w-24 bg-[var(--background)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
                      defaultValue="34.3.0"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setShowSettings(false)}
                className="btn btn-secondary"
              >
                취소
              </button>
              <button
                onClick={() => setShowSettings(false)}
                className="btn btn-primary"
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
