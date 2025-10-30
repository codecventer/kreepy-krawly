import fs from "fs";
import dotenv from "dotenv";
import { SiteConfig } from "../types/interfaces";
import { ConfigurationError } from "../utils/errors";
import { validateFilePath } from "../utils/validators";
import { ConfigValidator } from "../utils/config-validator";

dotenv.config();

/**
 * Handles configuration loading and validation
 * @description Manages loading site configurations from JSON files with comprehensive
 * validation including file existence, JSON parsing, and schema validation
 */
export class ConfigLoader {
  /**
   * Loads and validates configuration from file
   * @returns {Promise<SiteConfig[]>} Array of validated site configurations
   * @throws {ConfigurationError} When CONFIG_PATH missing, file not found, or invalid JSON
   * @description Reads configuration file specified by CONFIG_PATH environment variable,
   * parses JSON content, and validates against schema requirements
   */
  async loadConfig(): Promise<SiteConfig[]> {
    const configPathEnv = process.env.CONFIG_PATH || "";
    if (!configPathEnv) {
      throw new ConfigurationError("CONFIG_PATH environment variable required");
    }

    const configPath = validateFilePath(configPathEnv);
    try {
      await fs.promises.access(configPath);
    } catch {
      throw new ConfigurationError(
        `Config file not found: ${configPath}`,
        configPath
      );
    }

    let configData: SiteConfig[];
    try {
      const configContent = await fs.promises.readFile(configPath, "utf-8");
      configData = JSON.parse(configContent);
      ConfigValidator.validateConfigs(configData);
    } catch (error) {
      if (error instanceof ConfigurationError) throw error;
      throw new ConfigurationError(
        `Invalid JSON in config file: ${configPath}`,
        configPath
      );
    }

    return configData;
  }
}
