'use client';

import { ApiError, TimeoutError, NetworkError } from './api-error';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const DEFAULT_TIMEOUT = 30000; // 30초
const MAX_RETRIES = 2;
const RETRY_DELAY = 1000; // 1초

/**
 * 타임아웃이 있는 fetch 래퍼
 */
async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeout: number = DEFAULT_TIMEOUT,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof Error && error.name === 'AbortError') {
      throw new TimeoutError(`Request timeout after ${timeout}ms`);
    }
    throw error;
  }
}

/**
 * 재시도 로직이 있는 fetch 래퍼
 */
async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  retries: number = MAX_RETRIES,
): Promise<Response> {
  let lastError: Error | null = null;

  for (let i = 0; i <= retries; i++) {
    try {
      const response = await fetchWithTimeout(url, options);
      // 5xx 에러는 재시도
      if (response.status >= 500 && i < retries) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY * (i + 1)));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error as Error;
      // 네트워크 에러나 타임아웃은 재시도
      if (
        (error instanceof NetworkError || error instanceof TimeoutError) &&
        i < retries
      ) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY * (i + 1)));
        continue;
      }
      throw error;
    }
  }

  throw lastError || new Error('Unknown error');
}

/**
 * API 응답을 처리하고 에러를 던집니다
 */
async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorData:
      | {
          message?: string | string[];
          error?: string;
          path?: string;
          method?: string;
          timestamp?: string;
        }
      | undefined;
    try {
      errorData = await response.json();
    } catch {
      errorData = { message: response.statusText };
    }
    throw ApiError.fromResponse(response, errorData);
  }

  // 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  try {
    return await response.json();
  } catch {
    return undefined as T;
  }
}

export interface Library {
  id: string;
  name: string;
  displayName: string;
  description: string;
  logoUrl?: string;
  latestVersion?: string;
  supportedFrameworks: string[];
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: {
    documentId: string;
    title: string;
    url: string;
    relevanceScore: number;
  }[];
  createdAt: string;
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

export interface StreamEvent {
  type: 'session' | 'sources' | 'content' | 'done' | 'error';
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

export async function getLibraries(): Promise<Library[]> {
  try {
    const res = await fetchWithRetry(`${API_URL}/assistant/libraries`);
    return handleResponse<Library[]>(res);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new NetworkError('Failed to fetch libraries');
  }
}

export async function getSessions(): Promise<ChatSession[]> {
  try {
    const res = await fetchWithRetry(`${API_URL}/assistant/sessions`);
    return handleResponse<ChatSession[]>(res);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new NetworkError('Failed to fetch sessions');
  }
}

export async function getSession(sessionId: string): Promise<ChatSession> {
  if (!sessionId || sessionId.trim().length === 0) {
    throw new ApiError('Session ID is required', 400);
  }
  try {
    const res = await fetchWithRetry(
      `${API_URL}/assistant/sessions/${sessionId}`,
    );
    return handleResponse<ChatSession>(res);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new NetworkError('Failed to fetch session');
  }
}

export async function createSession(
  context?: ChatRequest['context'],
): Promise<ChatSession> {
  try {
    const res = await fetchWithRetry(`${API_URL}/assistant/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context }),
    });
    return handleResponse<ChatSession>(res);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new NetworkError('Failed to create session');
  }
}

export async function deleteSession(sessionId: string): Promise<void> {
  if (!sessionId || sessionId.trim().length === 0) {
    throw new ApiError('Session ID is required', 400);
  }
  try {
    const res = await fetchWithRetry(
      `${API_URL}/assistant/sessions/${sessionId}`,
      {
        method: 'DELETE',
      },
    );
    await handleResponse<void>(res);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new NetworkError('Failed to delete session');
  }
}

export async function chat(request: ChatRequest): Promise<Response> {
  if (!request.message || request.message.trim().length === 0) {
    throw new ApiError('Message is required', 400);
  }
  if (request.message.length > 10000) {
    throw new ApiError('Message is too long (max 10000 characters)', 400);
  }

  try {
    // 스트리밍 요청은 재시도하지 않음 (타임아웃만 적용)
    return await fetchWithTimeout(
      `${API_URL}/assistant/chat/stream`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      },
      60000, // 스트리밍은 60초 타임아웃
    );
  } catch (error) {
    if (error instanceof TimeoutError) throw error;
    throw new NetworkError('Failed to start chat');
  }
}

export async function analyzeCode(
  code: string,
  libraryName: string,
  framework: string,
): Promise<{ analysis: string }> {
  if (!code || code.trim().length === 0) {
    throw new ApiError('Code is required', 400);
  }
  if (code.length > 50000) {
    throw new ApiError('Code is too long (max 50000 characters)', 400);
  }
  if (!libraryName || libraryName.trim().length === 0) {
    throw new ApiError('Library name is required', 400);
  }
  if (!framework || framework.trim().length === 0) {
    throw new ApiError('Framework is required', 400);
  }

  try {
    const res = await fetchWithRetry(`${API_URL}/assistant/analyze-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, libraryName, framework }),
    });
    return handleResponse<{ analysis: string }>(res);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new NetworkError('Failed to analyze code');
  }
}

export async function getMigrationGuide(
  libraryName: string,
  fromVersion: string,
  toVersion: string,
  framework: string,
): Promise<{ guide: string }> {
  if (!libraryName || libraryName.trim().length === 0) {
    throw new ApiError('Library name is required', 400);
  }
  if (!fromVersion || fromVersion.trim().length === 0) {
    throw new ApiError('From version is required', 400);
  }
  if (!toVersion || toVersion.trim().length === 0) {
    throw new ApiError('To version is required', 400);
  }
  if (!framework || framework.trim().length === 0) {
    throw new ApiError('Framework is required', 400);
  }

  try {
    const res = await fetchWithRetry(`${API_URL}/assistant/migration-guide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ libraryName, fromVersion, toVersion, framework }),
    });
    return handleResponse<{ guide: string }>(res);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new NetworkError('Failed to get migration guide');
  }
}

export async function seedLibraries(): Promise<Library[]> {
  const res = await fetch(`${API_URL}/crawler/libraries/seed`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to seed libraries');
  return res.json();
}

export async function startCrawl(libraryId: string): Promise<unknown> {
  const res = await fetch(`${API_URL}/crawler/crawl/${libraryId}`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to start crawl');
  return res.json();
}

export function parseStreamEvent(line: string): StreamEvent | null {
  if (!line.startsWith('data: ')) return null;
  try {
    return JSON.parse(line.slice(6));
  } catch {
    return null;
  }
}
