import { Logger } from "../utils/logger";

/**
 * Monitors system resource usage and triggers optimization callbacks
 * @description Tracks memory consumption with configurable thresholds and provides
 * automatic garbage collection triggers for memory management
 */
export class ResourceMonitor {
  private monitorInterval?: NodeJS.Timeout | undefined;
  private readonly memoryThreshold = 1024 * 1024 * 1024; // 1GB

  /**
   * Starts memory usage monitoring with callback for high usage
   * @param {(memoryUsage: number) => void} adjustCallback - Callback triggered on high memory usage
   * @returns {void}
   * @description Monitors heap usage every 60 seconds, triggers callback when exceeding 1GB threshold
   */
  startMonitoring(adjustCallback: (memoryUsage: number) => void): void {
    this.monitorInterval = setInterval(() => {
      const usage = process.memoryUsage();
      const memoryMB = Math.round(usage.heapUsed / 1024 / 1024);

      if (usage.heapUsed > this.memoryThreshold) {
        Logger.warn(`High memory usage: ${memoryMB}MB`);
        adjustCallback(usage.heapUsed);
      }

      if (memoryMB > 500) {
        Logger.info(`Memory usage: ${memoryMB}MB`);
      }
    }, 60000);
  }

  /**
   * Stops memory monitoring and clears interval
   * @returns {void}
   * @description Cleans up monitoring interval
   */
  stopMonitoring(): void {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = undefined;
    }
  }

  /**
   * Gets current memory usage statistics
   * @returns {{ used: number; total: number; percentage: number }} Memory usage in MB and percentage
   * @description Returns heap memory usage statistics for monitoring purposes
   */
  getMemoryUsage(): { used: number; total: number; percentage: number } {
    const usage = process.memoryUsage();
    const used = Math.round(usage.heapUsed / 1024 / 1024);
    const total = Math.round(usage.heapTotal / 1024 / 1024);
    const percentage = Math.round((usage.heapUsed / usage.heapTotal) * 100);

    return { used, total, percentage };
  }
}
