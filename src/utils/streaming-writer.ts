import fs from "fs";
import { PageNames } from "../types/interfaces";

/**
 * Streaming JSON writer for memory-efficient large dataset handling
 * @description Writes JSON data incrementally to avoid memory issues with large datasets
 */
export class StreamingWriter {
  private writeStream: fs.WriteStream;
  private isFirstItem = true;

  constructor(filePath: string) {
    this.writeStream = fs.createWriteStream(filePath);
    this.writeStream.write("[");
  }

  /**
   * Writes page data to stream
   * @param pageData Page data to write
   */
  async writePage(pageData: PageNames): Promise<void> {
    const prefix = this.isFirstItem ? "" : ",";
    this.isFirstItem = false;

    return new Promise((resolve, reject) => {
      this.writeStream.write(`${prefix}${JSON.stringify(pageData)}`, (error) =>
        error ? reject(error) : resolve()
      );
    });
  }

  /**
   * Closes stream and finalizes JSON
   */
  async close(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.writeStream.write("]", (error) => {
        if (error) reject(error);
        else this.writeStream.end(() => resolve());
      });
    });
  }
}
