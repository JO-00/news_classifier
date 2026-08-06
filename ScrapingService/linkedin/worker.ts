import puppeteer, { type Page } from "puppeteer";
import { CONFIG } from "../config.ts";
import { ensureLoggedIn } from "./auth.ts";
import { resolvePublishedAt } from "./utils/relativeTime.ts";
import { sha256Hex, buildDocumentKey } from "./utils/documentKey.ts";
import type { ScrapedDocument, WatermarkMap } from "../types.ts";

interface RawPost {
  content: string;
  timeLabel: string;
  timeAbsoluteHint: string | null;
}

/**
 * Scrapes recent posts for every profile in `profileWatermarks`, stopping early for a given
 * profile as soon as it encounters a post matching that profile's stored watermark
 * (the most recent document_key we already have for it).
 *
 * Runs a single browser session for all profiles, per the orchestrator's contract.
 */
export async function scrapePosts(profileWatermarks: WatermarkMap): Promise<ScrapedDocument[]> {
  const browser = await puppeteer.launch({
    headless: CONFIG.HEADLESS,
    userDataDir: CONFIG.USER_DATA_DIR,
    defaultViewport: { width: 1280, height: 900 },
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const allDocuments: ScrapedDocument[] = [];

  try {
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(CONFIG.NAVIGATION_TIMEOUT_MS);

    await ensureLoggedIn(page);

    for (const [profile, watermark] of Object.entries(profileWatermarks)) {
      console.log(`\n[WORKER] ▶ Scraping profile "${profile}" (watermark: ${watermark ?? "none"})...`);

      try {
        const docs = await scrapeProfile(page, profile, watermark);
        console.log(`[WORKER]   → found ${docs.length} new post(s) for "${profile}".`);
        allDocuments.push(...docs);
      } catch (err) {
        console.error(`[WORKER]   ✖ Failed to scrape "${profile}": ${(err as Error).message}`);
        // Keep going with the other profiles rather than aborting the whole run.
      }
    }
  } finally {
    await browser.close();
  }

  return allDocuments;
}

export async function profileExists(page: Page): Promise<boolean> {
  return await page.evaluate(() => {
    const text = document.body.innerText.toLowerCase();
    
    if (
      text.includes('this page doesn’t exist') ||
      text.includes('cette page n’existe pas') ||
      text.includes('veuillez vérifier votre url ou revenir à la page d’accueil linkedin.') ||
      text.includes('page not found') ||
      text.includes('profile unavailable') ||
      text.includes('an error has occurred') ||
      text.includes('we couldn’t find this profile') ||
      text.includes("doesn't exist") ||
      text.includes('not found')
    ) {
      return false;
    }

    // Also check if we got redirected to login
    if (window.location.href.includes('/login') || window.location.href.includes('/signup')) {
      return false;
    }

    // Ensure at least the main feed structure or activity layout is present
    const hasFeedContainer = document.querySelector('main, .scaffold-layout__main, .feed-shared-update-v2, .profile-card');
    return Boolean(hasFeedContainer);
  });
}

async function scrapeProfile(
  page: Page,
  activityUrl: string,
  watermark: string | null
): Promise<ScrapedDocument[]> {

  const response = await page.goto(activityUrl, { waitUntil: "domcontentloaded" });

  if (response && [404, 999].includes(response.status())) {
    console.warn(`[WORKER]   ⚠ Profile "${activityUrl}" returned HTTP ${response.status()}, skipping.`);
    return [];
  }

  if (!(await profileExists(page))) {
    console.warn(`[WORKER]   ⚠ Profile "${activityUrl}" does not exist, skipping.`);
    return [];
  }

  await page.waitForSelector("main", { timeout: CONFIG.NAVIGATION_TIMEOUT_MS }).catch(() => null);

  const collected: RawPost[] = [];
  const seenSignatures = new Set<string>();
  let hitWatermark = false;

  // LinkedIn's activity feed is lazily/virtualized-rendered, so a single "nothing changed"
  // reading right after a scroll is not trustworthy — it can just mean the XHR for the next
  // page of posts hasn't resolved yet. We only conclude the profile is exhausted after several
  // consecutive iterations produce neither new posts nor a taller page.
  const STABLE_ITERATIONS_BEFORE_STOP = 15;
  let stableCount = 0;
  let highestPostCountSeen = 0;

  for (let i = 0; i < CONFIG.MAX_SCROLL_ITERATIONS && !hitWatermark; i++) {
    const batch = await extractVisiblePosts(page);
    highestPostCountSeen = Math.max(highestPostCountSeen, batch.length);

    let newInThisBatch = 0;
    for (const raw of batch) {
      const signature = `${raw.timeLabel}::${raw.content.slice(0, 80)}`;
      if (seenSignatures.has(signature)) continue;
      seenSignatures.add(signature);
      newInThisBatch++;

      const publishedAt = resolvePublishedAt(raw.timeLabel, raw.timeAbsoluteHint, CONFIG.now());
      const contentHash = sha256Hex(raw.content);
      const documentKey = buildDocumentKey(activityUrl, publishedAt, contentHash);

      if (watermark && documentKey === watermark) {
        hitWatermark = true;
        break;
      }

      collected.push(raw);
    }

    if (hitWatermark) break;

    const heightBeforeScroll = await page.evaluate(() => document.body.scrollHeight);

    // Scroll down in a few smaller steps rather than one big jump straight to the bottom.
    // A single jump can overshoot the point where LinkedIn's IntersectionObserver sentinel
    // actually fires, so the "load more" trigger silently never fires and posts stop loading.
    const SCROLL_STEPS = 3;
    for (let step = 0; step < SCROLL_STEPS; step++) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.85));
      await new Promise((resolve) => setTimeout(resolve, CONFIG.SCROLL_PAUSE_MS / SCROLL_STEPS));
    }

    // Give LinkedIn's XHR-based pagination extra time to fetch and render before re-measuring.
    await new Promise((resolve) => setTimeout(resolve, CONFIG.SCROLL_PAUSE_MS));

    const heightAfterScroll = await page.evaluate(() => document.body.scrollHeight);
    const postCountAfterScroll = (await extractVisiblePosts(page)).length;
    highestPostCountSeen = Math.max(highestPostCountSeen, postCountAfterScroll);

    const pageGrewTaller = heightAfterScroll > heightBeforeScroll;
    const madeProgress = pageGrewTaller || newInThisBatch > 0 || postCountAfterScroll > batch.length;

    if (madeProgress) {
      stableCount = 0;
    } else {
      stableCount++;
      console.log(`[WORKER]   … no new posts/growth yet (attempt ${stableCount}/${STABLE_ITERATIONS_BEFORE_STOP}), retrying scroll.`);
    }

    if (stableCount >= STABLE_ITERATIONS_BEFORE_STOP) {
      console.log(
        `[WORKER]   ✓ No new posts or page growth after ${stableCount} consecutive attempts, profile exhausted.`
      );
      break;
    }
  }

  // Convert the raw posts we decided to keep into full ScrapedDocument records.
  const documents: ScrapedDocument[] = collected.map((raw) => {
    const publishedAt = resolvePublishedAt(raw.timeLabel, raw.timeAbsoluteHint, CONFIG.now());
    const contentHash = sha256Hex(raw.content);
    const documentKey = buildDocumentKey(activityUrl, publishedAt, contentHash);

    return {
      document_key: documentKey,
      title: buildTitle(raw.content),
      author: activityUrl,
      published_at: publishedAt.toISOString(),
      content: raw.content,
      content_hash: contentHash,
    };
  });

  return documents;
}

