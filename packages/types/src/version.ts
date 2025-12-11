/**
 * Version 관련 공통 타입 정의
 * web과 api에서 공통으로 사용
 */

export type ChangeType =
  | 'breaking'
  | 'deprecated'
  | 'removed'
  | 'added'
  | 'changed'
  | 'fixed'
  | 'security';

export type ChangeCategory =
  | 'api'
  | 'behavior'
  | 'styling'
  | 'performance'
  | 'dependency'
  | 'configuration'
  | 'other';

export interface VersionChange {
  id: string;
  version: string;
  changeType: ChangeType;
  category: ChangeCategory | string;
  title: string;
  description: string;
  titleKo?: string;
  descriptionKo?: string;
  sourceUrl?: string;
  prUrl?: string;
  affectedApis?: string[];
  codeExample?: {
    before?: string;
    after?: string;
    description?: string;
  };
}

export interface VersionDetail {
  library: { name: string; displayName: string };
  version: string;
  changes: VersionChange[];
  stats: { total: number; breaking: number; added: number; fixed: number };
}

export interface VersionSummary {
  libraryName: string;
  libraryDisplayName: string;
  latestVersion: string;
  totalChanges: number;
  breakingChanges: number;
  versions: { version: string; changeCount: number }[];
}

/**
 * ChangeType 타입 가드
 */
export function isChangeType(value: unknown): value is ChangeType {
  return (
    typeof value === 'string' &&
    [
      'breaking',
      'deprecated',
      'removed',
      'added',
      'changed',
      'fixed',
      'security',
    ].includes(value)
  );
}
