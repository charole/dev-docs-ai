/**
 * AI Assistant 관련 공통 타입 정의
 * web과 api에서 공통으로 사용
 */

export type ChatMessageRole = 'user' | 'assistant' | 'system';

export type Framework = 'react' | 'vue' | 'angular' | 'vanilla';

export interface ChatContext {
  framework?: Framework;
  libraryVersions?: Record<string, string>;
  projectType?: string;
}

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
  context?: ChatContext;
  messages?: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatRequest {
  sessionId?: string;
  message: string;
  context?: ChatContext;
  libraryFilter?: string;
}

export interface ChatResponse {
  sessionId: string;
  messageId: string;
  content: string;
  sources: {
    documentId: string;
    title: string;
    url: string;
    relevanceScore: number;
  }[];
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
