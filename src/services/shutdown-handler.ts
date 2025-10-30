import { Logger } from "../utils/logger";
import { FileManager } from "./file-manager";
import { BrowserManager } from "./browser-manager";
import { SiteConfig, PageNames } from "../types/interfaces";

/**
 * Handles graceful shutdown and signal management
 * @description Manages application shutdown signals, data preservation during interruption,
 * and cleanup of system resources including browser instances and file handles
 */
export class ShutdownHandler {
  private gracefulShutdown = false;
  private isShuttingDown = false;

  constructor(
    private fileManager: FileManager,
    private browserManager: BrowserManager
  ) {
    this.setupSignalHandlers();
  }

  /**
   * Sets up signal handlers for graceful shutdown on SIGINT and SIGTERM
   * @description Uses flag-based approach to prevent duplicate signal handling.
   * Listens for Ctrl+C, 'q' key, and process termination signals to initiate graceful shutdown
   */
  private setupSignalHandlers(): void {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");

    process.stdin.on("data", (key: string | Buffer) => {
      const k = typeof key === "string" ? key : key.toString("utf8");
      if (k === "\u0003" || k === "q") {
        if (this.gracefulShutdown) return;
        this.gracefulShutdown = true;
        Logger.warn("Graceful shutdown initiated. Finishing current pages...");
      }
    });

    process.on("SIGINT", () => {
      process.exit(0);
    });

    process.on("SIGTERM", () => {
      process.exit(0);
    });
  }

  /**
   * Saves current scraping progress before application exit
   * @param {SiteConfig | null} currentConfig - Current site configuration being processed
   * @param {PageNames[]} currentAllPages - Array of scraped pages to preserve
   * @returns {Promise<void>}
   * @description Emergency save function that preserves scraped data when
   * application interrupted, then closes browser resources
   */
  async saveCurrentData(
    currentConfig: SiteConfig | null,
    currentAllPages: PageNames[]
  ): Promise<void> {
    try {
      if (currentConfig && currentAllPages.length > 0) {
        Logger.warn(
          `Saving ${currentAllPages.length} scraped pages before exit...`
        );
        await this.fileManager.saveResults(currentConfig, currentAllPages);
      }
    } catch (error) {
      Logger.error("Failed to save current data", error);
    } finally {
      await this.browserManager.close();
    }
  }

  /**
   * Handles graceful shutdown process with data preservation
   * @param {SiteConfig | null} currentConfig - Current site configuration being processed
   * @param {PageNames[]} currentAllPages - Array of scraped pages to preserve
   * @returns {Promise<void>}
   * @description Coordinates shutdown process ensuring data is saved before exit
   */
  async handleGracefulShutdown(
    currentConfig: SiteConfig | null,
    currentAllPages: PageNames[]
  ): Promise<void> {
    if (this.isShuttingDown) return;
    this.isShuttingDown = true;
    Logger.warn("Processing scraped data before exit...");
    await this.saveCurrentData(currentConfig, currentAllPages);
    process.exit(0);
  }

  /**
   * Cleans up active listeners and intervals to allow process exit
   * @description Removes stdin listeners and restores terminal to allow clean exit
   */
  cleanup(): void {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
      process.stdin.pause();
    }
  }

  /**
   * Checks if graceful shutdown has been initiated
   * @returns {boolean} True if shutdown is in progress
   */
  isGracefulShutdown(): boolean {
    return this.gracefulShutdown;
  }
}
