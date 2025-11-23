import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface GitHubRelease {
  id: number;
  tag_name: string;
  name: string;
  body: string;
  published_at: string;
  html_url: string;
  prerelease: boolean;
  draft: boolean;
}

export interface GitHubIssue {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  html_url: string;
  created_at: string;
  updated_at: string;
  labels: { name: string; color: string }[];
  reactions: {
    total_count: number;
    '+1': number;
    '-1': number;
  };
  comments: number;
  user: { login: string };
}

export interface ParsedRelease {
  version: string;
  name: string;
  publishedAt: Date;
  url: string;
  isPrerelease: boolean;
  changes: ParsedChange[];
}

export interface ParsedChange {
  type: 'breaking' | 'added' | 'fixed' | 'changed' | 'deprecated' | 'removed';
  title: string;
  description: string;
  prNumber?: string;
  author?: string;
}

@Injectable()
export class GitHubService {
  private readonly logger = new Logger(GitHubService.name);
  private readonly apiBase = 'https://api.github.com';
  private readonly token?: string;

  constructor(private configService: ConfigService) {
    this.token = this.configService.get<string>('github.token');
    if (this.token) {
      this.logger.log('GitHub token configured (rate limit: 5000/hour)');
    } else {
      this.logger.warn(
        'No GitHub token configured (rate limit: 60/hour). Set GITHUB_TOKEN in .env',
      );
    }
  }

  /**
   * GitHub URL에서 owner/repo 추출
   * https://github.com/trpc/trpc -> { owner: 'trpc', repo: 'trpc' }
   */
  parseGitHubUrl(url: string): { owner: string; repo: string } | null {
    const match = url.match(/github\.com\/([^/]+)\/([^/]+)/);
    if (!match) return null;
    return { owner: match[1], repo: match[2].replace(/\.git$/, '') };
  }

  /**
   * GitHub Releases 목록 가져오기
   */
  async fetchReleases(
    owner: string,
    repo: string,
    options: { perPage?: number; page?: number } = {},
  ): Promise<GitHubRelease[]> {
    const { perPage = 30, page = 1 } = options;
    const url = `${this.apiBase}/repos/${owner}/${repo}/releases?per_page=${perPage}&page=${page}`;

    this.logger.log(`Fetching releases from ${owner}/${repo} (page ${page})`);

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'DevDocs-AI',
    };

    // 토큰이 있으면 Authorization 헤더 추가 (rate limit 5000/hour)
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(url, { headers });

    if (!response.ok) {
      if (response.status === 404) {
        this.logger.warn(`Repository not found: ${owner}/${repo}`);
        return [];
      }
      if (response.status === 403) {
        const remaining = response.headers.get('x-ratelimit-remaining');
        const resetTime = response.headers.get('x-ratelimit-reset');
        this.logger.error(
          `Rate limit exceeded. Remaining: ${remaining}, Reset: ${resetTime ? new Date(parseInt(resetTime) * 1000).toISOString() : 'unknown'}`,
        );
      }
      throw new Error(`GitHub API error: ${response.status}`);
    }

