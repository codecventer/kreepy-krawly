/**
 * Error thrown during web scraping operations
 */
export class ScrapingError extends Error {
  /**
   * Creates new ScrapingError instance
   * @param {string} message - Error message describing scraping failure
   * @param {string} [url] - Optional URL where error occurred
   */
  constructor(message: string, public readonly url?: string) {
    super(message);
    this.name = "ScrapingError";
  }
}

/**
 * Error thrown during browser operations
 */
export class BrowserError extends Error {
  /**
   * Creates new BrowserError instance
   * @param {string} message - Error message describing browser failure
   */
  constructor(message: string) {
    super(message);
    this.name = "BrowserError";
  }
}

/**
 * Error thrown for configuration validation failures
 */
export class ConfigurationError extends Error {
  /**
   * Creates new ConfigurationError instance
   * @param {string} message - Error message describing configuration issue
   * @param {string} [configPath] - Optional path to configuration file
   */
  constructor(message: string, public readonly configPath?: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

/**
 * Error thrown when circuit breaker triggered due to consecutive failures
 */
export class CircuitBreakerError extends Error {
  /**
   * Creates new CircuitBreakerError instance
   * @param {number} consecutiveFailures - Number of consecutive failures that triggered circuit breaker
   */
  constructor(consecutiveFailures: number) {
    super(
      `Circuit breaker: Too many consecutive failures (${consecutiveFailures})`
    );
    this.name = "CircuitBreakerError";
  }
}

/**
 * Error thrown when page not found (404 or no content)
 */
export class PageNotFoundError extends Error {
  /**
   * Creates new PageNotFoundError instance
   * @param {string} message - Error message describing page not found
   * @param {string} [url] - Optional URL where error occurred
   */
  constructor(message: string, public readonly url?: string) {
    super(message);
    this.name = "PageNotFoundError";
  }
}
