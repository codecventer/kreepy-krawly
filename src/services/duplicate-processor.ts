import { PageNames } from "../types/interfaces";
import { Logger } from "../utils/logger";

/**
 * Handles duplicate detection and removal from scraped data
 * @description Provides efficient single-pass duplicate processing with detailed logging
 * and memory-optimized algorithms for large datasets
 */
export class DuplicateProcessor {
  /**
   * Processes and removes duplicate entries from scraped data using single-pass algorithm
   * @param {PageNames[]} allPages - Array of page data containing names
   * @returns {PageNames[]} Filtered array with duplicates removed and empty pages filtered out
   * @description Single-pass algorithm that identifies duplicates, logs them, and deduplicates
   * while preserving first occurrence of each name for optimal performance
   */
  processDuplicates(allPages: PageNames[]): PageNames[] {
    const duplicates = new Map<string, number>();
    const seenNames = new Set<string>();
    const result: PageNames[] = [];

    for (const page of allPages) {
      const uniqueNames: string[] = [];

      for (const name of page.names) {
        if (seenNames.has(name)) {
          duplicates.set(name, (duplicates.get(name) ?? 1) + 1);
        } else {
          seenNames.add(name);
          uniqueNames.push(name);
        }
      }

      if (uniqueNames.length > 0) {
        result.push({ page: page.page, names: uniqueNames });
      }
    }

    if (duplicates.size > 0) {
      Logger.warn("🚨 Duplicates found:");
      for (const [name, count] of duplicates) {
        Logger.info(`  - ${name} (found ${count + 1} times)`);
      }
    }

    return result;
  }
}
