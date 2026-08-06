export interface ScrapedDocument {
  document_key: string; // Format: linkedin-author-publishedAt-content_hash[:6] example: "linkedin-williamhgates-2026-08-01-20f90347"
  title: string;
  author: string;
  published_at: string; // example : '2026-07-12T11:46:27.509Z'
  content: string;
  content_hash: string; // SHA-256 hex string
}

export type SourceType = 'linkedin' | 'rss' | 'file' | 'web_search' | 'facebook';

// Watermark map: profile slug -> most recent known document_key (or null if none)
export type WatermarkMap = Record<string, string | null>;
