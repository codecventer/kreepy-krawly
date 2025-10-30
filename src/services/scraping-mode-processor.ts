import { Logger } from "../utils/logger";
import { RateLimiter } from "./rate-limiter";
import { CONSTANTS } from "../utils/constants";
import { PageProcessor } from "./page-processor";
import { ProgressManager } from "./progress-manager";
import { MetricsCollector } from "./metrics-collector";
import { SiteConfig, PageNames, ScraperConfig } from "../types/interfaces";

/**
 * Handles different scraping modes (alphabet and standard) with concurrent processing
 * @description Manages alphabet mode (a-z iteration) and standard mode (sequential pages)
 * scraping with configurable concurrency limits and adaptive rate limiting
 */
export class ScrapingModeProcessor {
  constructor(
    private pageProcessor: PageProcessor,
    private metricsCollector: MetricsCollector,
    private rateLimiter: RateLimiter,
    private progressManager: ProgressManager,
    private config: ScraperConfig
  ) {}

  /**
   * Builds URL from template with letter and page number replacements
   * @param {string} urlTemplate - URL template with * (page) and ** (letter) placeholders
   * @param {string} [letter] - Letter to replace ** with (optional)
   * @param {number} [page] - Page number to replace * with (optional)
   * @returns {string} Final URL with replacements applied
   * @description Replaces ** with letter and * with page number in URL template.
   * Only replaces placeholders when corresponding parameters are provided.
   */
  buildUrl(urlTemplate: string, letter?: string, page?: number): string {
    let url = urlTemplate;
    if (letter && url.includes("**")) {
      url = url.replace("**", letter);
    }
    if (page && url.includes("*")) {
      url = url.replace("*", page.toString());
    }
    return url;
  }

  /**
   * Processes scraping in alphabet mode with concurrent processing
   * @param {SiteConfig} config - Site configuration
   * @param {number} startPage - Starting page number for each letter
   * @param {number} endPage - Ending page number for each letter
   * @param {PageNames[]} allPages - Array to collect results
   * @param {string[]} failedPages - Array to collect failed page identifiers
   * @param {() => boolean} gracefulShutdown - Function to check shutdown status
   * @returns {Promise<void>}
   * @throws {Error} When concurrent processing fails
   * @description Iterates through letters a-z with concurrent page processing and adaptive rate limiting
   */
  async processAlphabetMode(
    config: SiteConfig,
    startPage: number,
    endPage: number,
    allPages: PageNames[],
    failedPages: string[],
    gracefulShutdown: () => boolean
  ): Promise<void> {
    const startCharCode =
      config.startLetter?.charCodeAt(0) || "a".charCodeAt(0);
    const endCharCode = config.endLetter?.charCodeAt(0) || "z".charCodeAt(0);
    const maxConcurrency = this.config.maxConcurrency;

    for (let charCode = startCharCode; charCode <= endCharCode; charCode++) {
      const letter = String.fromCharCode(charCode);
      const hasEndPage =
        config.endPage && config.endPage.toString().trim() !== "";

      const promises: Promise<void>[] = [];
      let activeTasks = 0;
      let currentPage = startPage;
      const activePages = new Set<string>();

      const processPage = async (page: number): Promise<void> => {
        const pageId = `${letter}/${page}`;
        activePages.add(pageId);

        const progress = this.metricsCollector.getProgress(config.baseUrl);
        Logger.info(
          `[${config.baseUrl}] Processing pages: [${Array.from(activePages)
            .sort()
            .join(", ")}] (${progress.percentage}% complete, ETA: ${
            progress.eta
          })`
        );

        this.metricsCollector.startPageTimer(pageId);
        const url = this.buildUrl(config.url, letter, page);
        const success = await this.pageProcessor.scrapePage(
          url,
          config,
          charCode - CONSTANTS.ASCII_LOWERCASE_A_OFFSET,
          allPages,
          pageId
        );

        activePages.delete(pageId);
        if (success) {
          this.metricsCollector.recordPageSuccess(config.baseUrl, pageId);
          Logger.success(`[${config.baseUrl}] ✅ Page ${pageId} completed`);
        } else {
          this.metricsCollector.recordPageFailure(config.baseUrl, pageId);
        }

        const responseTime = this.metricsCollector.getLastResponseTime(pageId);
        const delay = this.rateLimiter.calculateDelay(responseTime);
        await this.rateLimiter.wait(delay);
      };

      while ((!hasEndPage || currentPage <= endPage) && !gracefulShutdown()) {
        if (activeTasks < maxConcurrency) {
          const pageToProcess = currentPage++;
          activeTasks++;

          const promise = processPage(pageToProcess)
            .catch((error) => {
              const pageId = `${letter}/${pageToProcess}`;
              activePages.delete(pageId);
              failedPages.push(pageId);
              Logger.error(`❌ Page ${pageId} failed`, error);
            })
            .finally(() => activeTasks--);

          promises.push(promise);
        } else {
          const completedIndex = await Promise.race(
            promises.map((p, i) => p.then(() => i))
          );
          promises.splice(completedIndex, 1);
        }

        if (hasEndPage && currentPage > endPage) break;
      }

      const results = await Promise.allSettled(promises);
      const failures = results.filter((r) => r.status === "rejected").length;
      if (failures > 0) {
        Logger.warn(
          `${failures} concurrent operations failed in alphabet mode`
        );
      }
      if (global.gc) global.gc();
    }
  }

