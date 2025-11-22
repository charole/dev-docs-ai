import { Injectable, Logger } from '@nestjs/common';
import * as puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';

export interface ChangelogEntry {
  version: string;
  date?: string;
  sourceUrl?: string; // GitHub release URL
  changes: {
    type: 'breaking' | 'added' | 'fixed' | 'changed' | 'deprecated' | 'removed';
    title: string;
    description: string;
    category?: string;
    ticketNumber?: string;
    prNumber?: string;
    prUrl?: string;
  }[];
}

@Injectable()
export class ChangelogCrawlerService {
  private readonly logger = new Logger(ChangelogCrawlerService.name);

  /**
   * AG Grid Changelog 크롤링
   * https://www.ag-grid.com/changelog/
   */
  async crawlAgGridChangelog(
    options: { maxVersions?: number } = {},
  ): Promise<ChangelogEntry[]> {
    const { maxVersions = 0 } = options; // 0 = 무제한
    this.logger.log('Crawling AG Grid changelog...');

    let browser: puppeteer.Browser | null = null;

    try {
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      const page = await browser.newPage();
      await page.setUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      );

      // AG Grid changelog 페이지 로드
      await page.goto('https://www.ag-grid.com/changelog/', {
        waitUntil: 'networkidle2',
        timeout: 60000,
      });

      // 페이지가 완전히 로드될 때까지 대기
      await page.waitForSelector('body', { timeout: 10000 });

      // 스크롤해서 더 많은 내용 로드 (lazy loading 대응)
      await this.autoScroll(page);

      const content = await page.content();
      const entries = this.parseAgGridChangelog(content);

      this.logger.log(
        `Parsed ${entries.length} versions from AG Grid changelog`,
      );

      if (maxVersions > 0) {
        return entries.slice(0, maxVersions);
      }

      return entries;
    } catch (error) {
      this.logger.error(`Failed to crawl AG Grid changelog: ${error}`);
      throw error;
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  /**
   * AG Grid changelog HTML 파싱
   */
  private parseAgGridChangelog(html: string): ChangelogEntry[] {
    const $ = cheerio.load(html);
    const entries: ChangelogEntry[] = [];

    // AG Grid changelog 구조 파싱
    // 버전별 섹션을 찾아서 파싱
    $('[class*="version"], [class*="release"], [id*="version"], h2, h3').each(
      (_, element) => {
        const $el = $(element);
        const text = $el.text().trim();

        // 버전 패턴 매칭 (예: v34.0.0, 34.0.0, Version 34.0.0)
        const versionMatch = text.match(/v?(\d+\.\d+\.\d+)/);
        if (versionMatch) {
          const version = versionMatch[1];

          // 해당 버전의 변경사항 찾기
          const changes: ChangelogEntry['changes'] = [];

          // 다음 형제 요소들에서 변경사항 추출
          let $next = $el.next();
          while ($next.length && !$next.text().match(/v?\d+\.\d+\.\d+/)) {
            const itemText = $next.text().trim();

            // 리스트 아이템인 경우
            if ($next.is('ul, ol')) {
              $next.find('li').each((_, li) => {
                const liText = $(li).text().trim();
                if (liText.length > 5) {
                  changes.push({
                    type: this.detectChangeType(liText),
                    title: liText.substring(0, 200),
                    description: liText,
                    ticketNumber: this.extractTicketNumber(liText),
                  });
                }
              });
            } else if (itemText.length > 10) {
              // 단일 텍스트 블록
              changes.push({
                type: this.detectChangeType(itemText),
                title: itemText.substring(0, 200),
                description: itemText,
              });
            }

            $next = $next.next();
          }

          if (changes.length > 0 || entries.length === 0) {
            entries.push({ version, changes });
          }
        }
      },
    );

    // 중복 제거
    const uniqueEntries = entries.reduce((acc, entry) => {
      if (!acc.find((e) => e.version === entry.version)) {
        acc.push(entry);
      }
      return acc;
    }, [] as ChangelogEntry[]);

    return uniqueEntries;
  }

  /**
   * AG Grid changelog를 Puppeteer로 크롤링
   * JIRA 기반 이슈 관리 시스템에서 데이터 추출
   */
  async fetchAgGridChangelogApi(): Promise<ChangelogEntry[]> {
    this.logger.log('Fetching AG Grid changelog via Puppeteer...');

    let browser: puppeteer.Browser | null = null;

    try {
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      const page = await browser.newPage();
      await page.setUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      );

      // AG Grid changelog 페이지 로드
      await page.goto('https://www.ag-grid.com/changelog/', {
        waitUntil: 'networkidle2',
        timeout: 60000,
      });

      // 테이블이 로드될 때까지 대기
      await page
        .waitForSelector('table, [class*="changelog"], [class*="issue"]', {
          timeout: 15000,
        })
        .catch(() => {
          this.logger.warn(
            'Changelog table selector not found, trying alternative parsing',
          );
        });

      // 더 많은 데이터 로드를 위해 스크롤
      await this.autoScroll(page);

      // 페이지에서 데이터 추출
      const entries = await page.evaluate(() => {
        const results: {
          version: string;
          issueKey: string;
          summary: string;
          issueType: string;
          moreInfo?: string;
        }[] = [];

        // AG Grid changelog는 테이블 또는 리스트 형태로 표시됨
        // 여러 가지 선택자 시도
        const rows = document.querySelectorAll(
          'tr, [class*="changelog-item"], [class*="issue-row"], .ag-row',
        );

        rows.forEach((row) => {
          const cells = row.querySelectorAll('td, [class*="cell"]');
          if (cells.length >= 3) {
            const issueKey = cells[0]?.textContent?.trim() || '';
            const summary = cells[1]?.textContent?.trim() || '';
            const version = cells[2]?.textContent?.trim() || '';
            const issueType = cells[3]?.textContent?.trim() || 'changed';
            const moreInfo = cells[4]?.textContent?.trim();

            if (issueKey && summary && version) {
              results.push({ version, issueKey, summary, issueType, moreInfo });
            }
          }
        });

        // 테이블이 아닌 경우 다른 구조 시도
        if (results.length === 0) {
          const items = document.querySelectorAll(
            '[class*="changelog"], [class*="release"]',
          );
          items.forEach((item) => {
            const versionEl = item.querySelector('[class*="version"], h2, h3');
            const summaryEl = item.querySelector(
              '[class*="summary"], [class*="description"], p',
            );

            if (versionEl && summaryEl) {
              const versionMatch =
                versionEl.textContent?.match(/v?(\d+\.\d+\.\d+)/);
              if (versionMatch) {
                results.push({
                  version: versionMatch[1],
                  issueKey: '',
                  summary: summaryEl.textContent?.trim() || '',
                  issueType: 'changed',
                });
              }
            }
          });
        }

        return results;
      });

      // 버전별로 그룹화
      const versionMap = new Map<string, ChangelogEntry>();

      for (const item of entries) {
        // 버전 정규화 (v 제거)
        const version = item.version.replace(/^v/, '');
        if (!version.match(/^\d+\.\d+/)) continue;

        if (!versionMap.has(version)) {
          versionMap.set(version, { version, changes: [] });
        }

        const entry = versionMap.get(version)!;
        entry.changes.push({
          type: this.mapAgGridIssueType(item.issueType),
          title: item.summary,
          description: item.moreInfo || item.summary,
          ticketNumber: item.issueKey || undefined,
        });
      }

      const result = Array.from(versionMap.values()).sort((a, b) =>
        this.compareVersions(b.version, a.version),
      );

      this.logger.log(
        `Parsed ${result.length} versions from AG Grid changelog`,
      );
      return result;
    } catch (error) {
      this.logger.error(`Failed to crawl AG Grid changelog: ${error}`);
      // 빈 배열 반환 (GitHub 데이터만 사용하게 됨)
      return [];
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  /**
   * AG Grid changelog API 응답 파싱 (JSON용, 백업)
   */
  private parseAgGridChangelogApi(
    data: AgGridChangelogApiResponse,
  ): ChangelogEntry[] {
    if (!Array.isArray(data)) {
      return [];
    }

    const versionMap = new Map<string, ChangelogEntry>();

    for (const item of data) {
      const version = item.fixVersion || item.version;
      if (!version) continue;

      if (!versionMap.has(version)) {
        versionMap.set(version, { version, changes: [] });
      }

      const entry = versionMap.get(version)!;
      entry.changes.push({
        type: this.mapAgGridIssueType(item.issueType || item.type),
        title: item.summary || item.title || '',
        description: item.description || item.summary || '',
        category: item.module || item.category,
        ticketNumber: item.key || item.ticketNumber,
      });
    }

    return Array.from(versionMap.values()).sort((a, b) =>
      this.compareVersions(b.version, a.version),
    );
  }

  /**
   * Highcharts Changelog 크롤링
   */
  async crawlHighchartsChangelog(): Promise<ChangelogEntry[]> {
    this.logger.log('Crawling Highcharts changelog...');

    try {
      // Highcharts changelog URL
      const response = await fetch('https://api.highcharts.com/changelog/');

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const html = await response.text();
      return this.parseHighchartsChangelog(html);
    } catch (error) {
      this.logger.error(`Failed to crawl Highcharts changelog: ${error}`);
      return [];
    }
  }

  /**
   * Highcharts changelog 파싱
   */
  private parseHighchartsChangelog(html: string): ChangelogEntry[] {
    const $ = cheerio.load(html);
    const entries: ChangelogEntry[] = [];

    // Highcharts changelog 구조에 맞게 파싱
    $('h2, h3, [class*="version"]').each((_, element) => {
      const $el = $(element);
      const text = $el.text().trim();
      const versionMatch = text.match(/v?(\d+\.\d+\.\d+)/);

      if (versionMatch) {
        const version = versionMatch[1];
        const changes: ChangelogEntry['changes'] = [];

        let $next = $el.next();
        while ($next.length && !$next.text().match(/v?\d+\.\d+\.\d+/)) {
          if ($next.is('ul, ol')) {
            $next.find('li').each((_, li) => {
              const liText = $(li).text().trim();
              if (liText.length > 5) {
                changes.push({
                  type: this.detectChangeType(liText),
                  title: liText.substring(0, 200),
                  description: liText,
                });
              }
            });
          }
          $next = $next.next();
        }

        if (changes.length > 0) {
          entries.push({ version, changes });
        }
      }
    });

    return entries;
  }

  /**
   * 자동 스크롤 (lazy loading 대응)
   */
  private async autoScroll(page: puppeteer.Page): Promise<void> {
    await page.evaluate(async () => {
      await new Promise<void>((resolve) => {
        let totalHeight = 0;
        const distance = 500;
        const maxScrolls = 20;
        let scrollCount = 0;

        const timer = setInterval(() => {
          const scrollHeight = document.body.scrollHeight;
          window.scrollBy(0, distance);
          totalHeight += distance;
          scrollCount++;

          if (totalHeight >= scrollHeight || scrollCount >= maxScrolls) {
            clearInterval(timer);
            resolve();
          }
        }, 200);
      });
    });
  }

  /**
   * 변경 타입 감지
   */
  private detectChangeType(
    text: string,
  ): 'breaking' | 'added' | 'fixed' | 'changed' | 'deprecated' | 'removed' {
    const lower = text.toLowerCase();

    if (
      lower.includes('breaking') ||
      lower.includes('break:') ||
      lower.includes('removed api')
    ) {
      return 'breaking';
    }
    if (lower.includes('deprecated') || lower.includes('deprecate')) {
      return 'deprecated';
    }
    if (lower.includes('removed') || lower.includes('delete')) {
      return 'removed';
    }
    if (
      lower.includes('fix') ||
      lower.includes('bug') ||
      lower.includes('resolved')
    ) {
      return 'fixed';
    }
    if (
      lower.includes('add') ||
      lower.includes('new') ||
      lower.includes('feature') ||
      lower.includes('implement')
    ) {
      return 'added';
    }

    return 'changed';
  }

  /**
   * 티켓 번호 추출
   */
  private extractTicketNumber(text: string): string | undefined {
    // AG Grid 티켓 패턴: AG-1234
    const agMatch = text.match(/AG-\d+/i);
    if (agMatch) return agMatch[0];

    // GitHub issue 패턴: #1234
    const ghMatch = text.match(/#(\d+)/);
    if (ghMatch) return ghMatch[1];

    return undefined;
  }

  /**
   * AG Grid issue type 매핑
   */
  private mapAgGridIssueType(
    issueType: string,
  ): 'breaking' | 'added' | 'fixed' | 'changed' | 'deprecated' | 'removed' {
    const lower = (issueType || '').toLowerCase();

    if (lower.includes('break')) return 'breaking';
    if (lower.includes('deprecat')) return 'deprecated';
    if (lower.includes('remove')) return 'removed';
    if (lower.includes('bug') || lower.includes('fix')) return 'fixed';
    if (
      lower.includes('feature') ||
      lower.includes('new') ||
      lower.includes('add')
    )
      return 'added';

    return 'changed';
  }

  /**
   * 버전 비교
   */
  private compareVersions(a: string, b: string): number {
    const partsA = a.split('.').map(Number);
    const partsB = b.split('.').map(Number);

    for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
      const partA = partsA[i] || 0;
      const partB = partsB[i] || 0;
      if (partA !== partB) return partA - partB;
    }
    return 0;
  }
}

// AG Grid API 응답 타입
interface AgGridChangelogApiResponse
  extends Array<{
    fixVersion?: string;
    version?: string;
    issueType?: string;
    type?: string;
    summary?: string;
    title?: string;
    description?: string;
    module?: string;
    category?: string;
    key?: string;
    ticketNumber?: string;
  }> {}
