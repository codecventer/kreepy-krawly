import fs from "fs";
import { Logger } from "../utils/logger";
import { HtmlExtractor } from "./html-extractor";
import { validateUrl } from "../utils/validators";
import { BrowserManager } from "./browser-manager";
import { ScrapingError, CircuitBreakerError } from "../utils/errors";
import { detectCloudflareChallenge } from "../utils/cloudflare-detector";
import { SiteConfig, PageNames, ScraperConfig } from "../types/interfaces";

/**
 * Handles individual page scraping with retry logic and browser mode management
 * @description Manages page-level scraping operations including retry mechanisms,
 * headful/headless browser mode switching, and HTML content validation
 */
export class PageProcessor {
  private useHeadfulMode = false;
  private headfulFailureCount = 0;
  private consecutiveFailures = 0;

  constructor(
    private browserManager: BrowserManager,
    private htmlExtractor: HtmlExtractor,
    private config: ScraperConfig
  ) {}

  /**
   * Scrapes single page with retry logic and error handling
   * @param {string} url - URL to scrape
   * @param {SiteConfig} config - Site configuration
   * @param {number} pageNumber - Page number for result tracking
   * @param {PageNames[]} allPages - Array to append results to
   * @param {string} pageLabel - Human-readable page identifier for logging
   * @returns {Promise<boolean>} True if successful, false if all retries failed
   * @throws {CircuitBreakerError} When consecutive failures exceed threshold
   * @description Attempts to scrape page with configurable retry attempts and exponential backoff delays.
   * Automatically switches to headful browser mode on first failure and permanently after 3 failures per site.
   */
  async scrapePage(
    url: string,
    config: SiteConfig,
    pageNumber: number,
    allPages: PageNames[],
    pageLabel: string
  ): Promise<boolean> {
    const maxRetries = this.config.maxRetries;
    const retryDelay = this.config.retryDelay;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        validateUrl(url);
        validateUrl(config.baseUrl);
        const html = await this.fetchHtml(url, config.baseUrl, config);
        const names = config.selectors
          ? this.htmlExtractor.extractNamesFromSelectors(html, config.selectors)
          : this.htmlExtractor.extractNames(html, config.element!, config.tag!);
        allPages.push({ page: pageNumber, names });
        this.consecutiveFailures = 0;
        return true;
      } catch (error) {
        this.consecutiveFailures++;

        if (this.consecutiveFailures >= this.config.maxConsecutiveFailures) {
          Logger.error(
            `Circuit breaker triggered: ${this.consecutiveFailures} consecutive failures`
          );
          throw new CircuitBreakerError(this.consecutiveFailures);
        }

        if (attempt === maxRetries) {
          if (!this.useHeadfulMode) {
            this.headfulFailureCount++;
            if (this.headfulFailureCount === 1) {
              Logger.warn(`Switching to headful mode after first failure`);
              this.useHeadfulMode = true;
              await this.browserManager.close();
              return this.scrapePage(
                url,
                config,
                pageNumber,
                allPages,
                pageLabel
              );
            } else if (this.headfulFailureCount >= 3) {
              Logger.warn(
                `Using headful mode for remaining pages (${this.headfulFailureCount} failures)`
              );
              this.useHeadfulMode = true;
              await this.browserManager.close();
            }
          }
          Logger.error(
            `Failed to fetch ${pageLabel} after ${maxRetries} attempts`,
            error
          );
          return false;
        }
        Logger.warn(
          `Retry ${attempt}/${maxRetries} for ${pageLabel}`,
          String(error)
        );
        const backoffDelay = retryDelay * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, backoffDelay));
      }
    }
    return false;
  }

  /**
   * Fetches HTML content from URL using Puppeteer with validation
   * @param {string} url - Target URL to fetch
   * @param {string} baseUrl - Base URL for referer header
   * @param {SiteConfig} config - Site configuration containing selectors for validation
   * @returns {Promise<string>} HTML content of page
   * @throws {ScrapingError} When URL validation fails, page load fails, or content invalid
   * @description Creates browser page, navigates with anti-detection measures,
   * validates content, and ensures proper resource cleanup
   */
  private async fetchHtml(
    url: string,
    baseUrl: string,
    config: SiteConfig
  ): Promise<string> {
    let page;
    try {
      validateUrl(url);
      validateUrl(baseUrl);

      page = await this.browserManager.createPage();
      await page.setExtraHTTPHeaders({ Referer: baseUrl });
      await page.goto(url, {
        waitUntil: "networkidle2",
        timeout: this.config.navigationTimeout,
      });

      try {
        await page.waitForSelector("#thumbs", { timeout: 6000 });
      } catch (e) {
        Logger.info(
          "#thumbs selector not found within timeout; continuing to validation"
        );
      }

      await new Promise((resolve) =>
        setTimeout(resolve, Math.random() * 2000 + 1000)
      );
      await page.mouse.move(Math.random() * 100, Math.random() * 100);

      if (await detectCloudflareChallenge(page)) {
        throw new ScrapingError("Cloudflare challenge detected", url);
      }

      const html = await page.content();
      const isValid = config.selectors
        ? config.selectors.some((selector) =>
            this.htmlExtractor.validatePageContent(html, selector.element)
          )
        : this.htmlExtractor.validatePageContent(html, config.element!);

      if (!isValid) {
        const selectorInfo = config.selectors
          ? `selectors: ${config.selectors.map((s) => s.element).join(", ")}`
          : `selector '${config.element}'`;

        try {
          const fileName = `logs/last-failed-${Date.now()}.html`;
          await fs.promises.writeFile(fileName, html, "utf-8");
          Logger.warn(`Saved failed HTML to ${fileName}`);
        } catch (e) {
          Logger.error("Failed to write failed HTML to logs", e);
        }

        throw new ScrapingError(
          `Page or ${selectorInfo} not found for URL: ${url}`,
          url
        );
      }

      return html;
    } catch (error) {
      Logger.error(`Failed to fetch HTML from ${url}`, error);
      throw error;
    } finally {
      if (page) {
        await this.browserManager.returnPage(page);
      }
    }
  }

  /**
   * Gets current browser mode state
   * @returns {boolean} True if using headful mode, false for headless
   */
  getUseHeadfulMode(): boolean {
    return this.useHeadfulMode;
  }

  /**
   * Resets failure counters and browser mode for new site processing
   * @description Called at the start of each site configuration to ensure clean state
   */
  resetFailureCounts(): void {
    this.headfulFailureCount = 0;
    this.useHeadfulMode = false;
  }
}
