/**
 * API 관련 상수 정의
 */

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export const DEFAULT_TIMEOUT = 30000; // 30초
export const STREAMING_TIMEOUT = 60000; // 스트리밍은 60초
export const MAX_RETRIES = 2;
export const RETRY_DELAY = 1000; // 1초

// 메시지 길이 제한
export const MAX_MESSAGE_LENGTH = 10000;
export const MAX_CODE_LENGTH = 50000;
