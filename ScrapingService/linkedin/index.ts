import { linkedin_scraper } from "./main_scraper.ts";
import { closeDbPool } from "./db_api.ts";
import "dotenv/config"; 
import process from "process";
/**
 * This file is purely for unit tests, we never use it, we generally scrape by reading off messages from rabbitmq
 */
/**
 * Profiles to scrape, as LinkedIn vanity slugs (the part after linkedin.com/in/).
 * e.g. "https://www.linkedin.com/in/williamhgates/" -> "williamhgates"
 *
 * Provide them via the TARGET_PROFILES env var (comma-separated), or edit the fallback list below.
 */
const TARGET_PROFILES: string[] = (
  process.env.TARGET_PROFILES?.split(",").map((p) => p.trim()).filter(Boolean) ?? [
    "williamhgates",
  ]
);

async function main() {
  console.log(`[MAIN] Starting LinkedIn scraper for profiles: ${TARGET_PROFILES.join(", ")}`);
  try {
    await linkedin_scraper(TARGET_PROFILES);
  } finally {
    await closeDbPool();
  }
}

main().catch((err) => {
  console.error("[MAIN] Fatal error:", err);
  process.exitCode = 1;
});
