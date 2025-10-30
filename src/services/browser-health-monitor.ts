import { Browser } from "puppeteer";
import { Logger } from "../utils/logger";
import { CONSTANTS } from "../utils/constants";

/**
 * Monitors browser health and handles automatic restart on failures
 * @description Provides continuous health monitoring with configurable failure thresholds
 * and automatic browser restart capabilities for reliable scraping operations
 */
export class BrowserHealthMonitor {
  private healthCheckInterval: NodeJS.Timeout | undefined = undefined;
  private readonly maxFailures = CONSTANTS.MAX_HEALTH_FAILURES;
  private consecutiveFailures = 0;

  /**
   * Starts browser health monitoring with automatic restart capability
   * @param {Browser} browser - Puppeteer browser instance to monitor
   * @param {() => Promise<void>} restartCallback - Callback to restart browser on critical failures
   * @returns {void}
   * @description Monitors browser connection and page count, triggers restart after max failures
   */
  startMonitoring(
    browser: Browser,
    restartCallback: () => Promise<void>
  ): void {
    this.healthCheckInterval = setInterval(async () => {
      try {
        if (!browser.isConnected()) {
          throw new Error("Browser disconnected");
        }

        const pages = await browser.pages();
        if (pages.length > CONSTANTS.HIGH_PAGE_COUNT_THRESHOLD) {
          Logger.warn(`High page count detected: ${pages.length} pages`);
        }

        this.consecutiveFailures = 0;
      } catch (error) {
        this.consecutiveFailures++;
        Logger.warn(
          `Browser health check failed (${this.consecutiveFailures}/${this.maxFailures})`,
          String(error)
        );

        if (this.consecutiveFailures >= this.maxFailures) {
          Logger.error("Browser health critical - restarting");
          await restartCallback();
          this.consecutiveFailures = 0;
        }
      }
    }, CONSTANTS.HEALTH_CHECK_INTERVAL);
  }

  /**
   * Stops browser health monitoring and clears interval
   * @returns {void}
   * @description Cleans up monitoring interval and resets state
   */
  stopMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    this.healthCheckInterval = undefined;
  }
}
