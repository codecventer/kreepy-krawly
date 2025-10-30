import { ScraperConfig } from "../types/interfaces";
import dotenv from "dotenv";

dotenv.config();

/**
 * Manages scraper configuration creation and validation from environment variables
 * @description Provides centralized configuration management with fallback values and NaN validation
 */
export class ScraperConfigManager {
  /**
   * Creates scraper configuration object from environment variables with validation
   * @returns {ScraperConfig} Configuration object with retry settings, browser options, and viewport settings
   * @description Reads and validates configuration from environment variables with NaN checks:
   * - MAX_RETRIES: Maximum retry attempts (default: 3, fallback if NaN)
   * - RETRY_DELAY_MILLISECONDS: Delay between retries (default: 2000, fallback if NaN)
   * - MAX_CONCURRENCY: Maximum concurrent page processing (default: 2, fallback if NaN)
   * - USER_AGENT: Custom browser user agent (default: Chrome)
   * - VIEWPORT_WIDTH: Browser viewport width (default: 1366, fallback if NaN)
   * - VIEWPORT_HEIGHT: Browser viewport height (default: 768, fallback if NaN)
   * - MAX_CONSECUTIVE_FAILURES: Circuit breaker threshold (default: 5, fallback if NaN)
   * - NAVIGATION_TIMEOUT_MILLISECONDS: Page navigation timeout (default: 30000, fallback if NaN)
   * - REQUEST_DELAY_MILLISECONDS: Delay between requests (default: 1000, fallback if NaN)
   */
  static createConfig(): ScraperConfig {
    const viewportHeight = parseInt(process.env.VIEWPORT_HEIGHT || "768", 10);
    const viewportWidth = parseInt(process.env.VIEWPORT_WIDTH || "1366", 10);
    const maxConcurrency = parseInt(process.env.MAX_CONCURRENCY || "2", 10);
    const maxRetries = parseInt(process.env.MAX_RETRIES || "3", 10);
    const maxConsecutiveFailures = parseInt(
      process.env.MAX_CONSECUTIVE_FAILURES || "5",
      10
    );
    const navigationTimeout = parseInt(
      process.env.NAVIGATION_TIMEOUT_MILLISECONDS || "30000",
      10
    );
    const requestDelay = parseInt(
      process.env.REQUEST_DELAY_MILLISECONDS || "1000",
      10
    );
    const retryDelay = parseInt(
      process.env.RETRY_DELAY_MILLISECONDS || "2000",
      10
    );

    const userAgent =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36";
    const defaultUserAgents = [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:109.0) Gecko/20100101 Firefox/121.0",
    ];

    return {
      userAgent: userAgent,
      maxRetries: isNaN(maxRetries) ? 3 : maxRetries,
      retryDelay: isNaN(retryDelay) ? 2000 : retryDelay,
      viewport: {
        width: isNaN(viewportWidth) ? 1366 : viewportWidth,
        height: isNaN(viewportHeight) ? 768 : viewportHeight,
      },
      browserArgs: [
        "--no-sandbox",
        "--disable-popup-blocking",
        "--keep-alive-for-reused-sockets",
        "--max-old-space-size=2048",
        "--memory-pressure-off",
        "--disable-background-timer-throttling",
      ],
      userAgents: defaultUserAgents,
      proxyServer: process.env.PROXY_SERVER || undefined,
      maxConsecutiveFailures: isNaN(maxConsecutiveFailures)
        ? 5
        : maxConsecutiveFailures,
      requestDelay: isNaN(requestDelay) ? 1000 : requestDelay,
      maxConcurrency: isNaN(maxConcurrency) ? 3 : maxConcurrency,
      navigationTimeout: isNaN(navigationTimeout) ? 30000 : navigationTimeout,
    };
  }
}
