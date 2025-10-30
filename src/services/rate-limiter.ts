/**
 * Adaptive rate limiter that adjusts delays based on response times
 * @description Prevents overwhelming target servers by dynamically adjusting request delays
 */
export class RateLimiter {
  private baseDelay: number;
  private maxDelay: number;
  private responseTimeThreshold: number;

  constructor(
    baseDelay = 1000,
    maxDelay = 10000,
    responseTimeThreshold = 5000
  ) {
    this.baseDelay = baseDelay;
    this.maxDelay = maxDelay;
    this.responseTimeThreshold = responseTimeThreshold;
  }

  /**
   * Calculates adaptive delay based on response time
   * @param responseTime Response time in milliseconds
   * @returns Delay in milliseconds
   */
  calculateDelay(responseTime: number): number {
    if (responseTime > this.responseTimeThreshold) {
      return Math.min(this.baseDelay * 2, this.maxDelay);
    }
    return this.baseDelay;
  }

  /**
   * Applies calculated delay
   * @param delay Delay in milliseconds
   */
  async wait(delay: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
