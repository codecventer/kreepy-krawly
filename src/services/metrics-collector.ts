import { Logger } from "../utils/logger";

/**
 * Metrics data for specific site scraping session
 */
export interface SiteMetrics {
  /** Total number of pages to scrape */
  totalPages: number;
  /** Number of successfully scraped pages */
  successfulPages: number;
  /** Number of failed page attempts */
  failedPages: number;
  /** Total response time across all pages in milliseconds */
  totalResponseTime: number;
  /** Session start timestamp */
  startTime: number;
  /** Session end timestamp (optional) */
  endTime?: number;
}

/**
 * Collects and manages performance metrics for scraping operations
 * @description Tracks timing, success rates, and progress statistics with ETA calculations
 * for monitoring and optimizing scraping performance across multiple sites
 */
export class MetricsCollector {
  private siteMetrics = new Map<string, SiteMetrics>();
  private pageStartTimes = new Map<string, number>();

  /**
   * Initializes metrics tracking for site scraping session
   * @param {string} baseUrl - Site base URL identifier
   * @param {number} totalPages - Expected total pages to scrape
   * @returns {void}
   * @description Creates new metrics entry with start time and page count
   */
  startSiteMetrics(baseUrl: string, totalPages: number): void {
    this.siteMetrics.set(baseUrl, {
      totalPages,
      successfulPages: 0,
      failedPages: 0,
      totalResponseTime: 0,
      startTime: Date.now(),
    });
  }

  /**
   * Starts timing for individual page scraping
   * @param {string} pageId - Unique page identifier
   * @returns {void}
   * @description Records start time for page response time calculation
   */
  startPageTimer(pageId: string): void {
    this.pageStartTimes.set(pageId, Date.now());
  }

  /**
   * Records successful page scraping with response time
   * @param {string} baseUrl - Site base URL identifier
   * @param {string} pageId - Page identifier that succeeded
   * @returns {void}
   * @description Updates success count and total response time
   */
  recordPageSuccess(baseUrl: string, pageId: string): void {
    const metrics = this.siteMetrics.get(baseUrl);
    const startTime = this.pageStartTimes.get(pageId);

    if (metrics && startTime) {
      metrics.successfulPages++;
      metrics.totalResponseTime += Date.now() - startTime;
      this.pageStartTimes.delete(pageId);
    }
  }

  /**
   * Gets last response time for page
   * @param pageId Page identifier
   * @returns Response time in milliseconds or default 1000
   */
  getLastResponseTime(pageId: string): number {
    const startTime = this.pageStartTimes.get(pageId);
    return startTime ? Date.now() - startTime : 1000;
  }

  /**
   * Records failed page scraping attempt
   * @param {string} baseUrl - Site base URL identifier
   * @param {string} pageId - Page identifier that failed
   * @returns {void}
   * @description Updates failure count and response time if timer exists
   */
  recordPageFailure(baseUrl: string, pageId: string): void {
    const metrics = this.siteMetrics.get(baseUrl);
    const startTime = this.pageStartTimes.get(pageId);

    if (metrics) {
      metrics.failedPages++;
      if (startTime) {
        metrics.totalResponseTime += Date.now() - startTime;
        this.pageStartTimes.delete(pageId);
      }
    }
  }

  /**
   * Calculates current progress and estimated time remaining
   * @param {string} baseUrl - Site base URL identifier
   * @returns {{ completed: number; total: number; percentage: number; eta: string }} Progress statistics
   * @description Returns completion percentage and ETA based on average response time
   */
  getProgress(baseUrl: string): {
    completed: number;
    total: number;
    percentage: number;
    eta: string;
  } {
    const metrics = this.siteMetrics.get(baseUrl);
    if (!metrics)
      return { completed: 0, total: 0, percentage: 0, eta: "Unknown" };

    const completed = metrics.successfulPages + metrics.failedPages;
    const percentage = Math.round((completed / metrics.totalPages) * 100);

    let eta = "Unknown";
    if (completed > 0 && completed < metrics.totalPages) {
      const avgTimePerPage = metrics.totalResponseTime / completed;
      const remainingPages = metrics.totalPages - completed;
      const etaMs = remainingPages * avgTimePerPage;
      const etaMinutes = Math.round(etaMs / 60000);
      eta = etaMinutes > 0 ? `${etaMinutes}m` : "<1m";
    }

    return { completed, total: metrics.totalPages, percentage, eta };
  }

  /**
   * Finalizes metrics collection and logs summary statistics
   * @param {string} baseUrl - Site base URL identifier
   * @returns {void}
   * @description Sets end time and logs final metrics summary
   */
  finalizeSiteMetrics(baseUrl: string): void {
    const metrics = this.siteMetrics.get(baseUrl);
    if (metrics) {
      metrics.endTime = Date.now();
      this.logSiteMetrics(baseUrl, metrics);
    }
  }

  /**
   * Logs comprehensive site scraping metrics
   * @param {string} baseUrl - Site base URL identifier
   * @param {SiteMetrics} metrics - Complete metrics data
   * @returns {void}
   * @description Logs duration, success rate, and average response time
   */
  private logSiteMetrics(baseUrl: string, metrics: SiteMetrics): void {
    const duration = ((metrics.endTime! - metrics.startTime) / 1000).toFixed(1);
    const successRate = Math.round(
      (metrics.successfulPages / metrics.totalPages) * 100
    );
    const avgResponseTime =
      metrics.totalResponseTime /
      (metrics.successfulPages + metrics.failedPages);

    Logger.info(
      `[${baseUrl}] Metrics: ${metrics.successfulPages}/${
        metrics.totalPages
      } pages (${successRate}% success), ${duration}s total, ${avgResponseTime.toFixed(
        0
      )}ms avg response`
    );
  }
}
