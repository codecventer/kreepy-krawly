import fs from "fs";
import path from "path";
import { Logger } from "../utils/logger";
import { ProgressState } from "../types/interfaces";

/**
 * Manages scraping progress persistence and recovery
 * @description Handles saving and loading scraping progress to enable session resumption
 * after interruptions, with automatic cleanup and error handling
 */
export class ProgressManager {
  private progressFile: string;

  /**
   * Creates new ProgressManager instance with progress file path
   * @description Initializes progress file path in .scraper-progress directory
   */
  constructor() {
    const progressDir = path.join(process.cwd(), ".scraper-progress");
    this.progressFile = path.join(progressDir, "progress.json");
  }

  /**
   * Saves scraping progress to persistent storage
   * @param {string} siteUrl - Site URL being scraped
   * @param {number[]} completedPages - Array of completed page numbers
   * @param {number} lastPage - Last processed page number
   * @returns {Promise<void>}
   * @description Creates progress directory if needed and saves sorted progress state
   */
  async saveProgress(
    siteUrl: string,
    completedPages: number[],
    lastPage: number
  ): Promise<void> {
    try {
      const progressDir = path.dirname(this.progressFile);
      await fs.promises.mkdir(progressDir, { recursive: true });

      const progress: ProgressState = {
        siteUrl,
        completedPages: [...completedPages].sort((a, b) => a - b),
        lastProcessedPage: lastPage,
        timestamp: Date.now(),
      };

      await fs.promises.writeFile(
        this.progressFile,
        JSON.stringify(progress, null, 2)
      );
      Logger.info(`Progress saved: ${completedPages.length} pages completed`);
    } catch (error) {
      Logger.warn("Failed to save progress", String(error));
    }
  }

  /**
   * Loads saved progress for specific site URL
   * @param {string} siteUrl - Site URL to load progress for
   * @returns {Promise<ProgressState | null>} Progress state or null if not found
   * @description Returns progress only if site URL matches, null otherwise
   */
  async loadProgress(siteUrl: string): Promise<ProgressState | null> {
    try {
      const content = await fs.promises.readFile(this.progressFile, "utf-8");
      const progress: ProgressState = JSON.parse(content);

      if (progress.siteUrl === siteUrl) {
        Logger.info(
          `Resuming from page ${progress.lastProcessedPage + 1}, ${
            progress.completedPages.length
          } pages already completed`
        );
        return progress;
      }
    } catch (error) {
      if ((error as any).code !== "ENOENT") {
        Logger.warn("Failed to load progress", String(error));
      }
    }
    return null;
  }

  /**
   * Clears saved progress by deleting progress file
   * @returns {Promise<void>}
   * @description Removes progress file, ignores ENOENT errors
   */
  async clearProgress(): Promise<void> {
    try {
      await fs.promises.unlink(this.progressFile);
    } catch (error) {
      if ((error as any).code !== "ENOENT") {
        Logger.warn("Failed to clear progress", String(error));
      }
    }
  }
}
