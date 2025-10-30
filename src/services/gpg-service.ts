import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { Logger } from "../utils/logger";

/**
 * Handles GPG encryption and decryption operations for secure file processing
 * @description Provides secure file operations with temporary file management
 * and automatic cleanup for handling encrypted spreadsheets and sensitive data
 */
export class GPGService {
  private static readonly TEMP_SUFFIX = ".tmp.decrypted";

  /**
   * Decrypts GPG-encrypted file using system GPG command with input validation
   * @param {string} encryptedPath - Path to encrypted .gpg file (validated for command injection)
   * @param {string} [passphrase] - Optional passphrase for decryption (validated for command injection)
   * @returns {Promise<string>} Path to temporary decrypted file
   * @throws {Error} When GPG decryption fails or invalid characters detected in inputs
   * @description Creates temporary decrypted file with .tmp.decrypted suffix.
   * Validates inputs to prevent command injection attacks by blocking dangerous characters.
   */
  static async decryptFile(
    encryptedPath: string,
    passphrase?: string
  ): Promise<string> {
    if (
      encryptedPath.includes('"') ||
      encryptedPath.includes(";") ||
      encryptedPath.includes("|")
    ) {
      throw new Error("Invalid characters in file path");
    }
    if (
      passphrase &&
      (passphrase.includes('"') ||
        passphrase.includes(";") ||
        passphrase.includes("|"))
    ) {
      throw new Error("Invalid characters in passphrase");
    }

    const decryptedPath = encryptedPath + GPGService.TEMP_SUFFIX;

    try {
      const passphraseArg = passphrase
        ? `--batch --yes --passphrase "${passphrase}"`
        : "--batch --yes";
      const command = `gpg ${passphraseArg} --decrypt "${encryptedPath}" > "${decryptedPath}"`;

      execSync(command, { stdio: "pipe" });
      Logger.info(`Decrypted spreadsheet: ${path.basename(encryptedPath)}`);

      return decryptedPath;
    } catch (error) {
      throw new Error(`Failed to decrypt file: ${error}`);
    }
  }

  /**
   * Encrypts file using GPG with specified recipient
   * @param {string} decryptedPath - Path to file to encrypt
   * @param {string} originalPath - Output path for encrypted file
   * @param {string} [recipient] - GPG recipient, defaults to self
   * @returns {Promise<void>}
   * @throws {Error} When GPG encryption fails
   * @description Encrypts file and overwrites original encrypted file
   */
  static async encryptFile(
    decryptedPath: string,
    originalPath: string,
    recipient?: string
  ): Promise<void> {
    try {
      const recipientArg = recipient
        ? `--recipient "${recipient}"`
        : "--default-recipient-self";
      const command = `gpg --batch --yes --trust-model always ${recipientArg} --encrypt --output "${originalPath}" "${decryptedPath}"`;

      execSync(command, { stdio: "pipe" });
      Logger.info(`Re-encrypted spreadsheet: ${path.basename(originalPath)}`);
    } catch (error) {
      throw new Error(`Failed to encrypt file: ${error}`);
    }
  }

  /**
   * Safely removes temporary decrypted file
   * @param {string} tempPath - Path to temporary file to remove
   * @returns {Promise<void>}
   * @description Removes temporary file if it exists, logs warnings on failure
   */
  static async cleanupTempFile(tempPath: string): Promise<void> {
    try {
      if (fs.existsSync(tempPath)) {
        fs.unlinkSync(tempPath);
      }
    } catch (error) {
      Logger.warn(`Failed to cleanup temp file: ${tempPath}`, String(error));
    }
  }
}
