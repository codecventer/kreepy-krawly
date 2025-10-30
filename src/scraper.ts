#!/usr/bin/env node

import dotenv from "dotenv";
import { Logger } from "./utils/logger";
import { ScraperConfig } from "./types/interfaces";
import { FileManager } from "./services/file-manager";
import { RateLimiter } from "./services/rate-limiter";
import { ConfigLoader } from "./services/config-loader";
import { PageProcessor } from "./services/page-processor";
import { HtmlExtractor } from "./services/html-extractor";
import { PageNames, SiteConfig } from "./types/interfaces";
import { BrowserManager } from "./services/browser-manager";
import { ShutdownHandler } from "./services/shutdown-handler";
import { ProgressManager } from "./services/progress-manager";
import { ResourceMonitor } from "./services/resource-monitor";
import { ScraperConfigManager } from "./config/scraper-config";
import { MetricsCollector } from "./services/metrics-collector";
import { DuplicateProcessor } from "./services/duplicate-processor";
import { SpreadsheetMatcher } from "./services/spreadsheet-matcher";
import { BrowserHealthMonitor } from "./services/browser-health-monitor";
import { ScrapingModeProcessor } from "./services/scraping-mode-processor";

dotenv.config();

export class WebScraper {
  private currentConfig: SiteConfig | null = null;
  private duplicateProcessor: DuplicateProcessor;
  private spreadsheetMatcher: SpreadsheetMatcher;
  private currentAllPages: PageNames[] = [];
  private browserManager: BrowserManager;
  private htmlExtractor: HtmlExtractor;
  private fileManager: FileManager;

  private healthMonitor: BrowserHealthMonitor;
  private metricsCollector: MetricsCollector;
  private progressManager: ProgressManager;
  private resourceMonitor: ResourceMonitor;
  private cachedConfig: ScraperConfig;
  private rateLimiter: RateLimiter;

  private scrapingModeProcessor: ScrapingModeProcessor;
  private shutdownHandler: ShutdownHandler;
  private pageProcessor: PageProcessor;
  private configLoader: ConfigLoader;

  /**
   * Creates new WebScraper instance with initialized services
   * @description Initializes all service dependencies in modular architecture including
   * page processing, scraping modes, shutdown handling, and configuration management.
   * Sets up service orchestration for complete web scraping pipeline.
   */
  constructor() {
    this.cachedConfig = ScraperConfigManager.createConfig();
    this.browserManager = new BrowserManager(this.cachedConfig);
    this.duplicateProcessor = new DuplicateProcessor();
    this.spreadsheetMatcher = new SpreadsheetMatcher();
    this.htmlExtractor = new HtmlExtractor();
    this.fileManager = new FileManager();
    this.metricsCollector = new MetricsCollector();
    this.healthMonitor = new BrowserHealthMonitor();
    this.progressManager = new ProgressManager();
    this.resourceMonitor = new ResourceMonitor();
    this.rateLimiter = new RateLimiter(this.cachedConfig.requestDelay);

    this.pageProcessor = new PageProcessor(
      this.browserManager,
      this.htmlExtractor,
      this.cachedConfig
    );

    this.scrapingModeProcessor = new ScrapingModeProcessor(
      this.pageProcessor,
      this.metricsCollector,
      this.rateLimiter,
      this.progressManager,
      this.cachedConfig
    );

    this.shutdownHandler = new ShutdownHandler(
      this.fileManager,
      this.browserManager
    );

    this.configLoader = new ConfigLoader();
  }

  /**
   * Main entry point that orchestrates entire scraping process
   * @returns {Promise<void>}
   * @throws {ConfigurationError} When configuration loading fails
   * @throws {ScrapingError} When scraping operations fail
   * @description Coordinates the complete scraping workflow using modular services:
   * loads configuration, processes each site, handles resource monitoring,
   * and ensures proper cleanup with graceful shutdown support
   */
  async run(): Promise<void> {
    try {
      const configData = await this.configLoader.loadConfig();

      this.resourceMonitor.startMonitoring((_memoryUsage) => {
        if (global.gc) {
          global.gc();
          Logger.info("Forced garbage collection due to high memory usage");
        }
      });

      for (const config of configData) {
        if (!config.crawl) {
          Logger.info(`Skipping ${config.baseUrl} - crawl disabled`);
          continue;
        }

        await this.processSiteConfig(config);
        Logger.separator();
      }

      if (this.shutdownHandler.isGracefulShutdown()) {
        await this.shutdownHandler.handleGracefulShutdown(
          this.currentConfig,
          this.currentAllPages
        );
        return;
      }
      Logger.separator();
      Logger.success("Scraping complete! 🎉");
      this.shutdownHandler.cleanup();
    } catch (error) {
      Logger.error("Scraping failed", error);
      this.shutdownHandler.cleanup();
      throw error;
    } finally {
      this.resourceMonitor.stopMonitoring();
      await this.browserManager.close();
    }
  }