  /**
   * Processes scraping in standard mode with concurrent processing
   * @param {SiteConfig} config - Site configuration
   * @param {number} startPage - Starting page number
   * @param {number} endPage - Ending page number
   * @param {PageNames[]} allPages - Array to collect results
   * @param {string[]} failedPages - Array to collect failed page identifiers
   * @param {Set<number>} completedPages - Set of already completed page numbers for resume functionality
   * @param {() => boolean} gracefulShutdown - Function to check shutdown status
   * @returns {Promise<void>}
   * @throws {Error} When concurrent processing fails
   * @description Scrapes pages concurrently up to maxConcurrency limit with adaptive rate limiting and progress resumption support
   */
  async processStandardMode(
    config: SiteConfig,
    startPage: number,
    endPage: number,
    allPages: PageNames[],
    failedPages: string[],
    completedPages: Set<number>,
    gracefulShutdown: () => boolean
  ): Promise<void> {
    const hasEndPage =
      config.endPage && config.endPage.toString().trim() !== "";
    const maxConcurrency = this.config.maxConcurrency;
    let currentPage = startPage;
    let activeTasks = 0;
    const promises: Promise<void>[] = [];
    const activePages = new Set<number>();

    const processPage = async (page: number): Promise<void> => {
      activePages.add(page);

      const progress = this.metricsCollector.getProgress(config.baseUrl);
      Logger.info(
        `[${config.baseUrl}] Processing pages: [${Array.from(activePages)
          .sort((a, b) => a - b)
          .join(", ")}] (${progress.percentage}% complete, ETA: ${
          progress.eta
        })`
      );

      const pageId = `${page}`;
      this.metricsCollector.startPageTimer(pageId);
      const url = config.url.includes("*")
        ? this.buildUrl(config.url, undefined, page)
        : `${config.url}${page}`;
      const success = await this.pageProcessor.scrapePage(
        url,
        config,
        page,
        allPages,
        pageId
      );

      activePages.delete(page);
      if (success) {
        this.metricsCollector.recordPageSuccess(config.baseUrl, pageId);
        Logger.success(`[${config.baseUrl}] ✅ Page ${page} completed`);

        if (page % 10 === 0) {
          const completed = allPages.map((p) => p.page);
          await this.progressManager.saveProgress(
            config.baseUrl,
            completed,
            page
          );
        }
      } else {
        this.metricsCollector.recordPageFailure(config.baseUrl, pageId);
      }

      const responseTime = this.metricsCollector.getLastResponseTime(pageId);
      const delay = this.rateLimiter.calculateDelay(responseTime);
      await this.rateLimiter.wait(delay);
    };

    while ((!hasEndPage || currentPage <= endPage) && !gracefulShutdown()) {
      if (activeTasks < maxConcurrency) {
        const pageToProcess = currentPage++;

        if (completedPages.has(pageToProcess)) {
          continue;
        }

        activeTasks++;

        const promise = processPage(pageToProcess)
          .catch((error) => {
            activePages.delete(pageToProcess);
            failedPages.push(pageToProcess.toString());
            Logger.error(`❌ Page ${pageToProcess} failed`, error);
          })
          .finally(() => activeTasks--);

        promises.push(promise);
      } else {
        const completedIndex = await Promise.race(
          promises.map((p, i) => p.then(() => i))
        );
        promises.splice(completedIndex, 1);
      }

      if (hasEndPage && currentPage > endPage) break;
    }

    const results = await Promise.allSettled(promises);
    const failures = results.filter((r) => r.status === "rejected").length;
    if (failures > 0) {
      Logger.warn(`${failures} concurrent operations failed in standard mode`);
    }
    if (global.gc) global.gc();
  }
}
