'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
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
import { chat, parseStreamEvent } from '../../lib/api/assistant';
import { trpc } from '../../lib/trpc';
import type { ChatMessage, ChatSession, StreamEvent } from '@repo/types';
import type { Library } from '@repo/types';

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
  const searchParams = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>(
    initialSessionId,
  );
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false); // 스트리밍 중 플래그
  const [selectedLibrary, setSelectedLibrary] = useState<string | undefined>();
  const [showSettings, setShowSettings] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [isComposing, setIsComposing] = useState(false); // 한글 입력 조합 중 플래그
  const [streamingContent, setStreamingContent] = useState(''); // 스트리밍 콘텐츠 별도 상태

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isSubmittingRef = useRef(false);
  const streamingContentRef = useRef(''); // 스트리밍 콘텐츠 누적용 ref
  const rafIdRef = useRef<number | null>(null); // requestAnimationFrame ID

  const scrollToBottom = useCallback(() => {
    // 스트리밍 중일 때는 즉시 스크롤, 아닐 때는 부드럽게
    messagesEndRef.current?.scrollIntoView({
      behavior: isStreaming ? 'auto' : 'smooth',
    });
  }, [isStreaming]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent, scrollToBottom]);

  // 컴포넌트 언마운트 시 정리
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  // URL 쿼리 파라미터에서 라이브러리 선택
  useEffect(() => {
    const libraryParam = searchParams.get('library');
    const messageParam = searchParams.get('message');

    if (libraryParam) {
      // 라이브러리 이름이 유효한지 확인
      const library = libraries.find((lib) => lib.name === libraryParam);
      if (library) {
        setSelectedLibrary(libraryParam);
      }
    }

    // 메시지 파라미터가 있으면 입력 필드에 설정
    if (messageParam) {
      setInput(decodeURIComponent(messageParam));
    }
  }, [searchParams, libraries]);

  // 세션 목록 로드
  const {
    data: sessionsData,
    isLoading: isLoadingSessionsQuery,
    refetch: refetchSessions,
  } = trpc.assistant.getSessions.useQuery();

  useEffect(() => {
    if (sessionsData) {
      setSessions(sessionsData as ChatSession[]);
      setIsLoadingSessions(false);
    } else if (isLoadingSessionsQuery) {
      setIsLoadingSessions(true);
    }
  }, [sessionsData, isLoadingSessionsQuery]);

  const loadSessions = useCallback(() => {
    setIsLoadingSessions(true);
    refetchSessions();
  }, [refetchSessions]);

  // 세션 ID가 변경되면 메시지 로드 (스트리밍 중이 아닐 때만)
  const { data: sessionData, isLoading: isLoadingSession } =
    trpc.assistant.getSession.useQuery(
      { sessionId: sessionId! },
      {
        enabled: !!sessionId && !isStreaming,
      },
    );

  useEffect(() => {
    if (!sessionId) {
      setMessages([]);
      setIsLoading(false);
      return;
    }

    if (isLoadingSession) {
      setIsLoading(true);
      return;
    }

    if (sessionData) {
      const chatSession = sessionData as ChatSession;
      if (chatSession.messages) {
        setMessages(
          chatSession.messages.map((msg) => ({
            ...msg,
            isStreaming: false,
          })),
        );
      }
      setIsLoading(false);
    }
  }, [sessionId, sessionData, isLoadingSession, isStreaming]);

  const startNewChat = () => {
    setSessionId(undefined);
    setMessages([]);
    setInput('');
  };

  const handleSessionClick = async (id: string) => {
    setSessionId(id);
    setShowSidebar(false);
  };

  const deleteSessionMutation = trpc.assistant.deleteSession.useMutation();

  useEffect(() => {
    if (deleteSessionMutation.isSuccess) {
      loadSessions();
      if (sessionId) {
        startNewChat();
      }
    }
  }, [deleteSessionMutation.isSuccess, sessionId, loadSessions]);

  useEffect(() => {
    if (deleteSessionMutation.isError) {
      console.error('Failed to delete session:', deleteSessionMutation.error);
    }
  }, [deleteSessionMutation.isError, deleteSessionMutation.error]);

  const handleDeleteSession = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    deleteSessionMutation.mutate({ sessionId: id });
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();

    // 중복 제출 방지
    if (!input.trim() || isLoading || isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    const messageContent = input.trim();

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: messageContent,
      createdAt: new Date().toISOString(),
    };

    const assistantMessageId = `assistant-${Date.now()}`;
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      isStreaming: true,
      createdAt: new Date().toISOString(),
      sources: [],
    };

    // 스트리밍 콘텐츠 초기화
    streamingContentRef.current = '';
    setStreamingContent('');

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInput('');
    setIsLoading(true);
    setIsStreaming(true); // 스트리밍 시작

    // 이전 요청 취소
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    // requestAnimationFrame으로 실시간 렌더링
    let needsUpdate = false;
    const updateContent = () => {
      if (needsUpdate) {
        setStreamingContent(streamingContentRef.current);
        needsUpdate = false;
      }
      if (isSubmittingRef.current) {
        rafIdRef.current = requestAnimationFrame(updateContent);
      }
    };
    rafIdRef.current = requestAnimationFrame(updateContent);

    try {
      const response = await chat({
        sessionId,
        message: messageContent,
        libraryFilter: selectedLibrary,
      });

      if (!response.ok) throw new Error('Failed to send message');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) throw new Error('No reader available');

      let buffer = '';
      let currentSources: StreamEvent['sources'] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          setIsStreaming(false); // 스트리밍 종료
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        // SSE 메시지는 \n\n으로 구분됨
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const eventStr of events) {
          const lines = eventStr.split('\n');
          for (const line of lines) {
            const event = parseStreamEvent(line);
            if (!event) continue;

            switch (event.type) {
              case 'session':
                if (event.sessionId && event.sessionId !== sessionId) {
                  // 세션 ID가 변경되었지만 스트리밍 중이므로 메시지는 로드하지 않음
                  // (스트리밍 메시지가 덮어씌워지는 것을 방지)
                  setSessionId(event.sessionId);
                  // 세션 생성 후 목록 새로고침 (비동기로 처리)
                  setTimeout(() => loadSessions(), 100);
                }
                break;
              case 'sources':
                currentSources = event.sources || [];
                break;
              case 'content':
                if (event.content) {
                  // ref에 콘텐츠 누적 (배칭 방지)
                  streamingContentRef.current += event.content;
                  needsUpdate = true;
                }
                break;
              case 'done':
                // RAF 중지
                if (rafIdRef.current) {
                  cancelAnimationFrame(rafIdRef.current);
                  rafIdRef.current = null;
                }
                setIsStreaming(false); // 스트리밍 종료
                // 최종 메시지 업데이트
                setMessages((prev) => {
                  const newMessages = [...prev];
                  const lastMessage = newMessages[newMessages.length - 1];
                  if (
                    lastMessage &&
                    lastMessage.id === assistantMessageId &&
                    lastMessage.role === 'assistant'
                  ) {
                    newMessages[newMessages.length - 1] = {
                      ...lastMessage,
                      content: streamingContentRef.current,
                      isStreaming: false,
                      id: event.messageId || lastMessage.id,
                      sources: currentSources,
                    };
                  }
                  return newMessages;
                });
                setStreamingContent(''); // 스트리밍 콘텐츠 초기화
                // 스트리밍 종료 후 세션 목록 새로고침
                loadSessions();
                break;
              case 'error':
                throw new Error(event.error);
            }
          }
        }
      }
    } catch (error) {
      // RAF 중지
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      setIsStreaming(false); // 에러 시에도 스트리밍 종료
      setStreamingContent('');

      if ((error as Error).name === 'AbortError') {
        console.log('Request aborted');
        return;
      }

      console.error('Chat error:', error);

      // ApiError인 경우 사용자 친화적인 메시지 표시
      let errorMessage = '죄송합니다. 오류가 발생했습니다. 다시 시도해주세요.';
      if (error instanceof Error) {
        // ApiError의 userMessage 사용
        if ('userMessage' in error && typeof error.userMessage === 'string') {
          errorMessage = error.userMessage;
        } else if (error.message) {
          errorMessage = error.message;
        }
      }

      setMessages((prev) => {
        const newMessages = [...prev];
        const lastMessage = newMessages[newMessages.length - 1];
        if (
          lastMessage &&
          lastMessage.id === assistantMessageId &&
          lastMessage.role === 'assistant'
        ) {
          newMessages[newMessages.length - 1] = {
            ...lastMessage,
            content: errorMessage,
            isStreaming: false,
          };
        }
        return newMessages;
      });
    } finally {
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // 한글 조합 중이면 제출하지 않음
    if (e.key === 'Enter' && !e.shiftKey && !isComposing) {
      e.preventDefault();
      handleSubmit();
    }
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
      className="flex items-center gap-4 p-4 rounded-xl bg-card border border-border hover:border-primary/50 transition-all text-left"
    >
      <div className="p-2 rounded-lg bg-primary/10 text-primary">
        <Icon size={18} />
      </div>
      <span className="text-sm text-secondary">{label}</span>
    </button>
  );

  return (
    <div className="flex h-screen bg-background">
      {/* Mobile Sidebar Overlay */}
      {showSidebar && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setShowSidebar(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:relative inset-y-0 left-0 z-50 w-72 border-r border-border bg-background flex flex-col transform transition-transform lg:transform-none ${
          showSidebar ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 border-b border-border">
          <button
            onClick={startNewChat}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium rounded-xl border border-border hover:bg-card transition-colors"
          >
            <Plus size={18} />새 대화
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="text-xs font-medium text-secondary px-3 py-2">
            최근 대화
          </div>
          {isLoadingSessions ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-secondary" />
            </div>
          ) : !sessions || sessions.length === 0 ? (
            <div className="text-sm text-secondary text-center py-8">
              대화 기록이 없습니다
            </div>
          ) : (
            <div className="space-y-1">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className={`group flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
                    sessionId === session.id
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-card text-secondary'
                  }`}
                >
                  <button
                    onClick={() => handleSessionClick(session.id)}
                    className="flex-1 text-left truncate"
                  >
                    {session.title ||
                      session.messages?.[0]?.content?.substring(0, 30) ||
                      '새 대화'}
                  </button>
                  <button
                    onClick={(e) => handleDeleteSession(e, session.id)}
                    className="opacity-0 group-hover:opacity-100 hover:text-destructive transition-opacity p-1"
                    title="삭제"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-border">
          <button
            onClick={() => {
              setShowSettings(true);
              setShowSidebar(false);
            }}
            className="w-full flex items-center justify-start gap-3 px-4 py-3 text-sm rounded-xl hover:bg-card transition-colors"
          >
            <Settings size={18} />
            설정
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-14 border-b border-border flex items-center justify-between px-4 gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSidebar(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-card transition-colors"
            >
              <Menu size={20} />
            </button>
            <Link
              href="/"
              className="text-base font-semibold hover:text-primary transition-colors"
            >
              DevDocs AI
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <select
                value={selectedLibrary || ''}
                onChange={(e) =>
                  setSelectedLibrary(e.target.value || undefined)
                }
                className="appearance-none bg-card border border-border rounded-lg px-3 py-2 pr-8 text-sm cursor-pointer hover:border-primary/50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">모든 라이브러리</option>
                {libraries.map((lib) => (
                  <option key={lib.id} value={lib.name}>
                    {lib.displayName}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-secondary" />
            </div>
          </div>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-6">
              <div className="max-w-lg w-full space-y-8">
                <div className="text-center space-y-4">
                  <div className="inline-flex p-4 rounded-2xl bg-primary/10">
                    <Sparkles className="w-10 h-10 text-primary" />
                  </div>
                  <h2 className="text-2xl font-semibold">
                    무엇을 도와드릴까요?
                  </h2>
                  <p className="text-secondary">
                    라이브러리 사용법, 코드 리뷰, 마이그레이션 가이드 등을
                    물어보세요.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <QuickAction
                    icon={Code2}
                    label="코드 리뷰"
                    prompt="다음 코드를 리뷰해주세요:"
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
                    prompt="다음 에러 해결 방법:"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-6 px-6 space-y-6">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-4 ${
                    message.role === 'user' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      message.role === 'user'
                        ? 'bg-primary text-white'
                        : 'bg-accent-purple text-white'
                    }`}
                  >
                    {message.role === 'user' ? (
                      <span className="text-sm font-semibold">U</span>
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                  </div>

                  <div
                    className={`flex-1 min-w-0 ${
                      message.role === 'user' ? 'text-right' : ''
                    }`}
                  >
                    <div
                      className={`inline-block text-left max-w-full ${
                        message.role === 'user'
                          ? 'bg-primary text-white rounded-2xl rounded-tr-md px-4 py-3'
                          : ''
                      }`}
                    >
                      {message.role === 'user' ? (
                        <p className="text-sm whitespace-pre-wrap wrap-break-word leading-relaxed">
                          {message.content}
                        </p>
                      ) : (
                        <div className="prose prose-sm dark:prose-invert max-w-none">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeHighlight]}
                            components={{
                              pre: ({ children }) => (
                                <pre className="bg-card border border-border rounded-xl p-4 overflow-x-auto my-3">
                                  {children}
                                </pre>
                              ),
                              code: ({ className, children, ...props }) => {
                                const isInline = !className;
                                return isInline ? (
                                  <code
                                    className="bg-card px-1.5 py-0.5 rounded text-sm"
                                    {...props}
                                  >
                                    {children}
                                  </code>
                                ) : (
                                  <code className={className} {...props}>
                                    {children}
                                  </code>
                                );
                              },
                            }}
                          >
                            {message.isStreaming
                              ? streamingContent
                              : message.content}
                          </ReactMarkdown>
                          {message.isStreaming && (
                            <span className="inline-block w-2 h-5 bg-primary ml-1 animate-pulse rounded-sm" />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Sources from Vector DB */}
                    {message.role === 'assistant' && !message.isStreaming && (
                      <div className="mt-4 pt-4 border-t border-border">
                        {message.sources && message.sources.length > 0 ? (
                          <>
                            <div className="flex items-center gap-2 mb-2">
                              <Sparkles className="w-3.5 h-3.5 text-primary" />
                              <span className="text-xs font-medium text-secondary">
                                벡터DB에서 참조한 문서 ({message.sources.length}
                                개)
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {message.sources.map((source, idx) => (
                                <a
                                  key={idx}
                                  href={source.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group inline-flex items-center gap-1.5 text-xs bg-card border border-border rounded-lg px-3 py-1.5 hover:border-primary/50 hover:bg-card/80 transition-all"
                                  title={source.title}
                                >
                                  <span className="max-w-[200px] truncate">
                                    {source.title}
                                  </span>
                                  {source.relevanceScore && (
                                    <span className="text-[10px] text-secondary">
                                      ({Math.round(source.relevanceScore * 100)}
                                      %)
                                    </span>
                                  )}
                                  <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </a>
                              ))}
                            </div>
                          </>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-secondary">
                              ⚠️ 벡터DB에서 관련 문서를 찾지 못했습니다. 일반
                              지식으로 답변했습니다.
                            </span>
                          </div>
                        )}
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
        <div className="border-t border-border p-4 shrink-0">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
            <div className="relative">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                onCompositionStart={() => setIsComposing(true)}
                onCompositionEnd={() => setIsComposing(false)}
                placeholder="질문을 입력하세요..."
                rows={1}
                className="w-full resize-none bg-card border border-border rounded-xl px-4 py-3 pr-12 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-all"
                style={{ minHeight: '52px', maxHeight: '150px' }}
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-primary text-white disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </button>
            </div>
            <p className="text-xs text-secondary text-center mt-3">
              Shift+Enter로 줄바꿈
            </p>
          </form>
        </div>
      </main>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-card border border-border rounded-2xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold">설정</h3>
              <button
                onClick={() => setShowSettings(false)}
                className="p-2 hover:bg-background rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-2">
                  라이브러리 필터
                </label>
                <select
                  value={selectedLibrary || ''}
                  onChange={(e) =>
                    setSelectedLibrary(e.target.value || undefined)
                  }
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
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

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowSettings(false)}
                className="px-6 py-3 text-sm font-semibold rounded-xl bg-primary text-white hover:opacity-90 transition-opacity"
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
