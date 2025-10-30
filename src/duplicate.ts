#!/usr/bin/env node

import { join } from "path";
import dotenv from "dotenv";
import * as ExcelJS from "exceljs";
import { readdir, readFile } from "fs/promises";
import { GPGService } from "./services/gpg-service";
import { validateFilePath } from "./utils/validators";

dotenv.config();

/**
 * Finds duplicate names across JSON files, within individual files, and in encrypted spreadsheets
 * @param {string} outputDir - Directory containing JSON output files
 * @param {string} assetsDir - Directory containing encrypted spreadsheet files
 * @returns {Promise<Map<string, string[]>>} Map of duplicate names to their source files
 * @description Scans all JSON files for cross-file and internal duplicates, processes encrypted
 * spreadsheets with GPG decryption, handles alternative names separated by '/', and validates
 * file paths for security. Internal duplicates are marked with '(internal)' suffix.
 */
export async function findDuplicates(
  outputDir: string = process.env.OUTPUT_DIRECTORY || "",
  assetsDir: string = process.env.ASSETS_DIRECTORY || ""
): Promise<Map<string, string[]>> {
  if (!outputDir || !assetsDir) {
    throw new Error("Output directory and assets directory must be specified.");
  }

  const duplicates = new Map<string, string[]>();
  const allNames = new Map<string, string[]>();

  try {
    const files = await readdir(outputDir);
    const jsonFiles = files.filter((file) => file.endsWith(".json"));

    for (const file of jsonFiles) {
      const content = await readFile(join(outputDir, file), "utf-8");
      const data = JSON.parse(content);

      if (Array.isArray(data)) {
        const fileNames = new Set<string>();
        for (const page of data) {
          if (page.names && Array.isArray(page.names)) {
            for (const name of page.names) {
              if (fileNames.has(name)) {
                if (!allNames.has(name)) {
                  allNames.set(name, []);
                }
                allNames.get(name)!.push(`${file} (internal)`);
              } else {
                fileNames.add(name);
                if (!allNames.has(name)) {
                  allNames.set(name, []);
                }
                allNames.get(name)!.push(file);
              }
            }
          }
        }
      }
    }

    const assetFiles = await readdir(assetsDir);
    const spreadsheetFile = assetFiles.find(
      (file) => file.endsWith(".xlsx.gpg") || file.endsWith(".xlsx")
    );

    if (spreadsheetFile) {
      const spreadsheetPath = validateFilePath(
        join(assetsDir, spreadsheetFile),
        process.cwd()
      );
      const workbook = new ExcelJS.Workbook();
      let decryptedPath: string | null = null;

      try {
        if (spreadsheetFile.endsWith(".gpg")) {
          decryptedPath = await GPGService.decryptFile(spreadsheetPath);
          await workbook.xlsx.readFile(decryptedPath);
        } else {
          await workbook.xlsx.readFile(spreadsheetPath);
        }

        const worksheet = workbook.worksheets[0];
        worksheet.eachRow((row) => {
          row.eachCell((cell) => {
            const value = cell.text?.trim();
            if (value) {
              const names = value.split("/").map((n) => n.trim());
              for (const name of names) {
                if (!allNames.has(name)) {
                  allNames.set(name, []);
                }
                allNames.get(name)!.push("spreadsheet");
              }
            }
          });
        });
      } finally {
        if (decryptedPath) {
          await GPGService.cleanupTempFile(decryptedPath);
        }
      }
    }

    for (const [name, files] of allNames) {
      if (files.length > 1) {
        duplicates.set(name, [...new Set(files)]);
      }
    }
  } catch (error) {
    console.error("Error finding duplicates:", error);
  }

  return duplicates;
}

/**
 * Reports duplicate names found across all sources with console output
 * @param {string} [outputDir] - Optional output directory path
 * @param {string} [assetsDir] - Optional assets directory path
 * @returns {Promise<void>}
 * @description Executes duplicate detection and displays results in console format,
 * showing count of duplicates and which files contain each duplicate name
 */
export async function reportDuplicates(
  outputDir?: string,
  assetsDir?: string
): Promise<void> {
  const duplicates = await findDuplicates(outputDir, assetsDir);

  if (duplicates.size === 0) {
    console.log("No duplicates found.");
    return;
  }

  console.log(`Found ${duplicates.size} duplicates:`);
  for (const [name, files] of duplicates) {
    console.log(`"${name}" appears in: ${files.join(", ")}`);
  }
}
