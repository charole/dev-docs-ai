/**
 * AI Assistant 관련 타입 정의
 */

export type ChatMessageRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  id: string;
  role: ChatMessageRole;
  content: string;
  sources?: {
    documentId: string;
    title: string;
    url: string;
    relevanceScore: number;
  }[];
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title?: string;
  context?: {
    framework?: string;
    libraryVersions?: Record<string, string>;
  };
  messages?: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatRequest {
  sessionId?: string;
  message: string;
  context?: {
    framework?: string;
    libraryVersions?: Record<string, string>;
  };
  libraryFilter?: string;
}

export type StreamEventType =
  | 'session'
  | 'sources'
  | 'content'
  | 'done'
  | 'error';

export interface StreamEvent {
  type: StreamEventType;
  sessionId?: string;
  sources?: {
    documentId: string;
    title: string;
    url: string;
    relevanceScore: number;
  }[];
  content?: string;
  messageId?: string;
  error?: string;
}
