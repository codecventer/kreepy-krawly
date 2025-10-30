import dotenv from "dotenv";
import puppeteer from "puppeteer-extra";
import { Browser, Page } from "puppeteer";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import { Logger } from "../utils/logger";
import { CONSTANTS } from "../utils/constants";
import { BrowserError } from "../utils/errors";
import { ScraperConfig } from "../types/interfaces";

dotenv.config();
puppeteer.use(StealthPlugin());

export class BrowserManager {
  private browser: Browser | null = null;
  private config: ScraperConfig;
  private pagePool: Page[] = [];

  /**
   * Creates new BrowserManager instance
   * @param {ScraperConfig} config - Configuration object containing browser settings
   */
  constructor(config: ScraperConfig) {
    this.config = config;
  }

  /**
   * Gets or creates browser instance with connection pooling and error cleanup
   * @param {boolean} [headful=false] - Whether to launch browser in headful mode
   * @returns {Promise<Browser>} Puppeteer browser instance with configured options
   * @throws {Error} When browser launch fails or connection lost
   * @description Creates browser with automatic cleanup on launch failure and conditional cleanup to prevent resource leaks.
   * Reuses existing browser if connected, otherwise launches new instance with proxy support.
   * @example
   * const browser = await browserManager.getBrowser();
   * const page = await browser.newPage();
   */
  async getBrowser(headful: boolean = false): Promise<Browser> {
    try {
      if (!this.browser || !this.browser.isConnected()) {
        const launchOptions: any = {
          headless: headful ? false : process.env.HEADLESS !== "false",
          args: this.config.browserArgs,
          userDataDir: `/tmp/chrome-${Date.now()}`,
        };

        if (this.config.proxyServer) {
          launchOptions.args.push(`--proxy-server=${this.config.proxyServer}`);
        }

        this.browser = await puppeteer.launch(launchOptions);
      }
      return this.browser;
    } catch (error) {
      if (this.browser) {
        try {
          await this.browser.close();
        } catch {}
        this.browser = null;
      }
      Logger.error("Failed to launch browser", error);
      throw new BrowserError("Browser launch failed");
    }
  }

  /**
   * Gets or creates page from pool with anti-detection measures and custom headers
   * @returns {Promise<Page>} Configured Puppeteer page instance with anti-detection setup
   * @throws {Error} When page creation fails or browser unavailable
   * @description Reuses pages from pool for better performance, creates new if pool empty.
   * Applies anti-detection measures, randomly rotates user agents for better stealth, sets viewport, and configures headers.
   * @example
   * const page = await browserManager.createPage();
   * await page.goto('https://example.com');
   */
  async createPage(): Promise<Page> {
    if (this.pagePool.length > 0) {
      return this.pagePool.pop()!;
    }

    const browser = await this.getBrowser();
    const page = await browser.newPage();

    await page.evaluateOnNewDocument(`
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
      Object.defineProperty(navigator, "plugins", {
        get: () => [1, 2, 3, 4, 5],
      });
      Object.defineProperty(navigator, "languages", {
        get: () => ["en-US", "en"],
      });
      window.chrome = { runtime: {} };
      window.open = () => null;
    `);

    await page.setViewport(this.config.viewport);

    const randomIndex = Math.floor(
      Math.random() * this.config.userAgents.length
    );
    const userAgent = this.config.userAgents[randomIndex];
    await page.setUserAgent(userAgent);

    await page.setExtraHTTPHeaders({
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Accept-Language": "en-US,en;q=0.9",
      "Accept-Encoding": "gzip, deflate, br",
      "sec-ch-ua":
        '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "sec-fetch-dest": "document",
      "sec-fetch-mode": "navigate",
      "sec-fetch-site": "none",
      "sec-fetch-user": "?1",
      "Upgrade-Insecure-Requests": "1",
    });

    return page;
  }

  /**
   * Returns page to pool for reuse with memory management and cleanup
   * @param {Page} page - Page to return to pool (will be cleaned and reused or closed)
   * @returns {Promise<void>}
   * @throws {Error} When page cleanup fails (error logged but not thrown)
   * @description Clears page content, triggers garbage collection if available, and either
   * returns page to pool (max 5 pages) or closes it. Handles cleanup errors gracefully.
   * @example
   * await browserManager.returnPage(page);
   */
  async returnPage(page: Page): Promise<void> {
    try {
      await page.evaluate(`
        document.body.innerHTML = "";
        if (window.gc) window.gc();
      `);

      if (this.pagePool.length < CONSTANTS.PAGE_POOL_SIZE) {
        this.pagePool.push(page);
      } else {
        await page.close();
      }
    } catch (error) {
      Logger.warn("Failed to return page to pool", String(error));
    }
  }

  /**
   * Closes browser instance and cleans up resources including page pool with conditional logic
   * @returns {Promise<void>}
   * @description Avoids redundant cleanup operations by checking resource states
   */
  async close(): Promise<void> {
    try {
      if (this.pagePool.length > 0) {
        for (const page of this.pagePool) {
          try {
            if (!page.isClosed()) {
              await page.close();
            }
          } catch {}
        }
        this.pagePool = [];
      }

      if (this.browser && this.browser.isConnected()) {
        await this.browser.close();
        this.browser = null;
      }
    } catch (error) {
      Logger.error("Failed to close browser", error);
    }
  }
}