  /**
   * Calculates total number of pages to scrape based on configuration
   * @param {SiteConfig} config - Site configuration
   * @param {number} startPage - Starting page number
   * @param {number} endPage - Ending page number
   * @returns {number} Total estimated pages to scrape
   * @description For alphabet mode, calculates letters × pages per letter.
   * For standard mode, calculates page range or estimates 100 pages if no end page.
   */
  private calculateTotalPages(
    config: SiteConfig,
    startPage: number,
    endPage: number
  ): number {
    if (config.alphabet) {
      const startChar = config.startLetter?.charCodeAt(0) || "a".charCodeAt(0);
      const endChar = config.endLetter?.charCodeAt(0) || "z".charCodeAt(0);
      const letters = endChar - startChar + 1;
      const pagesPerLetter = config.endPage ? endPage - startPage + 1 : 50;
      return letters * pagesPerLetter;
    }
    return config.endPage ? endPage - startPage + 1 : 100;
  }

  /**
   * Processes single site configuration through complete scraping pipeline
   * @param {SiteConfig} config - Site configuration to process
   * @returns {Promise<void>}
   * @throws {Error} When site processing fails
   * @description Orchestrates complete site processing using modular services:
   * handles non-paginated, alphabet, and standard modes; manages browser health,
   * processes duplicates, applies spreadsheet filtering, and saves results
   */
  private async processSiteConfig(config: SiteConfig): Promise<void> {
    try {
      this.currentConfig = config;
      this.currentAllPages = [];
      this.pageProcessor.resetFailureCounts();
      const failedPages: string[] = [];
      const allPages: PageNames[] = this.currentAllPages;

      if (config.startPage === "") {
        this.metricsCollector.startSiteMetrics(config.baseUrl, 1);

        const browser = await this.browserManager.getBrowser(
          this.pageProcessor.getUseHeadfulMode()
        );
        this.healthMonitor.startMonitoring(browser, async () => {
          await this.browserManager.close();
          await this.browserManager.getBrowser(
            this.pageProcessor.getUseHeadfulMode()
          );
        });

        Logger.info(`[${config.baseUrl}] Processing non-paginated URL`);
        const success = await this.pageProcessor.scrapePage(
          config.url,
          config,
          1,
          allPages,
          "single-page"
        );

        if (success) {
          Logger.success(`[${config.baseUrl}] ✅ Non-paginated page completed`);
        } else {
          failedPages.push("single-page");
        }

        this.healthMonitor.stopMonitoring();
        this.metricsCollector.finalizeSiteMetrics(config.baseUrl);
      } else {
        const startPage = Number(config.startPage) || 1;
        const endPage = Number(config.endPage);

        const progress = await this.progressManager.loadProgress(
          config.baseUrl
        );
        const resumeFromPage = progress
          ? progress.lastProcessedPage + 1
          : startPage;
        const completedPages = progress
          ? new Set(progress.completedPages)
          : new Set<number>();

        const totalPages = this.calculateTotalPages(config, startPage, endPage);
        this.metricsCollector.startSiteMetrics(config.baseUrl, totalPages);

        const browser = await this.browserManager.getBrowser(
          this.pageProcessor.getUseHeadfulMode()
        );
        this.healthMonitor.startMonitoring(browser, async () => {
          await this.browserManager.close();
          await this.browserManager.getBrowser(
            this.pageProcessor.getUseHeadfulMode()
          );
        });

        if (config.alphabet) {
          await this.scrapingModeProcessor.processAlphabetMode(
            config,
            startPage,
            endPage,
            allPages,
            failedPages,
            () => this.shutdownHandler.isGracefulShutdown()
          );
        } else {
          await this.scrapingModeProcessor.processStandardMode(
            config,
            resumeFromPage,
            endPage,
            allPages,
            failedPages,
            completedPages,
            () => this.shutdownHandler.isGracefulShutdown()
          );
        }

        await this.progressManager.clearProgress();
        this.healthMonitor.stopMonitoring();
        this.metricsCollector.finalizeSiteMetrics(config.baseUrl);
      }

      if (failedPages.length > 0) {
        Logger.warn(
          `[${config.baseUrl}] Failed pages: [${failedPages.sort().join(", ")}]`
        );
      }

      if (allPages.length === 0) {
        Logger.info(`No pages scraped for ${config.baseUrl}`);
        return;
      }

      const uniquePages = this.duplicateProcessor.processDuplicates(allPages);
      Logger.separator();
      const unmatchedPages = await this.spreadsheetMatcher.processMatches(
        uniquePages
      );
      Logger.separator();
      await this.fileManager.saveResults(config, unmatchedPages);
      Logger.separator();
      Logger.success(`Scraping of ${config.baseUrl} complete!`);

      if (this.shutdownHandler.isGracefulShutdown()) {
        Logger.warn("Graceful shutdown completed after saving data.");
        process.exit(0);
      }
    } catch (error) {
      Logger.error(
        `Failed to process site config for ${config.baseUrl}`,
        error
      );
      throw error;
    }
  }
}

const scraper = new WebScraper();
scraper.run().catch((error) => {
  Logger.error("Application failed", error);
  process.exit(1);
});
