import * as cheerio from "cheerio";
import { Logger } from "../utils/logger";

/**
 * Handles HTML parsing and data extraction using Cheerio
 * @description Provides robust HTML parsing with multiple fallback strategies,
 * error handling, and validation for reliable data extraction from web pages
 */
export class HtmlExtractor {
  /**
   * Extracts names from HTML using multiple selectors
   * @param {string} html - HTML content to parse
   * @param {Array<{element: string, tag: string}>} selectors - Array of selector configurations
   * @returns {string[]} Array of extracted names from all selectors
   */
  extractNamesFromSelectors(
    html: string,
    selectors: Array<{ element: string; tag: string }>
  ): string[] {
    const allNames: string[] = [];
    for (const selector of selectors) {
      const names = this.extractNames(html, selector.element, selector.tag);
      allNames.push(...names);
    }
    return Array.from(new Set(allNames));
  }

  /**
   * Extracts names from HTML using CSS selectors and specified attributes
   * @param {string} html - HTML content to parse
   * @param {string} element - CSS selector for target elements
   * @param {string} tag - Attribute name to extract or "text" for text content
   * @returns {string[]} Array of unique extracted names, filtered and deduplicated
   * @description Uses multiple fallback strategies: direct attribute, descendant search,
   * and anchor title extraction. Returns empty array on parsing errors.
   */
  extractNames(html: string, element: string, tag: string): string[] {
    try {
      const $ = cheerio.load(html);
      const names: string[] = [];

      $(element).each((_, el) => {
        let value = "";

        if (tag === "text") {
          value = $(el).clone().children().remove().end().text().trim();
        } else {
          value = ($(el).attr(tag) || "").trim();

          if (!value) {
            value = ($(el).attr(`data-${tag}`) || "").trim();
          }

          if (!value) {
            const descendant = $(el).find(`[${tag}]`).first();
            if (descendant.length) value = (descendant.attr(tag) || "").trim();
          }

          if (!value) {
            const dataDescendant = $(el).find(`[data-${tag}]`).first();
            if (dataDescendant.length)
              value = (dataDescendant.attr(`data-${tag}`) || "").trim();
          }

          if (!value) {
            const anchorTitle = $(el).closest("a").attr("title");
            if (anchorTitle) value = anchorTitle.trim();
          }
        }

        if (
          value &&
          !value.includes("/**") &&
          !value.includes("*/") &&
          !value.includes("@param")
        ) {
          names.push(value);
        }
      });

      return Array.from(new Set(names.filter(Boolean)));
    } catch (error) {
      Logger.error("Failed to extract names from HTML", error);
      return [];
    }
  }

  /**
   * Validates if page content valid and contains expected elements
   * @param {string} html - HTML content to validate
   * @param {string} element - CSS selector to check for element presence
   * @returns {boolean} True if page valid and contains target elements, false if 404 page or missing elements
   * @throws {Error} When HTML parsing fails (returns false instead of throwing)
   * @description Uses optimized regex to check for 404 indicators ("page not found", "404")
   * and ensures target elements exist using Cheerio selector matching.
   * @example
   * const isValid = extractor.validatePageContent(html, 'div.quote');
   * if (!isValid) throw new Error('Page not found or missing elements');
   */
  validatePageContent(html: string, element: string): boolean {
    const $ = cheerio.load(html);
    const notFoundRegex =
      /page[-\s]?not[-\s]?found|404[\s]?not[\s]?found|not[\s]?found/i;
    if (notFoundRegex.test(html)) return false;

    if (!element || element.trim() === "") return true;

    const nodes = $(element);
    if (nodes.length === 0) return false;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i] as any;
      const text = $(node).text().trim();
      if (text) return true;
      const attribs = (node && (node as any).attribs) || {};
      const attrs = Object.keys(attribs);
      for (const a of attrs) {
        if ((attribs[a] || "").toString().trim()) return true;
      }
    }

    return false;
  }
}
