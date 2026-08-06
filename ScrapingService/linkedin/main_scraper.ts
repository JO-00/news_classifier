// main_scraper.ts
import { scrapePosts } from "./worker.ts";
import { update_db, get_most_recent_document } from "./db_api.ts";



export async function linkedin_scraper(TARGET_PROFILES : Array<string>) {
  const profileWatermarks: Record<string, string | null> = {};

  // 1. Fetch current watermarks from DB for all targets
  for (const profile of TARGET_PROFILES) {
    const lastKey = await get_most_recent_document(profile, 'linkedin');
    profileWatermarks[profile] = lastKey;
  }

  // 2. Run single browser session for all profiles
  const posts = await scrapePosts(profileWatermarks);

  // 3. Batch insert/upsert new posts into DB
  if (posts && posts.length > 0) {
    console.log(`\n[ORCHESTRATOR] Upserting ${posts.length} document(s) into database...`);
    console.log(posts);
    await update_db(posts, 'linkedin');
  } else {
    console.log('\n[ORCHESTRATOR] 💤 Everything up-to-date across all profiles.');
  }
}
