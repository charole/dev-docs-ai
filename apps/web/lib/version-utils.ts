/**
 * 버전명에 슬래시(/)가 포함된 경우 URL 호환을 위해 인코딩
 * 예: @tanstack/vue-query@5.92.1 -> @tanstack~vue-query@5.92.1
 */
export function encodeVersionForUrl(version: string): string {
  return version.replace(/\//g, '~');
}

/**
 * URL에서 인코딩된 버전명을 복원
 * 예: @tanstack~vue-query@5.92.1 -> @tanstack/vue-query@5.92.1
 */
export function decodeVersionFromUrl(encodedVersion: string): string {
  return encodedVersion.replace(/~/g, '/');
}

/**
 * 버전 문자열 정규화 (v 접두사 제거 등)
 */
export function normalizeVersion(version: string): string {
  return version.replace(/^v/, '');
}

