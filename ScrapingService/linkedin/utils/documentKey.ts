import { createHash } from "node:crypto";

export function sha256Hex(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * Builds the document_key in the required format:
 *   linkedin-<author>-<YYYY-MM-DD>-<content_hash[:6]>
 */
export function buildDocumentKey(author: string, publishedAt: Date, contentHash: string): string {
  const datePart = publishedAt.toISOString().slice(0, 10); // YYYY-MM-DD
  const shortHash = contentHash.slice(0, 6);
  return `linkedin-${author}-${datePart}-${shortHash}`;
}
