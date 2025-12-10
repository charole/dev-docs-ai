/**
 * Library 관련 타입 정의
 */

export interface Library {
  id: string;
  name: string;
  displayName: string;
  description: string;
  logoUrl?: string;
  latestVersion?: string;
  supportedFrameworks: string[];
  // Libraries 페이지에서 사용하는 추가 필드
  officialUrl?: string;
  docsUrl?: string;
  githubUrl?: string;
  npmPackage?: string;
  isActive?: boolean;
}

export interface LibraryInfo {
  id: string;
  name: string;
  displayName: string;
  latestVersion: string;
  githubUrl?: string;
}