function buildTitle(content: string): string {
  const firstLine = content.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  const MAX_TITLE_LEN = 120;
  return firstLine.length > MAX_TITLE_LEN ? `${firstLine.slice(0, MAX_TITLE_LEN - 1)}…` : firstLine || "Untitled post";
}

/**
 * Pulls all posts currently rendered in the DOM. Selectors target LinkedIn's activity feed
 * post cards; kept defensive (try/catch inside page.evaluate isn't possible, so we filter
 * nulls/empties afterward) since LinkedIn's markup/class names shift over time.
 */
async function extractVisiblePosts(page: Page): Promise<RawPost[]> {
  return page.evaluate(() => {
    const results: { content: string; timeLabel: string; timeAbsoluteHint: string | null }[] = [];

    const postNodes = document.querySelectorAll<HTMLElement>(
      "div.feed-shared-update-v2, div.occludable-update, li.profile-creator-shared-feed-update__container"
    );

    postNodes.forEach((node) => {
      const textEl = node.querySelector<HTMLElement>(
        ".feed-shared-update-v2__description, .feed-shared-text, .update-components-text"
      );
      const content = textEl?.innerText?.trim() ?? "";
      if (!content) return;

      // Time is usually rendered as a small "span" inside a link near the actor header, e.g.
      // "<span class="visually-hidden">2d •</span>" or plain text "2d".
      const timeEl = node.querySelector<HTMLElement>(
        ".update-components-actor__sub-description, .feed-shared-actor__sub-description"
      );
      const timeText = timeEl?.innerText?.trim() ?? "";
      // Sub-description often looks like "2d • Edited • 🌍" — grab just the leading token.
      const timeLabel = timeText.split(/[•·]/)[0]?.trim() ?? "";

      // Some renders expose an actual <time datetime="..."> element we can trust absolutely.
      const timeAbsEl = node.querySelector<HTMLTimeElement>("time[datetime]");
      const timeAbsoluteHint = timeAbsEl?.getAttribute("datetime") ?? null;

      results.push({ content, timeLabel, timeAbsoluteHint });
    });

    return results;
  });
}
