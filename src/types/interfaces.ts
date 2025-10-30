/**
 * Represents scraped data from single page
 */
export interface PageNames {
  /** Page number that was scraped */
  page: number;
  /** Array of extracted names from page */
  names: string[];
}

/**
 * Configuration for specific website scraping target
 */
export interface SiteConfig {
  /** Whether this site configuration should be processed */
  crawl: boolean;
  /** Base URL for referer header */
  baseUrl: string;
  /** URL template for pages (page number appended) */
  url: string;
  /** CSS selector for target elements */
  element?: string;
  /** HTML attribute to extract or "text" for text content */
  tag?: string;
  /** Multiple selectors with individual tags */
  selectors?: Array<{ element: string; tag: string }>;
  /** Starting page number (optional, defaults to 1, empty string for non-paginated sites) */
  startPage?: number | string;
  /** Ending page number (optional, continues until 404 if not set, ignored for non-paginated sites) */
  endPage?: number | string;
  /** Enable alphabet mode for a-z iteration */
  alphabet?: boolean;
  /** Starting letter for alphabet mode */
  startLetter?: string;
  /** Ending letter for alphabet mode */
  endLetter?: string;
}

/**
 * Global scraper configuration settings
 */
export interface ScraperConfig {
  /** Maximum retry attempts per page */
  maxRetries: number;
  /** Delay between retries in milliseconds */
  retryDelay: number;
  /** Browser user agent string */
  userAgent: string;
  /** Browser viewport dimensions */
  viewport: { width: number; height: number };
  /** Puppeteer browser launch arguments */
  browserArgs: string[];
  /** Delay between requests in milliseconds */
  requestDelay: number;
  /** Maximum concurrent page processing */
  maxConcurrency: number;
  /** Page navigation timeout in milliseconds */
  navigationTimeout: number;
  /** Array of user agents for rotation */
  userAgents: string[];
  /** Proxy server configuration */
  proxyServer: string | undefined;
  /** Maximum consecutive failures before circuit breaker */
  maxConsecutiveFailures: number;
}

/**
 * Progress state for resumable scraping sessions
 */
export interface ProgressState {
  /** Site URL being scraped */
  siteUrl: string;
  /** Array of completed page numbers */
  completedPages: number[];
  /** Last processed page number */
  lastProcessedPage: number;
  /** Progress save timestamp */
  timestamp: number;
}
