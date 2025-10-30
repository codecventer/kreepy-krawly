#!/usr/bin/env node

import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import * as ExcelJS from "exceljs";
import { Logger } from "./utils/logger";
import { PageNames } from "./types/interfaces";
import { GPGService } from "./services/gpg-service";
import { validateFilePath } from "./utils/validators";

dotenv.config();

/**
 * Search functionality for KreepyKrawly output files and spreadsheet data
 * @description Searches through JSON output files and encrypted/unencrypted spreadsheets
 * for matching names using case-insensitive individual and combined word matching.
 * Searches for each word individually AND all words together in names.
 */
class SearchService {
  private outputDirectory: string;
  private spreadsheetFile: string;

  constructor() {
    this.outputDirectory = process.env.OUTPUT_DIRECTORY || "";
    this.spreadsheetFile = process.env.SPREADSHEET_FILE || "";
  }

  /**
   * Searches for matches in all output JSON files and spreadsheet
   * @param {string} searchPhrase - Phrase to search for (words searched individually and together)
   * @returns {Promise<void>}
   * @example
   * // Searches for "Joel" OR "Deadmau5" OR both words together
   * await search("Joel Deadmau5");
   */
  async search(searchPhrase: string): Promise<void> {
    if (!searchPhrase.trim()) {
      Logger.error("Search phrase cannot be empty");
      return;
    }

    const searchWords = this.normalizeSearchPhrase(searchPhrase);
    Logger.info(`Searching for: "${searchPhrase}"`);
    Logger.info(`Search words: ${searchWords.join(", ")}`);

    const results = {
      jsonFiles: await this.searchJsonFiles(searchWords),
      spreadsheet: await this.searchSpreadsheet(searchWords),
    };

    this.displayResults(searchPhrase, results);
  }

  /**
   * Normalizes search phrase into individual words for both individual and combined matching
   * @param {string} phrase - Search phrase to normalize
   * @returns {string[]} Array of normalized words for individual and combined search
   */
  private normalizeSearchPhrase(phrase: string): string[] {
    return phrase
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .filter((word) => word.length > 0);
  }

  /**
   * Searches through all JSON files in output directory using individual and combined word matching
   * @param {string[]} searchWords - Array of words to search for (each word individually and all together)
   * @returns {Promise<Array<{file: string, matches: string[]}>>} Results with matching names
   */
  private async searchJsonFiles(
    searchWords: string[]
  ): Promise<Array<{ file: string; matches: string[] }>> {
    const results: Array<{ file: string; matches: string[] }> = [];

    try {
      const outputPath = path.resolve(this.outputDirectory);

      if (!fs.existsSync(outputPath)) {
        Logger.warn(`Output directory not found: ${outputPath}`);
        return results;
      }

      const files = fs
        .readdirSync(outputPath)
        .filter(
          (file) =>
            file.endsWith(".json") &&
            !file.includes("tsconfig") &&
            !file.includes("package")
        );

      for (const file of files) {
        const filePath = path.join(outputPath, file);
        const matches = await this.searchInJsonFile(filePath, searchWords);

        if (matches.length > 0) {
          results.push({ file, matches });
        }
      }
    } catch (error) {
      Logger.error("Error searching JSON files", error);
    }

    return results;
  }

  /**
   * Searches within single JSON file using individual and combined word matching
   * @param {string} filePath - Path to JSON file
   * @param {string[]} searchWords - Array of words to search for (individual and combined)
   * @returns {Promise<string[]>} Array of matching names
   */
  private async searchInJsonFile(
    filePath: string,
    searchWords: string[]
  ): Promise<string[]> {
    const matches: string[] = [];

    try {
      const content = fs.readFileSync(filePath, "utf8");
      const data = JSON.parse(content);

      let names: string[] = [];

      if (Array.isArray(data)) {
        for (const page of data as PageNames[]) {
          if (page.names && Array.isArray(page.names)) {
            names.push(...page.names);
          }
        }
      } else if (data.names && Array.isArray(data.names)) {
        names = data.names;
      }

      for (const name of names) {
        if (this.matchesSearch(name, searchWords)) {
          matches.push(name);
        }
      }
    } catch (error) {
      Logger.error(`Error reading JSON file ${filePath}`, error);
    }

    return matches;
  }

  /**
   * Searches through spreadsheet file using individual and combined word matching
   * @param {string[]} searchWords - Array of words to search for (individual and combined)
   * @returns {Promise<string[]>} Array of matching names from spreadsheet with alternative name support
   */
  private async searchSpreadsheet(searchWords: string[]): Promise<string[]> {
    const matches: string[] = [];

    if (!this.spreadsheetFile) {
      return matches;
    }

    let decryptedPath: string | null = null;

    try {
      const safePath = validateFilePath(this.spreadsheetFile, process.cwd());
      const workbook = new ExcelJS.Workbook();

      const isEncrypted = safePath.endsWith(".gpg");
      let workbookPath = safePath;

      if (isEncrypted) {
        const passphrase = process.env.GPG_PASSPHRASE;
        decryptedPath = await GPGService.decryptFile(safePath, passphrase);
        workbookPath = decryptedPath;
      }

      await workbook.xlsx.readFile(workbookPath);

      const sheetIndex = Number(process.env.SPREADSHEET_SHEET);
      if (sheetIndex < 0 || sheetIndex >= workbook.worksheets.length) {
        throw new Error(`Sheet index ${sheetIndex} out of bounds`);
      }

      const worksheet = workbook.worksheets[sheetIndex];

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;

        row.eachCell((cell) => {
          const value = cell.text?.trim() || "";
          if (value) {
            const alternatives = value
              .split("/")
              .map((v) => v.trim())
              .filter(Boolean);

            for (const alt of alternatives) {
              if (this.matchesSearch(alt, searchWords)) {
                matches.push(alt);
              }
            }
          }
        });
      });

