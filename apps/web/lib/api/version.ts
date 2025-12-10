/**
 * Version 관련 API 함수
 */

import { API_URL } from '../constants/api';
import type { VersionChange, VersionDetail } from '../types/version';
import type { LibraryInfo } from '../types/library';

export async function getVersionChanges(
  libraryName: string,
): Promise<VersionChange[]> {
  try {
    const res = await fetch(`${API_URL}/version/${libraryName}/changes`, {
      cache: 'force-cache',
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

export async function getVersionDetail(
  library: string,
  version: string,
): Promise<VersionDetail | null> {
  try {
    // 버전에 특수 문자가 포함될 수 있으므로 URL 인코딩
    const encodedVersion = encodeURIComponent(version);
    const res = await fetch(
      `${API_URL}/version/${library}/version/${encodedVersion}`,
      {
        // ISR을 사용하므로 revalidate 시간 동안 캐시
        // 하지만 번역이 추가된 경우를 위해 짧은 revalidate 시간 사용
        next: { revalidate: 3600 }, // 1시간마다 재검증
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data.error) return null;
    return data;
  } catch {
    return null;
  }
}

export async function getLibraries(): Promise<LibraryInfo[]> {
  try {
    const res = await fetch(`${API_URL}/crawler/libraries`, {
      cache: 'force-cache',
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

export async function getLibraryInfo(
  libraryName: string,
): Promise<LibraryInfo | null> {
  try {
    const libraries = await getLibraries();
    return libraries.find((lib) => lib.name === libraryName) || null;
  } catch {
    return null;
  }
}

export async function getAllVersionsForSSG(): Promise<
  { libraryName: string; versions: string[] }[]
> {
  try {
    const res = await fetch(`${API_URL}/version/ssg/all-versions`, {
      cache: 'force-cache',
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}
