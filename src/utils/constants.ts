/**
 * Application constants for configuration and thresholds
 * @description Centralized constants used throughout application for consistent behavior
 * and easy maintenance. All values are frozen to prevent accidental modification.
 */
export const CONSTANTS = {
  /** Maximum number of pages to keep in browser page pool for memory efficiency */
  PAGE_POOL_SIZE: 5,
  /** ASCII offset for lowercase 'a' character to convert to 1-based index (96) */
  ASCII_LOWERCASE_A_OFFSET: 96,
  /** Browser health check interval in milliseconds (30 seconds) */
  HEALTH_CHECK_INTERVAL: 30000,
  /** Maximum consecutive health check failures before browser restart */
  MAX_HEALTH_FAILURES: 3,
  /** Page count threshold for high usage warning in browser pool */
  HIGH_PAGE_COUNT_THRESHOLD: 10,
} as const;
