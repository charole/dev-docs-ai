import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as cheerio from 'cheerio';
import puppeteer, { Browser, Page } from 'puppeteer';
import type { AnyNode } from 'domhandler';
import {
  Library,
  Document,
  CrawlJob,
  DocumentType,
  FrameworkType,
} from '../database/entities';

interface CrawlResult {
  url: string;
  title: string;
  content: string;
  rawHtml: string;
  documentType: DocumentType;
  metadata: {
    breadcrumb?: string[];
    section?: string;
    codeExamples?: number;
  };
}

interface CrawlConfig {
  baseUrl: string;
  patterns: string[];
  excludePatterns?: string[];
  maxDepth?: number;
  maxPages?: number;
  sitemapUrl?: string;
}

@Injectable()
export class CrawlerService {
  private readonly logger = new Logger(CrawlerService.name);
  private browser: Browser | null = null;

  constructor(
    @InjectRepository(Library)
    private libraryRepository: Repository<Library>,
    @InjectRepository(Document)
    private documentRepository: Repository<Document>,
    @InjectRepository(CrawlJob)
    private crawlJobRepository: Repository<CrawlJob>,
  ) {}

  async initBrowser(): Promise<Browser> {
    if (!this.browser) {
      this.browser = await puppeteer.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--disable-gpu',
        ],
      });
    }
    return this.browser;
  }

  async closeBrowser(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async getAllLibraries(): Promise<Library[]> {
    return this.libraryRepository.find({ where: { isActive: true } });
  }

  async getLibrary(idOrName: string): Promise<Library | null> {
    // UUID 형식인지 확인
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrName,
      );

    if (isUuid) {
      return this.libraryRepository.findOne({ where: { id: idOrName } });
    }

    // name으로 검색
    return this.libraryRepository.findOne({ where: { name: idOrName } });
  }

  async createLibrary(data: Partial<Library>): Promise<Library> {
    const library = this.libraryRepository.create(data);
    return this.libraryRepository.save(library);
  }

  async updateLibrary(
    id: string,
    data: Partial<Library>,
  ): Promise<Library | null> {
    await this.libraryRepository.update(id, data);
    return this.libraryRepository.findOne({ where: { id } });
  }

  async startCrawlJob(libraryIdOrName: string): Promise<CrawlJob> {
    // name 또는 id로 라이브러리 찾기
    const library = await this.getLibrary(libraryIdOrName);
    if (!library) {
      throw new Error(`Library not found: ${libraryIdOrName}`);
    }

    const job = this.crawlJobRepository.create({
      libraryId: library.id,
      status: 'pending',
      crawledUrls: [],
      failedUrls: [],
    });
    const savedJob = await this.crawlJobRepository.save(job);

    // Start crawling in background
    this.executeCrawlJob(savedJob.id, library).catch((error) => {
      this.logger.error(`Crawl job failed: ${error.message}`, error.stack);
    });

    return savedJob;
  }

  async getCrawlJob(jobId: string): Promise<CrawlJob | null> {
    return this.crawlJobRepository.findOne({
      where: { id: jobId },
      relations: ['library'],
    });
  }

  async getCrawlJobs(libraryId?: string): Promise<CrawlJob[]> {
    const where = libraryId ? { libraryId } : {};
    return this.crawlJobRepository.find({
      where,
      order: { createdAt: 'DESC' },
      relations: ['library'],
    });
  }

  private async executeCrawlJob(
    jobId: string,
    library: Library,
  ): Promise<void> {
    const job = await this.crawlJobRepository.findOne({ where: { id: jobId } });
    if (!job) return;

    try {
      await this.crawlJobRepository.update(jobId, {
        status: 'running',
        startedAt: new Date(),
      });

      const browser = await this.initBrowser();
      const crawlConfig = library.crawlConfig as CrawlConfig;

      if (!crawlConfig) {
        throw new Error('No crawl config found for library');
      }

      this.logger.log(`Starting URL discovery for ${library.name}...`);

      // 1. 사이트맵에서 URL 수집
      let urlsToCrawl: string[] = [];

      if (crawlConfig.sitemapUrl) {
        const sitemapUrls = await this.fetchSitemapUrls(crawlConfig.sitemapUrl);
        urlsToCrawl.push(...sitemapUrls);
        this.logger.log(`Found ${sitemapUrls.length} URLs from sitemap`);
      }

      // 2. 네비게이션 및 재귀 탐색으로 URL 수집
      const discoveredUrls = await this.discoverUrlsAdvanced(
        browser,
        crawlConfig,
        library.name,
      );
      urlsToCrawl.push(...discoveredUrls);

      // 중복 제거 및 필터링
      urlsToCrawl = this.filterAndDeduplicateUrls(
        urlsToCrawl,
        crawlConfig.patterns,
        crawlConfig.excludePatterns,
      );

      this.logger.log(`Total URLs to crawl: ${urlsToCrawl.length}`);

      await this.crawlJobRepository.update(jobId, {
        totalPages: urlsToCrawl.length,
      });

      const crawledUrls: string[] = [];
      const failedUrls: { url: string; error: string }[] = [];

      for (let i = 0; i < urlsToCrawl.length; i++) {
        const url = urlsToCrawl[i];
        try {
          this.logger.log(`Crawling [${i + 1}/${urlsToCrawl.length}]: ${url}`);

          const result = await this.crawlPage(browser, url, library.name);

          // Save or update document
          let document = await this.documentRepository.findOne({
            where: { url },
          });
          if (document) {
            await this.documentRepository.update(document.id, {
              ...result,
              libraryId: library.id,
              isVectorized: false,
            });
          } else {
            document = this.documentRepository.create({
              ...result,
              libraryId: library.id,
              isVectorized: false,
            });
            await this.documentRepository.save(document);
          }

          crawledUrls.push(url);

          await this.crawlJobRepository.update(jobId, {
            crawledPages: crawledUrls.length,
            crawledUrls,
          });

          // Rate limiting - 서버 부하 방지
          await this.delay(800);
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : 'Unknown error';
          failedUrls.push({ url, error: errorMessage });
          this.logger.warn(`Failed to crawl ${url}: ${errorMessage}`);

          await this.crawlJobRepository.update(jobId, {
            failedPages: failedUrls.length,
            failedUrls,
          });
        }
      }

      await this.crawlJobRepository.update(jobId, {
        status: 'completed',
        completedAt: new Date(),
        crawledUrls,
        failedUrls,
      });

      this.logger.log(
        `Crawl job completed: ${crawledUrls.length} pages crawled, ${failedUrls.length} failed`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      await this.crawlJobRepository.update(jobId, {
        status: 'failed',
        errorMessage,
        completedAt: new Date(),
      });
      this.logger.error(`Crawl job failed: ${errorMessage}`);
    }
  }

  /**
   * sitemap.xml에서 URL 목록 가져오기
   */
  private async fetchSitemapUrls(sitemapUrl: string): Promise<string[]> {
    try {
      const response = await fetch(sitemapUrl);
      const text = await response.text();
      const $ = cheerio.load(text, { xmlMode: true });

      const urls: string[] = [];
      $('url > loc').each((_, el) => {
        const url = $(el).text().trim();
        if (url) urls.push(url);
      });

      // 중첩 사이트맵 URL 수집
      const nestedSitemapUrls: string[] = [];
      $('sitemap > loc').each((_, el) => {
        const nestedUrl = $(el).text().trim();
        if (nestedUrl) nestedSitemapUrls.push(nestedUrl);
      });

      // 중첩 사이트맵 처리
      for (const nestedSitemapUrl of nestedSitemapUrls) {
        const nestedUrls = await this.fetchSitemapUrls(nestedSitemapUrl);
        urls.push(...nestedUrls);
      }

      return urls;
    } catch {
      this.logger.warn(`Failed to fetch sitemap: ${sitemapUrl}`);
      return [];
    }
  }

  /**
   * 고급 URL 탐색 - 네비게이션 메뉴 + 재귀 탐색
   */
  private async discoverUrlsAdvanced(
    browser: Browser,
    config: CrawlConfig,
    libraryName: string,
  ): Promise<string[]> {
    const page = await browser.newPage();
    const discoveredUrls = new Set<string>();
    const visited = new Set<string>();
    const queue: { url: string; depth: number }[] = [
      { url: config.baseUrl, depth: 0 },
    ];

    const maxDepth = config.maxDepth ?? 5;
    const maxPages = config.maxPages ?? 1000;

    // User agent 설정
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    );

    try {
      // 먼저 메인 페이지에서 네비게이션 메뉴 URL 추출
      this.logger.log('Extracting navigation menu URLs...');
      await page.goto(config.baseUrl, {
        waitUntil: 'networkidle2',
        timeout: 60000,
      });

      const navUrls = await this.extractNavigationUrls(page, libraryName);
      for (const url of navUrls) {
        const normalized = this.normalizeUrl(url);
        if (!visited.has(normalized)) {
          discoveredUrls.add(normalized);
          queue.push({ url: normalized, depth: 1 });
        }
      }
      this.logger.log(`Found ${navUrls.length} URLs from navigation`);

      // BFS로 페이지 탐색
      while (queue.length > 0 && discoveredUrls.size < maxPages) {
        const item = queue.shift();
        if (!item) break;

        const { url, depth } = item;
        if (visited.has(url) || depth > maxDepth) continue;
        visited.add(url);

        try {
          await page.goto(url, {
            waitUntil: 'domcontentloaded',
            timeout: 30000,
          });

          // 페이지 내 링크 추출
          const links = await page.$$eval('a[href]', (anchors) =>
            anchors
              .map((a) => a.href)
              .filter((href) => href.startsWith('http') && !href.includes('#')),
          );

          for (const link of links) {
            const normalizedLink = this.normalizeUrl(link);

            if (
              !visited.has(normalizedLink) &&
              !discoveredUrls.has(normalizedLink)
            ) {
              // URL 패턴 매칭 확인
              const matchesPattern = config.patterns.some((pattern) => {
                const regex = new RegExp(pattern);
                return regex.test(normalizedLink);
              });

              const shouldExclude = config.excludePatterns?.some((pattern) => {
                const regex = new RegExp(pattern);
                return regex.test(normalizedLink);
              });

              if (matchesPattern && !shouldExclude) {
                discoveredUrls.add(normalizedLink);
                if (depth < maxDepth) {
                  queue.push({ url: normalizedLink, depth: depth + 1 });
                }
              }
            }
          }

          // 너무 빠른 요청 방지
          await this.delay(300);
        } catch {
          this.logger.debug(`Failed to discover URLs from ${url}`);
        }
      }
    } finally {
      await page.close();
    }

    return Array.from(discoveredUrls);
  }

  /**
   * 네비게이션 메뉴에서 URL 추출 (AG Grid, Highcharts 등 문서 사이트용)
   */
  private async extractNavigationUrls(
    page: Page,
    libraryName: string,
  ): Promise<string[]> {
    const urls: string[] = [];

    try {
      // AG Grid 문서의 사이드바 네비게이션
      if (libraryName === 'ag-grid') {
        const agGridUrls = await page.$$eval(
          'nav a, .sidebar a, [class*="menu"] a, [class*="nav"] a',
          (anchors) =>
            anchors
              .map((a) => a.href)
              .filter(
                (href) =>
                  href.includes('ag-grid.com') &&
                  (href.includes('-data-grid') || href.includes('/docs')),
              ),
        );
        urls.push(...agGridUrls);
      }

      // Highcharts 문서
      if (libraryName === 'highcharts') {
        const highchartsUrls = await page.$$eval(
          'nav a, .sidebar a, [class*="menu"] a',
          (anchors) =>
            anchors
              .map((a) => a.href)
              .filter(
                (href) =>
                  href.includes('highcharts.com') &&
                  (href.includes('/docs') || href.includes('/api')),
              ),
        );
        urls.push(...highchartsUrls);
      }

      // 일반적인 문서 사이트의 네비게이션 링크
      const generalNavUrls = await page.$$eval(
        'aside a, .toc a, .table-of-contents a, [role="navigation"] a',
        (anchors) =>
          anchors.map((a) => a.href).filter((href) => href.startsWith('http')),
      );
      urls.push(...generalNavUrls);
    } catch {
      this.logger.debug('Failed to extract navigation URLs');
    }

    return [...new Set(urls)];
  }

  /**
   * URL 중복 제거 및 필터링
   */
  private filterAndDeduplicateUrls(
    urls: string[],
    patterns: string[],
    excludePatterns?: string[],
  ): string[] {
    const uniqueUrls = new Set<string>();

    for (const url of urls) {
      const normalized = this.normalizeUrl(url);

      // 패턴 매칭 확인
      const matchesPattern = patterns.some((pattern) => {
        const regex = new RegExp(pattern);
        return regex.test(normalized);
      });

      // 제외 패턴 확인
      const shouldExclude = excludePatterns?.some((pattern) => {
        const regex = new RegExp(pattern);
        return regex.test(normalized);
      });

      if (matchesPattern && !shouldExclude) {
        uniqueUrls.add(normalized);
      }
    }

    return Array.from(uniqueUrls);
  }

  private async crawlPage(
    browser: Browser,
    url: string,
    libraryName: string,
  ): Promise<CrawlResult> {
    const page = await browser.newPage();

    // User agent 설정
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    );

    try {
      await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });

      // JS 렌더링 대기
      await this.delay(1000);

      const html = await page.content();
      const $ = cheerio.load(html);

      // 불필요한 요소 제거
      $(
        'script, style, nav, footer, header, .sidebar, .navigation, .ads, .cookie-banner, .feedback, .edit-page, noscript',
      ).remove();

      // 라이브러리별 콘텐츠 추출 최적화
      let title = '';
      let content = '';

      if (libraryName === 'ag-grid') {
        // AG Grid 문서 구조에 맞춤
        title =
          $('h1').first().text().trim() ||
          $('article h1').first().text().trim() ||
          $('title').text().split('|')[0]?.trim() ||
          'Untitled';

        // 메인 콘텐츠 영역
        const mainContent = $(
          'article, .doc-content, [class*="documentation"], main',
        ).first();
        content = mainContent.length
          ? this.extractStructuredContent(mainContent, $)
          : this.extractStructuredContent($('body'), $);
      } else if (libraryName === 'highcharts') {
        // Highcharts 문서 구조
        title =
          $('h1').first().text().trim() ||
          $('.doc-title').text().trim() ||
          $('title').text().split('|')[0]?.trim() ||
          'Untitled';

        const mainContent = $(
          '.doc-content, article, main, .documentation',
        ).first();
        content = mainContent.length
          ? this.extractStructuredContent(mainContent, $)
          : this.extractStructuredContent($('body'), $);
      } else {
        // 일반 문서
        title =
          $('h1').first().text().trim() ||
          $('title').text().trim() ||
          url.split('/').pop() ||
          'Untitled';

        const mainContent = $(
          'main, article, .content, .documentation, [role="main"]',
        ).first();
        content = mainContent.length
          ? this.extractStructuredContent(mainContent, $)
          : this.extractStructuredContent($('body'), $);
      }

      // 브레드크럼 추출
      const breadcrumb = $(
        '.breadcrumb, .breadcrumbs, nav[aria-label="Breadcrumb"]',
      )
        .find('a, span')
        .map((_, el) => $(el).text().trim())
        .get()
        .filter(Boolean);

      // 코드 예시 개수
      const codeExamples = $(
        'pre code, .code-block, .highlight, [class*="code"]',
      ).length;

      // 문서 타입 감지
      const documentType = this.detectDocumentType(url, content);

      return {
        url,
        title,
        content,
        rawHtml: html,
        documentType,
        metadata: {
          breadcrumb: breadcrumb.length ? breadcrumb : undefined,
          section: breadcrumb[0],
          codeExamples,
        },
      };
    } finally {
      await page.close();
    }
  }

  /**
   * 구조화된 콘텐츠 추출 (헤딩, 코드 블록 보존)
   */
  private extractStructuredContent(
    element: cheerio.Cheerio<AnyNode>,
    $: cheerio.CheerioAPI,
  ): string {
    const parts: string[] = [];

    // 헤딩 추출
    element.find('h1, h2, h3, h4, h5, h6').each((_, el) => {
      const level = el.tagName.charAt(1);
      const text = $(el).text().trim();
      if (text) {
        parts.push(`${'#'.repeat(parseInt(level))} ${text}\n`);
      }
    });

    // 단락 추출
    element.find('p').each((_, el) => {
      const text = $(el).text().trim();
      if (text && text.length > 10) {
        parts.push(`${text}\n`);
      }
    });

    // 코드 블록 추출
    element.find('pre code, .highlight, [class*="code"]').each((_, el) => {
      const code = $(el).text().trim();
      if (code) {
        parts.push(`\`\`\`\n${code}\n\`\`\`\n`);
      }
    });

    // 리스트 추출
    element.find('ul li, ol li').each((_, el) => {
      const text = $(el).text().trim();
      if (text) {
        parts.push(`- ${text}\n`);
      }
    });

    // 테이블 데이터 추출
    element.find('table').each((_, table) => {
      const rows: string[] = [];
      $(table)
        .find('tr')
        .each((_, row) => {
          const cells = $(row)
            .find('th, td')
            .map((_, cell) => $(cell).text().trim())
            .get();
          if (cells.length > 0) {
            rows.push(cells.join(' | '));
          }
        });
      if (rows.length > 0) {
        parts.push(rows.join('\n') + '\n');
      }
    });

    const structured = parts.join('\n');
    return this.cleanText(structured) || element.text().trim();
  }

  private detectDocumentType(url: string, content: string): DocumentType {
    const urlLower = url.toLowerCase();
    const contentLower = content.toLowerCase();

    if (urlLower.includes('/api/') || urlLower.includes('/reference/')) {
      return 'api-reference';
    }
    if (
      urlLower.includes('/tutorial') ||
      urlLower.includes('/getting-started') ||
      urlLower.includes('/quick-start')
    ) {
      return 'tutorial';
    }
    if (
      urlLower.includes('/example') ||
      urlLower.includes('/demo') ||
      urlLower.includes('/sample')
    ) {
      return 'example';
    }
    if (
      urlLower.includes('/changelog') ||
      urlLower.includes('/release') ||
      urlLower.includes('/whats-new')
    ) {
      return 'changelog';
    }
    if (urlLower.includes('/migration') || urlLower.includes('/upgrade')) {
      return 'migration';
    }
    if (urlLower.includes('/faq')) {
      return 'faq';
    }
    if (
      urlLower.includes('/troubleshoot') ||
      contentLower.includes('common issues') ||
      contentLower.includes('known issues')
    ) {
      return 'troubleshooting';
    }
    if (
      urlLower.includes('/best-practice') ||
      urlLower.includes('/tips') ||
      urlLower.includes('/performance')
    ) {
      return 'best-practice';
    }
    if (urlLower.includes('/guide') || urlLower.includes('/docs')) {
      return 'guide';
    }

    return 'other';
  }

  private normalizeUrl(url: string): string {
    try {
      const parsed = new URL(url);
      parsed.hash = '';
      // 일부 쿼리 파라미터만 유지 (버전 등)
      const allowedParams = ['version', 'v', 'framework'];
      const newParams = new URLSearchParams();
      allowedParams.forEach((param) => {
        const value = parsed.searchParams.get(param);
        if (value) newParams.set(param, value);
      });
      parsed.search = newParams.toString() ? `?${newParams.toString()}` : '';
      return parsed.href.replace(/\/$/, '');
    } catch {
      return url;
    }
  }

  private cleanText(text: string): string {
    return text
      .replace(/\s+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\t+/g, ' ')
      .trim();
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Seed initial libraries
  async seedLibraries(): Promise<Library[]> {
    const libraries = [
      {
        name: 'ag-grid',
        displayName: 'AG Grid',
        description:
          'The best JavaScript Data Grid in the world. High-performance, feature-rich, and fully customizable.',
        officialUrl: 'https://www.ag-grid.com',
        docsUrl: 'https://www.ag-grid.com/react-data-grid/',
        githubUrl: 'https://github.com/ag-grid/ag-grid',
        npmPackage: 'ag-grid-react',
        latestVersion: '34.3.0',
        supportedFrameworks: [
          'react',
          'vue',
          'angular',
          'vanilla',
        ] as FrameworkType[],
        logoUrl: 'https://www.ag-grid.com/images/ag-grid-logo.png',
        changelogSource: 'website' as const,
        changelogUrl: 'https://www.ag-grid.com/changelog/',
        crawlConfig: {
          baseUrl: 'https://www.ag-grid.com/react-data-grid/',
          sitemapUrl: 'https://www.ag-grid.com/sitemap.xml',
          patterns: [
            'ag-grid\\.com/react-data-grid/',
            'ag-grid\\.com/angular-data-grid/',
            'ag-grid\\.com/vue-data-grid/',
            'ag-grid\\.com/javascript-data-grid/',
          ],
          excludePatterns: [
            '/blog/',
            '/license/',
            '/pricing/',
            '/videos/',
            '/example-runner/',
            '/plunkr/',
            '\\.pdf$',
            '\\.zip$',
          ],
          maxDepth: 5,
          maxPages: 2000,
        },
        isActive: true,
      },
      {
        name: 'highcharts',
        displayName: 'Highcharts',
        description:
          'Powerful data visualization library for real-world apps. Fast, flexible, and trusted by major companies.',
        officialUrl: 'https://www.highcharts.com',
        docsUrl: 'https://www.highcharts.com/docs/',
        githubUrl: 'https://github.com/highcharts/highcharts',
        npmPackage: 'highcharts',
        latestVersion: '11.4.0',
        supportedFrameworks: [
          'react',
          'vue',
          'angular',
          'vanilla',
        ] as FrameworkType[],
        logoUrl: 'https://www.highcharts.com/media/logo.svg',
        changelogSource: 'github' as const,
        changelogUrl: 'https://github.com/highcharts/highcharts/releases',
        crawlConfig: {
          baseUrl: 'https://www.highcharts.com/docs/',
          sitemapUrl: 'https://www.highcharts.com/sitemap.xml',
          patterns: ['highcharts\\.com/docs/', 'api\\.highcharts\\.com/'],
          excludePatterns: [
            '/blog/',
            '/pricing/',
            '/support/',
            '/demo/',
            '\\.pdf$',
          ],
          maxDepth: 5,
          maxPages: 1500,
        },
        isActive: true,
      },
      {
        name: 'trpc',
        displayName: 'tRPC',
        description:
          'End-to-end typesafe APIs made easy. Build full-stack TypeScript applications with type safety from backend to frontend.',
        officialUrl: 'https://trpc.io',
        docsUrl: 'https://trpc.io/docs/',
        githubUrl: 'https://github.com/trpc/trpc',
        npmPackage: '@trpc/server',
        latestVersion: '11.0.0',
        supportedFrameworks: ['react', 'vanilla'] as FrameworkType[],
        logoUrl: 'https://trpc.io/img/logo.svg',
        changelogSource: 'github' as const,
        changelogUrl: 'https://github.com/trpc/trpc/releases',
        crawlConfig: {
          baseUrl: 'https://trpc.io/docs/',
          sitemapUrl: 'https://trpc.io/sitemap.xml',
          patterns: ['trpc\\.io/docs/'],
          excludePatterns: ['/blog/', '\\.pdf$', '/sponsor/', '/awesome-trpc/'],
          maxDepth: 5,
          maxPages: 500,
        },
        isActive: true,
      },
      {
        name: 'tanstack-query',
        displayName: 'TanStack Query (React Query)',
        description:
          'Powerful asynchronous state management for TS/JS, React, Solid, Vue, Svelte and Angular. Fetch, cache and update data with ease.',
        officialUrl: 'https://tanstack.com/query',
        docsUrl: 'https://tanstack.com/query/latest/docs/',
        githubUrl: 'https://github.com/TanStack/query',
        npmPackage: '@tanstack/react-query',
        latestVersion: '5.62.0',
        supportedFrameworks: [
          'react',
          'vue',
          'angular',
          'vanilla',
        ] as FrameworkType[],
        logoUrl:
          'https://tanstack.com/_build/assets/logo-color-600w-Bx4vtR8J.png',
        changelogSource: 'github' as const,
        changelogUrl: 'https://github.com/TanStack/query/releases',
        crawlConfig: {
          baseUrl: 'https://tanstack.com/query/latest/docs/',
          sitemapUrl: 'https://tanstack.com/sitemap.xml',
          patterns: ['tanstack\\.com/query/'],
          excludePatterns: ['/blog/', '\\.pdf$', '/sponsor/', '/v4/', '/v3/'],
          maxDepth: 5,
          maxPages: 800,
        },
        isActive: true,
      },
    ];

    const savedLibraries: Library[] = [];

    for (const libData of libraries) {
      let library = await this.libraryRepository.findOne({
        where: { name: libData.name },
      });
      if (library) {
        // 기존 라이브러리 업데이트
        await this.libraryRepository.update(library.id, libData);
        library = await this.libraryRepository.findOne({
          where: { id: library.id },
        });
      } else {
        library = this.libraryRepository.create(libData);
        library = await this.libraryRepository.save(library);
      }
      if (library) savedLibraries.push(library);
    }

    return savedLibraries;
  }

  // 문서 통계 조회
  async getDocumentStats(libraryId?: string): Promise<{
    total: number;
    vectorized: number;
    byType: Record<string, number>;
  }> {
    const where = libraryId ? { libraryId } : {};

    const total = await this.documentRepository.count({ where });
    const vectorized = await this.documentRepository.count({
      where: { ...where, isVectorized: true },
    });

    const byTypeRaw = await this.documentRepository
      .createQueryBuilder('doc')
      .select('doc.documentType', 'type')
      .addSelect('COUNT(*)', 'count')
      .where(libraryId ? 'doc.libraryId = :libraryId' : '1=1', { libraryId })
      .groupBy('doc.documentType')
      .getRawMany();

    const byType: Record<string, number> = {};
    byTypeRaw.forEach((row: { type: string; count: string }) => {
      byType[row.type] = parseInt(row.count);
    });

    return { total, vectorized, byType };
  }
}
