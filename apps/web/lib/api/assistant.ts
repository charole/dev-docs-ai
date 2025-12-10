/**
 * AI Assistant 관련 API 함수
 */

import { ApiError, NetworkError, TimeoutError } from '../api-error';
import { fetchWithRetry, fetchWithTimeout, handleResponse } from './utils';
import {
  API_URL,
  MAX_MESSAGE_LENGTH,
  STREAMING_TIMEOUT,
} from '../constants/api';
import type { ChatSession, ChatRequest, StreamEvent } from '../types/assistant';

export async function getLibraries(): Promise<
  import('../types/library').Library[]
> {
  try {
    const res = await fetchWithRetry(`${API_URL}/assistant/libraries`);
    return handleResponse(res);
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
  if (request.message.length > MAX_MESSAGE_LENGTH) {
    throw new ApiError(
      `Message is too long (max ${MAX_MESSAGE_LENGTH} characters)`,
      400,
    );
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
      STREAMING_TIMEOUT,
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

export function parseStreamEvent(line: string): StreamEvent | null {
  if (!line.startsWith('data: ')) return null;
  try {
    return JSON.parse(line.slice(6));
  } catch {
    return null;
  }
}
