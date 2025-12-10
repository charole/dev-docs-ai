/**
 * Crawler 관련 API 함수
 */

import { API_URL } from '../constants/api';
import type { Library } from '../types/library';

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
