/**
 * API 유틸리티 함수
 */

import { ApiError, TimeoutError, NetworkError } from '../api-error';
import { DEFAULT_TIMEOUT, MAX_RETRIES, RETRY_DELAY } from '../constants/api';

/**
 * 타임아웃이 있는 fetch 래퍼
 */
export async function fetchWithTimeout(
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
export async function fetchWithRetry(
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
        await new Promise((resolve) =>
          setTimeout(resolve, RETRY_DELAY * (i + 1)),
        );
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
        await new Promise((resolve) =>
          setTimeout(resolve, RETRY_DELAY * (i + 1)),
        );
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
export async function handleResponse<T>(response: Response): Promise<T> {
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
