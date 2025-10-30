import { Page } from "puppeteer";

/**
 * Detects Cloudflare challenge pages by analyzing page title and content
 * @param {Page} page - Puppeteer page instance to analyze
 * @returns {Promise<boolean>} True if Cloudflare challenge detected, false otherwise
 * @description Checks for common Cloudflare challenge indicators like "Just a moment" title
 * and challenge form elements in page content
 */
export async function detectCloudflareChallenge(page: Page): Promise<boolean> {
  try {
    const title = await page.title();
    const content = await page.content();

    if (
      /Just a moment/i.test(title) ||
      /cf-browser-verification|challenge-form/i.test(content)
    ) {
      return true;
    }
  } catch (error) {
    console.error("Error detecting Cloudflare:", error);
  }
  return false;
}
