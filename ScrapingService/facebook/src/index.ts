import { facebook_scraper } from "../main_scraper.ts";
import { closeDbPool } from "./db_api.ts";

/**
just for testing
 */
const TARGET_PROFILES: string[] = (
  process.env.TARGET_PROFILES?.split(",").map((p) => p.trim()).filter(Boolean) ?? [
    "zuck",
  ]
);

async function main() {
  console.log(`[MAIN] Starting Facebook scraper for profiles: ${TARGET_PROFILES.join(", ")}`);
  try {
    await facebook_scraper(TARGET_PROFILES);
  } finally {
    await closeDbPool();
  }
}

main().catch((err) => {
  console.error("[MAIN] Fatal error:", err);
  process.exitCode = 1;
});
