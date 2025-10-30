import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { Logger } from "../utils/logger";
import { PageNames } from "../types/interfaces";
import { validateFilePath } from "../utils/validators";

dotenv.config();

export class FileManager {
  /**
   * Saves data to JSON file with path validation and pretty formatting
   * @param {string} filePath - Path where file will be saved (validated for security)
   * @param {any} data - Data to be saved as JSON (will be stringified with 2-space indentation)
   * @returns {Promise<void>}
   * @throws {Error} When path validation fails or file write operation fails
   * @example
   * await fileManager.saveData('./output.json', { names: ['John', 'Jane'] });
   */
  async saveData(filePath: string, data: any): Promise<void> {
    try {
      const validatedPath = validateFilePath(filePath);
      await fs.promises.writeFile(validatedPath, JSON.stringify(data, null, 2));
    } catch (error) {
      Logger.error(`Failed to save data to ${filePath}`, error);
      throw error;
    }
  }

  /**
   * Loads and parses JSON data from file with path validation and specific error handling
   * @template T - Type of expected data structure
   * @param {string} filePath - Path to file to load (validated for security)
   * @returns {Promise<T | null>} Parsed data or null if file doesn't exist
   * @throws {Error} For filesystem errors other than file not found (ENOENT) or path validation failures
   * @description Validates file path, returns null for missing files, throws for other errors like permission issues
   */
  async loadData<T>(filePath: string): Promise<T | null> {
    try {
      const validatedPath = validateFilePath(filePath);
      const content = await fs.promises.readFile(validatedPath, "utf-8");
      return JSON.parse(content);
    } catch (error: any) {
      if (error.code === "ENOENT") {
        return null;
      }
      Logger.error(`Failed to load data from ${filePath}`, error);
      throw error;
    }
  }

  /**
   * Checks if file exists at specified path with path validation
   * @param {string} filePath - Path to check for file existence (validated for security)
   * @returns {Promise<boolean>} True if file exists, false otherwise
   * @throws {Error} When path validation fails
   */
  async fileExists(filePath: string): Promise<boolean> {
    try {
      const validatedPath = validateFilePath(filePath);
      await fs.promises.access(validatedPath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Generates safe output filename based on base URL
   * @param {string} baseUrl - Base URL to derive filename from
   * @returns {string} Validated file path for output
   * @description Creates sanitized filename from hostname, removes www and .com,
   * and applies path validation for security
   */
  generateOutputFileName(baseUrl: string): string {
    try {
      const url = new URL(baseUrl);
      let hostname = url.hostname
        .replace(/^www\./, "")
        .replace(/\.[a-z]{2,}(\.[a-z]{2})?$/i, "");
      const safeHostname = hostname.replace(/[^a-zA-Z0-9-_]/g, "_");
      const filename = `${safeHostname}_names.json`;

      const outputDir = process.env.OUTPUT_DIRECTORY || "";
      if (outputDir) {
        return validateFilePath(filename, path.resolve(outputDir));
      }
      return validateFilePath(filename, process.cwd());
    } catch (error) {
      Logger.warn(
        "Failed to generate output filename, using default",
        String(error)
      );
      return validateFilePath("output_names.json", process.cwd());
    }
  }

  /**
   * Saves unique page names from provided list of pages to master file specified by `MASTER_PATH` environment variable.
   *
   * - If `MASTER_PATH` not set or invalid, update skipped and log message emitted.
   * - Loads existing names from master file (if present), and appends any new, unique names from `allPages`.
   * - Creates master file directory if it does not exist.
   * - Logs update or any errors encountered during process.
   * @param allPages - An array of `PageNames` objects, each containing list of page names to be merged into master file.
   * @returns Promise that resolves when operation complete.
   */
  async saveToMaster(allPages: PageNames[]): Promise<void> {
    const masterPathEnv = process.env.MASTER_PATH || "";

    if (!masterPathEnv || masterPathEnv.toString().trim() === "") {
      Logger.info("MASTER_PATH not set; skipping master file update");
      return;
    }

    let masterPath: string;
    try {
      masterPath = validateFilePath(masterPathEnv, process.cwd());
    } catch (err) {
      Logger.warn(
        "Invalid MASTER_PATH environment variable; skipping master file update",
        String(err)
      );
      return;
    }

    try {
      let existingNames: string[] = [];
      const existingData = await this.loadData<{ names: string[] }>(masterPath);
      if (existingData) {
        existingNames = existingData.names || [];
      }

      const existingSet = new Set(existingNames);
      const newNames: string[] = [];

      for (const page of allPages) {
        for (const name of page.names) {
          if (!existingSet.has(name)) {
            newNames.push(name);
          }
        }
      }

      if (newNames.length > 0) {
        await fs.promises.mkdir(path.dirname(masterPath), { recursive: true });
        await this.saveData(masterPath, {
          names: [...existingNames, ...newNames],
        });
        Logger.info(`Master file updated: 📄 ${masterPath}`);
      }
    } catch (error) {
      Logger.error("Failed to update master file", error);
    }
  }

  /**
   * Saves scraping results to both master file and site-specific output file with duplicate prevention
   * @param {any} config - Site configuration containing baseUrl
   * @param {PageNames[]} allPages - Array of scraped page data
   * @returns {Promise<void>}
   * @throws {Error} When save operation fails
   * @description Updates master file with unique names and saves/appends to site-specific file with duplicate filtering
   */
  async saveResults(config: any, allPages: PageNames[]): Promise<void> {
    try {
      const sortedPages = allPages.sort((a, b) => a.page - b.page);
      await this.saveToMaster(sortedPages);

      const outputFileName = this.generateOutputFileName(config.baseUrl);
      const outputPath = path.resolve(outputFileName);

      if (await this.fileExists(outputPath)) {
        const existingData =
          (await this.loadData<PageNames[]>(outputPath)) || [];
        const pageMap = new Map<number, string[]>();

        existingData.forEach((page) => {
          pageMap.set(page.page, [...page.names]);
        });

        const allExistingNames = new Set(
          existingData.flatMap((page) =>
            page.names.map((name) => name.toLowerCase())
          )
        );

        sortedPages.forEach((newPage) => {
          const existingNames = pageMap.get(newPage.page) || [];
          const uniqueNewNames = newPage.names.filter(
            (name) => !allExistingNames.has(name.toLowerCase())
          );
          if (uniqueNewNames.length > 0) {
            pageMap.set(newPage.page, [...existingNames, ...uniqueNewNames]);
            uniqueNewNames.forEach((name) =>
              allExistingNames.add(name.toLowerCase())
            );
          }
        });

        const mergedData = Array.from(pageMap.entries())
          .map(([page, names]) => {
            const uniqueNames = [...new Set(names)];
            return { page, names: uniqueNames };
          })
          .filter((page) => page.names.length > 0)
          .sort((a, b) => a.page - b.page);

        await this.saveData(outputPath, mergedData);
        Logger.info("File updated if new unique entries found");
      } else {
        Logger.info(`Creating new file with ${allPages.length} entries`);
        await this.saveData(outputPath, sortedPages);
      }

      Logger.success(`Results saved to: 📄 ${outputFileName}`);
    } catch (error) {
      Logger.error("Failed to save results", error);
      throw error;
    }
  }
}
