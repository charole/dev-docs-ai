'use client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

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
  const res = await fetch(`${API_URL}/assistant/libraries`);
  if (!res.ok) throw new Error('Failed to fetch libraries');
  return res.json();
}

export async function getSessions(): Promise<ChatSession[]> {
  const res = await fetch(`${API_URL}/assistant/sessions`);
  if (!res.ok) throw new Error('Failed to fetch sessions');
  return res.json();
}

export async function getSession(sessionId: string): Promise<ChatSession> {
  const res = await fetch(`${API_URL}/assistant/sessions/${sessionId}`);
  if (!res.ok) throw new Error('Failed to fetch session');
  return res.json();
}

export async function createSession(
  context?: ChatRequest['context'],
): Promise<ChatSession> {
  const res = await fetch(`${API_URL}/assistant/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context }),
  });
  if (!res.ok) throw new Error('Failed to create session');
  return res.json();
}

export async function deleteSession(sessionId: string): Promise<void> {
  const res = await fetch(`${API_URL}/assistant/sessions/${sessionId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete session');
}

export async function chat(request: ChatRequest): Promise<Response> {
  return fetch(`${API_URL}/assistant/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
}

export async function analyzeCode(
  code: string,
  libraryName: string,
  framework: string,
): Promise<{ analysis: string }> {
  const res = await fetch(`${API_URL}/assistant/analyze-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, libraryName, framework }),
  });
  if (!res.ok) throw new Error('Failed to analyze code');
  return res.json();
}

export async function getMigrationGuide(
  libraryName: string,
  fromVersion: string,
  toVersion: string,
  framework: string,
): Promise<{ guide: string }> {
  const res = await fetch(`${API_URL}/assistant/migration-guide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ libraryName, fromVersion, toVersion, framework }),
  });
  if (!res.ok) throw new Error('Failed to get migration guide');
  return res.json();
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
