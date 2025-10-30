import { SiteConfig } from "../types/interfaces";
import { ConfigurationError } from "./errors";

export class ConfigValidator {
  /**
   * Validates individual site configuration object
   * @param {SiteConfig} config - Site configuration to validate
   * @param {number} index - Configuration index for error reporting
   * @returns {void}
   * @throws {ConfigurationError} When validation fails with specific field errors
   * @description Validates required fields, types, URL formats, and selectors array structure.
   * Ensures selectors array non-empty and contains valid element/tag pairs when present.
   */
  static validateSiteConfig(config: SiteConfig, index: number): void {
    const prefix = `Config[${index}]`;

    if (typeof config.crawl !== "boolean") {
      throw new ConfigurationError(`${prefix}: 'crawl' must be boolean`);
    }

    if (!config.baseUrl || typeof config.baseUrl !== "string") {
      throw new ConfigurationError(
        `${prefix}: 'baseUrl' required and must be string`
      );
    }

    if (!config.url || typeof config.url !== "string") {
      throw new ConfigurationError(
        `${prefix}: 'url' required and must be string`
      );
    }

    if (
      !config.selectors &&
      (!config.element || typeof config.element !== "string")
    ) {
      throw new ConfigurationError(
        `${prefix}: 'element' or 'selectors' required`
      );
    }

    if (!config.selectors && (!config.tag || typeof config.tag !== "string")) {
      throw new ConfigurationError(
        `${prefix}: 'tag' required when using 'element'`
      );
    }

    try {
      new URL(config.baseUrl);
      new URL(config.url + "1");
    } catch {
      throw new ConfigurationError(`${prefix}: Invalid URL format`);
    }

    if (config.selectors) {
      if (!Array.isArray(config.selectors) || config.selectors.length === 0) {
        throw new ConfigurationError(
          `${prefix}: 'selectors' must be non-empty array`
        );
      }
      config.selectors.forEach((selector, i) => {
        if (!selector.element || !selector.tag) {
          throw new ConfigurationError(
            `${prefix}: selector[${i}] missing element or tag`
          );
        }
      });
    }
  }

  /**
   * Validates array of site configurations
   * @param {SiteConfig[]} configs - Array of site configurations to validate
   * @returns {void}
   * @throws {ConfigurationError} When array invalid or contains invalid configs
   * @description Validates array structure and each enabled configuration
   */
  static validateConfigs(configs: SiteConfig[]): void {
    if (!Array.isArray(configs)) {
      throw new ConfigurationError("Configuration must be an array");
    }

    if (configs.length === 0) {
      throw new ConfigurationError("Configuration array cannot be empty");
    }

    configs.forEach((config, index) => {
      if (config.crawl === true) {
        this.validateSiteConfig(config, index);
      }
    });
  }
}
