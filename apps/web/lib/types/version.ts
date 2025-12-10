/**
 * Version 관련 타입 정의
 */

export type ChangeType =
  | 'breaking'
  | 'deprecated'
  | 'removed'
  | 'added'
  | 'changed'
  | 'fixed'
  | 'security';

export interface VersionChange {
  id: string;
  version: string;
  changeType: ChangeType;
  category: string;
  title: string;
  description: string;
  titleKo?: string;
  descriptionKo?: string;
  sourceUrl?: string;
  prUrl?: string;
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
