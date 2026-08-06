import pg from "pg";
import type { ScrapedDocument, SourceType } from "../types.ts";
import dotenv from 'dotenv';
dotenv.config();

const { Pool } = pg;

let pool: pg.Pool | null = null;

function getPool(): pg.Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is not set.");
    }
    pool = new Pool({ connectionString });
  }
  return pool;
}

/**
 * Ensures a row exists in `sources` for (type, profile_name) and returns its id.
 */
async function getOrCreateSourceId(type: SourceType, profileName: string): Promise<number> {
  const db = getPool();

  const upsert = await db.query<{ id: number }>(
    `INSERT INTO sources (type, profile_name)
     VALUES ($1, $2)
     ON CONFLICT (type, profile_name) DO UPDATE SET type = EXCLUDED.type
     RETURNING id`,
    [type, profileName]
  );

  return upsert.rows[0].id;
}

/**
 * Returns the document_key of the most recently published document we already have stored
 * for the given profile/source type, or null if we have none (or the source doesn't exist yet).
 * This is used by the scraper as a "watermark" to know where to stop.
 */
export async function get_most_recent_document(
  profileName: string,
  type: SourceType
): Promise<string | null> {
  const db = getPool();

  const sourceResult = await db.query<{ id: number }>(
    `SELECT id FROM sources WHERE type = $1 AND profile_name = $2`,
    [type, profileName]
  );

  if (sourceResult.rowCount === 0) {
    return null;
  }

  const sourceId = sourceResult.rows[0].id;

  const docResult = await db.query<{ document_key: string }>(
    `SELECT document_key
     FROM documents
     WHERE source_id = $1
     ORDER BY published_at DESC
     LIMIT 1`,
    [sourceId]
  );

  return docResult.rowCount === 0 ? null : docResult.rows[0].document_key;
}

/**
 * Batch upserts scraped documents. `posts[i].author` is used as the profile_name to
 * look up / create the corresponding `sources` row.
 */
export async function update_db(posts: ScrapedDocument[], type: SourceType): Promise<void> {
  if (posts.length === 0) return;

  const db = getPool();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    // Cache source ids per author within this batch to avoid redundant round trips.
    const sourceIdCache = new Map<string, number>();

    for (const post of posts) {
      let sourceId = sourceIdCache.get(post.author);
      if (post.content.length < 50) continue;
      if (sourceId === undefined) {
        sourceId = await getOrCreateSourceId(type, post.author);
        sourceIdCache.set(post.author, sourceId);
      }

      await client.query(
        `INSERT INTO documents (document_key, source_id, title, author, published_at, content, content_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (document_key) DO UPDATE SET
           title = EXCLUDED.title,
           content = EXCLUDED.content,
           content_hash = EXCLUDED.content_hash,
           published_at = EXCLUDED.published_at,
           updated_at = NOW()`,
        [
          post.document_key,
          sourceId,
          post.title,
          post.author,
          post.published_at,
          post.content,
          post.content_hash,
        ]
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/** Optional: call at process exit to close the pool cleanly. */
export async function closeDbPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