    return response.json();
  }

  /**
   * 모든 Releases 가져오기 (페이지네이션)
   * @param maxPages 0이면 무제한 (모든 릴리스 가져오기)
   */
  async fetchAllReleases(
    owner: string,
    repo: string,
    maxPages: number = 0, // 기본값: 무제한
  ): Promise<GitHubRelease[]> {
    const allReleases: GitHubRelease[] = [];
    let page = 1;

    while (maxPages === 0 || page <= maxPages) {
      const releases = await this.fetchReleases(owner, repo, {
        perPage: 100,
        page,
      });

      if (releases.length === 0) break;

      allReleases.push(...releases);
      page++;

      // Rate limit 방지
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    this.logger.log(
      `Fetched ${allReleases.length} releases from ${owner}/${repo}`,
    );
    return allReleases;
  }

  /**
   * Release body 파싱하여 변경사항 추출
   */
  parseReleaseBody(body: string): ParsedChange[] {
    if (!body) return [];

    const changes: ParsedChange[] = [];
    const lines = body.split('\n');

    let currentType: ParsedChange['type'] = 'changed';

    for (const line of lines) {
      const trimmed = line.trim();

      // 섹션 헤더 감지
      const sectionMatch = trimmed.match(
        /^#+\s*(What's Changed|Breaking Changes?|Features?|Bug Fixes?|Fixes?|Added|Changed|Deprecated|Removed|New Contributors?)/i,
      );
      if (sectionMatch) {
        const section = sectionMatch[1].toLowerCase();
        if (section.includes('breaking')) {
          currentType = 'breaking';
        } else if (section.includes('feature') || section.includes('added')) {
          currentType = 'added';
        } else if (section.includes('fix')) {
          currentType = 'fixed';
        } else if (section.includes('deprecated')) {
          currentType = 'deprecated';
        } else if (section.includes('removed')) {
          currentType = 'removed';
        } else {
          currentType = 'changed';
        }
        continue;
      }

      // 변경사항 항목 감지 (- 또는 * 로 시작)
      const itemMatch = trimmed.match(/^[-*]\s+(.+)/);
      if (itemMatch) {
        const content = itemMatch[1];

        // PR 번호와 작성자 추출
        const prMatch = content.match(/by\s+@(\w+)\s+in\s+.*#(\d+)/i);
        const prNumberOnly = content.match(/#(\d+)/);

        // 타입 감지 (prefix 기반)
        let itemType = currentType;
        const lowerContent = content.toLowerCase();

        if (
          lowerContent.startsWith('fix') ||
          lowerContent.includes('bug fix')
        ) {
          itemType = 'fixed';
        } else if (
          lowerContent.startsWith('feat') ||
          lowerContent.startsWith('add')
        ) {
          itemType = 'added';
        } else if (
          lowerContent.includes('breaking') ||
          lowerContent.includes('break:')
        ) {
          itemType = 'breaking';
        } else if (lowerContent.startsWith('deprecate')) {
          itemType = 'deprecated';
        } else if (
          lowerContent.startsWith('remove') ||
          lowerContent.startsWith('delete')
        ) {
          itemType = 'removed';
        }

        // 제목 정리 (PR 링크 제거)
        const title = content
          .replace(/by\s+@\w+\s+in\s+https?:\/\/[^\s]+/gi, '')
          .replace(/\s+#\d+\s*$/, '')
          .replace(
            /^(fix|feat|chore|docs|refactor|perf|test|ci)(\([^)]+\))?:\s*/i,
            '',
          )
          .trim();

        if (title.length > 10) {
          changes.push({
            type: itemType,
            title: title.substring(0, 200),
            description: content,
            prNumber: prMatch?.[2] || prNumberOnly?.[1],
            author: prMatch?.[1],
          });
        }
      }
    }

    return changes;
  }

  /**
   * Release 파싱
   */
  parseRelease(release: GitHubRelease): ParsedRelease {
    // 버전 추출 (v 접두사 제거)
    const version = release.tag_name.replace(/^v/, '');

    return {
      version,
      name: release.name || release.tag_name,
      publishedAt: new Date(release.published_at),
      url: release.html_url,
      isPrerelease: release.prerelease,
      changes: this.parseReleaseBody(release.body),
    };
  }

  /**
   * 모든 Releases 파싱
   * @param options.maxPages 0이면 무제한 (기본값: 0)
   */
  async fetchAndParseReleases(
    githubUrl: string,
    options: { maxPages?: number; includePrerelease?: boolean } = {},
  ): Promise<ParsedRelease[]> {
    const { maxPages = 0, includePrerelease = false } = options;

    const parsed = this.parseGitHubUrl(githubUrl);
    if (!parsed) {
      throw new Error(`Invalid GitHub URL: ${githubUrl}`);
    }

    const releases = await this.fetchAllReleases(
      parsed.owner,
      parsed.repo,
      maxPages,
    );

    return releases
      .filter((r) => !r.draft && (includePrerelease || !r.prerelease))
      .map((r) => this.parseRelease(r));
  }

  /**
   * GitHub Issues 가져오기
   */
  async fetchIssues(
    owner: string,
    repo: string,
    options: {
      state?: 'open' | 'closed' | 'all';
      perPage?: number;
      page?: number;
      sort?: 'created' | 'updated' | 'comments';
      direction?: 'asc' | 'desc';
      since?: string; // ISO 8601 date
    } = {},
  ): Promise<GitHubIssue[]> {
    const {
      state = 'all',
      perPage = 100,
      page = 1,
      sort = 'updated',
      direction = 'desc',
      since,
    } = options;

    let url = `${this.apiBase}/repos/${owner}/${repo}/issues?state=${state}&per_page=${perPage}&page=${page}&sort=${sort}&direction=${direction}`;
    if (since) {
      url += `&since=${since}`;
    }

    this.logger.log(`Fetching issues from ${owner}/${repo} (page ${page})`);

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'DevDocs-AI',
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(url, { headers });

    if (!response.ok) {
      if (response.status === 404) {
        this.logger.warn(`Repository not found: ${owner}/${repo}`);
        return [];
      }
      if (response.status === 403) {
        const remaining = response.headers.get('x-ratelimit-remaining');
        this.logger.error(`Rate limit exceeded. Remaining: ${remaining}`);
      }
      throw new Error(`GitHub API error: ${response.status}`);
    }

    const issues: GitHubIssue[] = await response.json();

    // PR 제외 (GitHub API는 PR도 issue로 반환)
    return issues.filter((issue) => !('pull_request' in issue));
  }

  /**
   * 모든 Issues 가져오기 (페이지네이션)
   * @param maxPages 0이면 무제한 (모든 이슈 가져오기)
   */
  async fetchAllIssues(
    owner: string,
    repo: string,
    options: {
      state?: 'open' | 'closed' | 'all';
      maxPages?: number;
      since?: string;
      minReactions?: number;
    } = {},
  ): Promise<GitHubIssue[]> {
    const { state = 'all', maxPages = 0, since, minReactions = 0 } = options;
    const allIssues: GitHubIssue[] = [];
    let page = 1;

    while (maxPages === 0 || page <= maxPages) {
      const issues = await this.fetchIssues(owner, repo, {
        state,
        perPage: 100,
        page,
        sort: 'updated',
        since,
      });

      if (issues.length === 0) break;

      // 최소 반응 수 필터링
      const filtered =
        minReactions > 0
          ? issues.filter((i) => i.reactions.total_count >= minReactions)
          : issues;

      allIssues.push(...filtered);
      page++;

      // Rate limit 방지
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    this.logger.log(`Fetched ${allIssues.length} issues from ${owner}/${repo}`);
    return allIssues;
  }

  /**
   * GitHub URL로 Issues 가져오기
   */
  async fetchIssuesFromUrl(
    githubUrl: string,
    options: {
      state?: 'open' | 'closed' | 'all';
      maxPages?: number;
      since?: string;
      minReactions?: number;
    } = {},
  ): Promise<GitHubIssue[]> {
    const parsed = this.parseGitHubUrl(githubUrl);
    if (!parsed) {
      throw new Error(`Invalid GitHub URL: ${githubUrl}`);
    }

    return this.fetchAllIssues(parsed.owner, parsed.repo, options);
  }
}
