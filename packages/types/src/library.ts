/**
 * Library 관련 공통 타입 정의
 * web과 api에서 공통으로 사용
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

