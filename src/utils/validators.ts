import path from "path";

/**
 * Sanitizes input for safe logging by removing/encoding dangerous characters
 * @param {any} input - Input value to sanitize (any type will be converted to string)
 * @returns {string} Sanitized string safe for logging (max 1000 chars)
 * @description Prevents log injection attacks by removing control characters,
 * newlines, and limiting length. Converts null/undefined to "null".
 * @example
 * sanitizeForLog("Hello\nWorld") // Returns "Hello World"
 * sanitizeForLog(null) // Returns "null"
 */
export function sanitizeForLog(input: any): string {
  if (input == null) return "null";
  return String(input)
    .replace(/[\r\n]/g, " ")
    .replace(/[\x00-\x1f\x7f-\x9f]/g, "")
    .substring(0, 1000);
}

/**
 * Validates URL to prevent SSRF attacks by blocking private IPs and restricting protocols
 * @param {string} url - URL string to validate
 * @returns {void}
 * @throws {Error} With specific messages: "Invalid URL format", "SSRF protection", or "Protocol validation failed"
 * @description Provides specific error messages for different validation failures:
 * - Invalid URL format for malformed URLs
 * - SSRF protection for private IPs/localhost (10.x, 192.168.x, 172.16-31.x, localhost)
 * - Protocol validation for non-HTTP(S) protocols
 * @example
 * validateUrl("https://example.com") // Passes validation
 * validateUrl("http://localhost") // Throws "SSRF protection" error
 * validateUrl("ftp://example.com") // Throws "Protocol validation failed" error
 */
export function validateUrl(url: string): void {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch (error) {
    throw new Error(`Invalid URL format: ${sanitizeForLog(url)}`);
  }

  const hostname = parsedUrl.hostname;
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname.startsWith("10.") ||
    hostname.startsWith("192.168.") ||
    hostname.match(/^172\.(1[6-9]|2[0-9]|3[01])\./) ||
    hostname.startsWith("169.254.") ||
    hostname === "::1"
  ) {
    throw new Error(
      `SSRF protection: Blocked private IP/localhost: ${hostname}`
    );
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error(
      `Protocol validation failed: Only HTTP/HTTPS allowed, got ${parsedUrl.protocol}`
    );
  }
}

/**
 * Validates file paths to prevent path traversal attacks while allowing relative paths
 * @param {string} filePath - File path to validate (relative or absolute)
 * @param {string} [baseDir=process.cwd()] - Base directory to resolve relative paths against
 * @returns {string} Absolute resolved file path within base directory
 * @throws {Error} When path contains traversal attempts or resolves outside base directory
 * @description Prevents directory traversal attacks by blocking ".." sequences and
 * ensuring resolved path stays within base directory boundaries.
 * @example
 * validateFilePath("config.json") // Returns "/cwd/config.json"
 * validateFilePath("../../../etc/passwd") // Throws error
 * validateFilePath("subdir/file.txt", "/safe") // Returns "/safe/subdir/file.txt"
 */
export function validateFilePath(
  filePath: string,
  baseDir: string = process.cwd()
): string {
  if (!filePath || typeof filePath !== "string") {
    throw new Error("Invalid file path provided");
  }

  if (filePath.includes("..")) {
    throw new Error("Path traversal attempt detected");
  }

  const resolvedPath = path.resolve(baseDir, filePath);
  if (!resolvedPath.startsWith(path.resolve(baseDir))) {
    throw new Error("Path traversal attempt detected");
  }

  return resolvedPath;
}
