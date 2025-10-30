import fs from "fs";
import path from "path";
import { sanitizeForLog } from "./validators";

/**
 * Centralized logging utility with file output and sanitization
 * @description Provides structured logging with daily file rotation, emoji prefixes,
 * and automatic sanitization to prevent log injection attacks
 */
export class Logger {
  private static logFile: string = path.join(
    process.cwd(),
    "logs",
    `scraper-${new Date().toISOString().split("T")[0]}.log`
  );

  /**
   * Writes log message to daily log file with timestamp
   * @param {string} message - Message to write to log file
   * @returns {void}
   * @description Appends timestamped message to daily log file, creates directory if needed
   */
  private static writeToFile(message: string): void {
    try {
      fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
      fs.appendFileSync(
        this.logFile,
        `${new Date().toISOString()} ${message}\n`
      );
    } catch {}
  }
  /**
   * Logs error message with optional error details to console and file
   * @param {string} message - Error message to display
   * @param {any} [error] - Optional error object, string, or details (automatically sanitized before logging)
   * @returns {void}
   * @description Outputs error with ❌ emoji prefix to console and appends to daily log file.
   * Error parameter sanitized to prevent log injection attacks.
   * @example
   * Logger.error('Database connection failed', dbError);
   * Logger.error('Simple error message');
   */
  static error(message: string, error?: any): void {
    const logMessage = `❌\t${message}${
      error ? ` ${sanitizeForLog(error)}` : ""
    }`;
    console.error(logMessage);
    this.writeToFile(logMessage);
  }

  /**
   * Logs warning message with optional details to console and file
   * @param {string} message - Warning message to display
   * @param {string} [details] - Optional additional details (sanitized before logging)
   * @returns {void}
   * @description Outputs warning with ⚠️ emoji prefix to console and appends to daily log file.
   * Details parameter sanitized to prevent log injection attacks.
   */
  static warn(message: string, details?: string): void {
    const logMessage = `⚠️\t${message}${
      details ? ` ${sanitizeForLog(details)}` : ""
    }`;
    console.warn(logMessage);
    this.writeToFile(logMessage);
  }

  /**
   * Logs informational message with sanitization to console and file
   * @param {string} message - Information message to display (sanitized before logging)
   * @returns {void}
   * @description Outputs info with ℹ️ emoji prefix to console and appends to daily log file.
   * Message sanitized to prevent log injection attacks.
   */
  static info(message: string): void {
    const logMessage = `ℹ️\t${sanitizeForLog(message)}`;
    console.log(logMessage);
    this.writeToFile(logMessage);
  }

  /**
   * Logs success message with sanitization to console and file
   * @param {string} message - Success message to display (sanitized before logging)
   * @returns {void}
   * @description Outputs success with ✅ emoji prefix to console and appends to daily log file.
   * Message sanitized to prevent log injection attacks.
   */
  static success(message: string): void {
    const logMessage = `✅\t${sanitizeForLog(message)}`;
    console.log(logMessage);
    this.writeToFile(logMessage);
  }

  /**
   * Writes empty lines to console and log file for section separation
   * @returns {void}
   * @description Adds visual separation between log sections
   */
  static separator(): void {
    console.log("\n");
    fs.appendFileSync(this.logFile, "\n\n");
  }
}
