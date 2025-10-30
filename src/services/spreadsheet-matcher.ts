import dotenv from "dotenv";
import * as ExcelJS from "exceljs";
import { Logger } from "../utils/logger";
import { GPGService } from "./gpg-service";
import { PageNames } from "../types/interfaces";
import { validateFilePath } from "../utils/validators";

dotenv.config();

/**
 * Handles filtering scraped data against Excel spreadsheet entries
 * @description Provides Excel file processing with GPG encryption support,
 * case-insensitive matching, and alternative name handling for data deduplication
 */
export class SpreadsheetMatcher {
  /**
   * Filters scraped names against Excel spreadsheet data to remove matches
   * @param {PageNames[]} allPages - Array of scraped page data to filter
   * @returns {Promise<PageNames[]>} Filtered pages with matching names removed
   * @throws {Error} When sheet index out of bounds
   * @description Reads Excel file specified by SPREADSHEET_FILE env var with sheet index validation,
   * compares names case-insensitively with alternative names separated by '/', removes matches,
   * and filters out empty pages. Returns original data if no spreadsheet configured.
   */
  async processMatches(allPages: PageNames[]): Promise<PageNames[]> {
    const filePath = process.env.SPREADSHEET_FILE || "";
    if (!filePath) return allPages;

    let decryptedPath: string | null = null;

    try {
      const safePath = validateFilePath(filePath, process.cwd());
      const workbook = new ExcelJS.Workbook();

      const isEncrypted = safePath.endsWith(".gpg");
      let workbookPath = safePath;

      if (isEncrypted) {
        const passphrase = process.env.GPG_PASSPHRASE;
        decryptedPath = await GPGService.decryptFile(safePath, passphrase);
        workbookPath = decryptedPath;
      }

      await workbook.xlsx.readFile(workbookPath);

      const sheetIndex = Number(process.env.SPREADSHEET_SHEET || 0);
      if (sheetIndex < 0 || sheetIndex >= workbook.worksheets.length) {
        throw new Error(
          `Sheet index ${sheetIndex} out of bounds. Available sheets: ${workbook.worksheets.length}`
        );
      }

      const worksheet = workbook.worksheets[sheetIndex];
      if (!worksheet.actualRowCount) {
        throw new Error(`No data found in worksheet '${worksheet.name}'`);
      }

      const nameToPageIdx: Map<string, { pageIdx: number; nameIdx: number }> =
        new Map();
      allPages.forEach((page, pageIdx) => {
        page.names.forEach((name, nameIdx) => {
          const cleanName = name
            .replace(/^\d+\.\s*/, "")
            .trim()
            .toLowerCase();
          nameToPageIdx.set(cleanName, { pageIdx, nameIdx });
        });
      });

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        row.eachCell((cell) => {
          const value = cell.text?.trim() || "";
          if (value) {
            const alternatives = value
              .split("/")
              .map((v) => v.trim().toLowerCase())
              .filter(Boolean);
            for (const alt of alternatives) {
              const match = nameToPageIdx.get(alt.toLowerCase());
              if (match) {
                Logger.info(`Sheet match: ${alt} from ${value}`);
                const { pageIdx, nameIdx } = match;
                delete allPages[pageIdx].names[nameIdx];
              }
            }
          }
        });
      });

      allPages.forEach((page) => {
        page.names = page.names.filter((name) => name !== undefined);
      });

      const filteredPages = allPages.filter(
        (page: PageNames) => page.names.length > 0
      );

      if (decryptedPath) {
        const recipient = process.env.GPG_RECIPIENT;
        if (recipient) {
          await GPGService.encryptFile(decryptedPath, safePath, recipient);
        }
        await GPGService.cleanupTempFile(decryptedPath);
      }

      return filteredPages;
    } catch (error) {
      if (decryptedPath) {
        await GPGService.cleanupTempFile(decryptedPath);
      }
      Logger.error("Failed to process spreadsheet matches", error);
      return allPages;
    }
  }
}
