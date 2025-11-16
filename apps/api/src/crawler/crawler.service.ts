import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as cheerio from 'cheerio';
import puppeteer, { Browser } from 'puppeteer';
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
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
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

  async getLibrary(id: string): Promise<Library | null> {
    return this.libraryRepository.findOne({ where: { id } });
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

  async startCrawlJob(libraryId: string): Promise<CrawlJob> {
    const library = await this.libraryRepository.findOne({
      where: { id: libraryId },
    });
    if (!library) {
      throw new Error(`Library not found: ${libraryId}`);
    }

    const job = this.crawlJobRepository.create({
      libraryId,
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
      const crawlConfig = library.crawlConfig;

      if (!crawlConfig) {
        throw new Error('No crawl config found for library');
      }

      const urlsToCrawl = await this.discoverUrls(
        browser,
        crawlConfig.baseUrl,
        crawlConfig.patterns,
        crawlConfig.excludePatterns,
      );

      await this.crawlJobRepository.update(jobId, {
        totalPages: urlsToCrawl.length,
      });

      const crawledUrls: string[] = [];
      const failedUrls: { url: string; error: string }[] = [];

      for (const url of urlsToCrawl) {
        try {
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

          // Rate limiting
          await this.delay(1000);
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
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      await this.crawlJobRepository.update(jobId, {
        status: 'failed',
        errorMessage,
        completedAt: new Date(),
      });
    }
  }

  private async discoverUrls(
    browser: Browser,
    baseUrl: string,
    patterns: string[],
    excludePatterns?: string[],
  ): Promise<string[]> {
    const page = await browser.newPage();
    const discoveredUrls = new Set<string>();
    const visited = new Set<string>();
    const queue = [baseUrl];

    try {
      while (queue.length > 0 && discoveredUrls.size < 500) {
        const url = queue.shift()!;
        if (visited.has(url)) continue;
        visited.add(url);

        try {
          await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
          const links = await page.$$eval('a[href]', (anchors) =>
            anchors
              .map((a) => a.href)
              .filter((href) => href.startsWith('http')),
          );

          for (const link of links) {
            const normalizedLink = this.normalizeUrl(link);

            // Check if link matches patterns
            const matchesPattern = patterns.some((pattern) => {
              const regex = new RegExp(pattern);
              return regex.test(normalizedLink);
            });

            // Check if link should be excluded
            const shouldExclude = excludePatterns?.some((pattern) => {
              const regex = new RegExp(pattern);
              return regex.test(normalizedLink);
            });

            if (
              matchesPattern &&
              !shouldExclude &&
              !visited.has(normalizedLink)
            ) {
              discoveredUrls.add(normalizedLink);
              queue.push(normalizedLink);
            }
          }
        } catch {
          this.logger.warn(`Failed to discover URLs from ${url}`);
        }
      }
    } finally {
      await page.close();
    }

    return Array.from(discoveredUrls);
  }

  private async crawlPage(
    browser: Browser,
    url: string,
    _libraryName: string,
  ): Promise<CrawlResult> {
    const page = await browser.newPage();

    try {
      await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });

      const html = await page.content();
      const $ = cheerio.load(html);

      // Remove unnecessary elements
      $(
        'script, style, nav, footer, header, aside, .sidebar, .navigation, .ads, .cookie-banner',
      ).remove();

      // Extract title
      const title =
        $('h1').first().text().trim() ||
        $('title').text().trim() ||
        url.split('/').pop() ||
        'Untitled';

      // Extract main content
      const mainContent = $(
        'main, article, .content, .documentation, [role="main"]',
      ).first();
      const content = mainContent.length
        ? mainContent.text()
        : $('body').text();
      const cleanContent = this.cleanText(content);

      // Extract breadcrumb
      const breadcrumb = $(
        '.breadcrumb, .breadcrumbs, nav[aria-label="Breadcrumb"]',
      )
        .find('a, span')
        .map((_, el) => $(el).text().trim())
        .get()
        .filter(Boolean);

      // Count code examples
      const codeExamples = $('pre code, .code-block, .highlight').length;

      // Determine document type
      const documentType = this.detectDocumentType(url, cleanContent);

      return {
        url,
        title,
        content: cleanContent,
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

  private detectDocumentType(url: string, content: string): DocumentType {
    const urlLower = url.toLowerCase();
    const contentLower = content.toLowerCase();

    if (urlLower.includes('/api/') || urlLower.includes('/reference/')) {
      return 'api-reference';
    }
    if (
      urlLower.includes('/tutorial') ||
      urlLower.includes('/getting-started')
    ) {
      return 'tutorial';
    }
    if (urlLower.includes('/example') || urlLower.includes('/demo')) {
      return 'example';
    }
    if (urlLower.includes('/changelog') || urlLower.includes('/release')) {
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
      contentLower.includes('common issues')
    ) {
      return 'troubleshooting';
    }
    if (urlLower.includes('/best-practice') || urlLower.includes('/tips')) {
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
      parsed.search = '';
      return parsed.href.replace(/\/$/, '');
    } catch {
      return url;
    }
  }

  private cleanText(text: string): string {
    return text
      .replace(/\s+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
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
        crawlConfig: {
          baseUrl: 'https://www.ag-grid.com/react-data-grid/',
          patterns: [
            'ag-grid\\.com/react-data-grid/',
            'ag-grid\\.com/angular-data-grid/',
            'ag-grid\\.com/vue-data-grid/',
            'ag-grid\\.com/javascript-data-grid/',
          ],
          excludePatterns: ['/blog/', '/license/', '/pricing/'],
          maxDepth: 3,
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
        crawlConfig: {
          baseUrl: 'https://www.highcharts.com/docs/',
          patterns: ['highcharts\\.com/docs/', 'api\\.highcharts\\.com/'],
          excludePatterns: ['/blog/', '/pricing/', '/support/'],
          maxDepth: 3,
        },
        isActive: true,
      },
    ];

    const savedLibraries: Library[] = [];

    for (const libData of libraries) {
      let library = await this.libraryRepository.findOne({
        where: { name: libData.name },
      });
      if (!library) {
        library = this.libraryRepository.create(libData);
        library = await this.libraryRepository.save(library);
      }
      savedLibraries.push(library);
    }

    return savedLibraries;
  }
}