      if (decryptedPath) {
        const recipient = process.env.GPG_RECIPIENT;
        if (recipient) {
          await GPGService.encryptFile(decryptedPath, safePath, recipient);
        }
        await GPGService.cleanupTempFile(decryptedPath);
      }
    } catch (error) {
      if (decryptedPath) {
        await GPGService.cleanupTempFile(decryptedPath);
      }
      Logger.error("Error searching spreadsheet", error);
    }

    return matches;
  }

  /**
   * Checks if name matches search criteria using individual and combined word matching with fuzzy search
   * @param {string} name - Name to check
   * @param {string[]} searchWords - Array of words to search for
   * @returns {boolean} True if name matches any individual word or all words together (exact substring or fuzzy match)
   * @description Uses exact substring matching first, then fuzzy matching with 80% similarity threshold for typos/variations
   * @example
   * // Exact matches: "John" finds "John Doe"
   * // Fuzzy matches: "Jon" finds "John Doe", "Smth" finds "Smith"
   */
  private matchesSearch(name: string, searchWords: string[]): boolean {
    const normalizedName = name.toLowerCase();

    const individualMatch = searchWords.some((word) =>
      this.isPartialMatch(normalizedName, word)
    );

    const combinedMatch = searchWords.every((word) =>
      this.isPartialMatch(normalizedName, word)
    );

    return individualMatch || combinedMatch;
  }

  /**
   * Enhanced partial matching with fuzzy search capability
   * @param {string} text - Text to search in
   * @param {string} pattern - Pattern to search for
   * @returns {boolean} True if pattern matches text (substring or fuzzy)
   */
  private isPartialMatch(text: string, pattern: string): boolean {
    if (text.includes(pattern)) return true;
    return this.fuzzyMatch(text, pattern, 0.8);
  }

  /**
   * Simple fuzzy matching using character similarity
   * @param {string} text - Text to search in
   * @param {string} pattern - Pattern to match
   * @param {number} threshold - Similarity threshold (0-1)
   * @returns {boolean} True if similarity exceeds threshold
   */
  private fuzzyMatch(
    text: string,
    pattern: string,
    threshold: number
  ): boolean {
    const words = text.split(/\s+/);
    return words.some((word) => {
      const similarity = this.similarity(word, pattern);
      return similarity >= threshold;
    });
  }

  /**
   * Calculate string similarity using Levenshtein distance
   * @param {string} a - First string
   * @param {string} b - Second string
   * @returns {number} Similarity ratio (0-1)
   */
  private similarity(a: string, b: string): number {
    const matrix = Array(b.length + 1)
      .fill(null)
      .map(() => Array(a.length + 1).fill(null));

    for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= b.length; j++) matrix[j][0] = j;

    for (let j = 1; j <= b.length; j++) {
      for (let i = 1; i <= a.length; i++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1,
          matrix[j - 1][i] + 1,
          matrix[j - 1][i - 1] + cost
        );
      }
    }

    const maxLen = Math.max(a.length, b.length);
    return maxLen === 0 ? 1 : (maxLen - matrix[b.length][a.length]) / maxLen;
  }

  /**
   * Displays search results
   * @param {string} searchPhrase - Original search phrase
   * @param {object} results - Search results object
   */
  private displayResults(searchPhrase: string, results: any): void {
    Logger.separator();
    Logger.success(`Search Results for: "${searchPhrase}"`);
    Logger.separator();

    if (results.jsonFiles.length > 0) {
      Logger.info("📄 JSON Files:");
      for (const result of results.jsonFiles) {
        Logger.info(`  ${result.file} (${result.matches.length} matches):`);
        for (const match of result.matches) {
          Logger.info(`    • ${match}`);
        }
      }
    } else {
      Logger.info("📄 No matches found in JSON files");
    }

    Logger.separator();

    if (results.spreadsheet.length > 0) {
      Logger.info(`📊 Spreadsheet (${results.spreadsheet.length} matches):`);
      for (const match of results.spreadsheet) {
        Logger.info(`  • ${match}`);
      }
    } else {
      Logger.info("📊 No matches found in spreadsheet");
    }

    Logger.separator();

    const totalMatches =
      results.jsonFiles.reduce(
        (sum: number, file: any) => sum + file.matches.length,
        0
      ) + results.spreadsheet.length;
    Logger.success(`Total matches found: ${totalMatches}`);
  }
}

/**
 * Main function to handle CLI execution
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    Logger.error('Usage: npm run search "Search Phrase"');
    Logger.info('Example: npm run search "John Doe"');
    process.exit(1);
  }

  const searchPhrase = args.join(" ");
  const searchService = new SearchService();

  try {
    await searchService.search(searchPhrase);
  } catch (error) {
    Logger.error("Search failed", error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

export { SearchService };
