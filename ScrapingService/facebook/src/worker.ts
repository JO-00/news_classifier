import puppeteer, { type Page } from "puppeteer";
import { CONFIG } from "../../config.ts";
import { ensureLoggedIn } from "./auth.ts";
import { resolvePublishedAt } from "./utils/relativeTime.ts";
import { sha256Hex, buildDocumentKey } from "./utils/documentKey.ts";
import type { ScrapedDocument, WatermarkMap } from "../../types.ts";

interface RawPost {
  content: string;
  timeLabel: string;
  timeAbsoluteHint: string | null;
}

/**
 * Scrapes recent posts for every profile/page in `profileWatermarks`, stopping early for a
 * given profile as soon as it encounters a post matching that profile's stored watermark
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

async function profileExists(page: Page): Promise<boolean> {
  // Facebook shows a dedicated "content isn't available" panel for invalid/removed/blocked
  // profile & page URLs, and sometimes a plain "Page Not Found" for malformed usernames.
  const notFoundSelectors = [
    "text/This content isn't available right now",
    "text/This page isn't available",
    "text/Page Not Found",
    "text/isn't available",
    "Text/Ce contenu n’est pas disponible pour le moment"
  ];

  for (const selector of notFoundSelectors) {
    const found = await page
      .waitForSelector(selector, { timeout: 2000 })
      .then(() => true)
      .catch(() => false);
    if (found) return false;
  }

  const title = await page.title().catch(() => "");
  if (/page not found/i.test(title)) return false;

  return true;
}

async function scrapeProfile(
  page: Page,
  activityUrl: string,
  watermark: string | null
): Promise<ScrapedDocument[]> {
  // Works for both personal profile usernames and Page usernames/IDs.

  const response = await page.goto(activityUrl, { waitUntil: "domcontentloaded" });

  if (response && [404, 999].includes(response.status())) {
    console.warn(`[WORKER]   ⚠ Profile "${activityUrl}" returned HTTP ${response.status()}, skipping.`);
    return [];
  }

  if (!(await profileExists(page))) {
    console.warn(`[WORKER]   ⚠ Profile "${activityUrl}" does not exist, skipping.`);
    return [];
  }

  await page.waitForSelector("[role='main']", { timeout: CONFIG.NAVIGATION_TIMEOUT_MS }).catch(() => null);

  const collected: RawPost[] = [];
  const seenSignatures = new Set<string>();
  let hitWatermark = false;

  // Facebook's timeline is lazily/virtualized-rendered, so a single "nothing changed" reading
  // right after a scroll is not trustworthy — it can just mean the next page of posts hasn't
  // resolved yet. We only conclude the profile is exhausted after several consecutive
  // iterations produce neither new posts nor a taller page.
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

      const publishedAt = resolvePublishedAt(
        raw.timeLabel, 
        raw.timeAbsoluteHint, 
        CONFIG.now(),
        raw.content,
        raw  // 👈 Pass the entire raw post object
      );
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
    // A single jump can overshoot the point where the IntersectionObserver sentinel actually
    // fires, so the "load more" trigger silently never fires and posts stop loading.
    const SCROLL_STEPS = 3;
    for (let step = 0; step < SCROLL_STEPS; step++) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.85));
      await new Promise((resolve) => setTimeout(resolve, CONFIG.SCROLL_PAUSE_MS / SCROLL_STEPS));
    }

    // Give Facebook's async pagination extra time to fetch and render before re-measuring.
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
      console.log(`[WORKER]   … no new posts/growth yet (attempt ${stableCount}/${CONFIG.STABLE_ITERATIONS_BEFORE_STOP}), retrying scroll.`);
    }

    if (stableCount >= CONFIG.STABLE_ITERATIONS_BEFORE_STOP) {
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
 * Pulls all posts currently rendered in the DOM. Facebook's class names are hashed/obfuscated
 * and shift constantly, so we anchor on the one thing that's stayed stable for years: each
 * post's outer container has role="article". Kept defensive — filtered for empties afterward —
 * since markup can vary between personal profiles, Pages, and mobile-web fallbacks.
 */
async function extractVisiblePosts(page: Page): Promise<RawPost[]> {
  // First, expand all "See more" buttons on the page
  await page.evaluate(() => {
    const postNodes = document.querySelectorAll<HTMLElement>("div[role='article']");
    
    postNodes.forEach((node) => {
      // Find all "See more" or "En voir plus" buttons/links
      const allElements = node.querySelectorAll('*');
      for (const el of allElements) {
        const text = el.textContent?.trim() || '';
        // Check for "See more" or "En voir plus" (exact match or with ellipsis)
        if (text === 'See more' || 
            text === 'En voir plus' ||
            text === 'See more...' || 
            text === 'En voir plus...' ||
            text === 'See more…' ||
            text === 'En voir plus…') {
          // Find the clickable parent
          const clickable = el.closest('button, a, [role="button"]');
          if (clickable) {
            (clickable as HTMLElement).click();
            break; // Found and clicked one, move to next post
          }
        }
      }
    });
  });

  // Wait for content to load after clicking all "See more" buttons
  await new Promise(resolve => setTimeout(resolve, 1500));

  // Now extract the posts with full content
  return page.evaluate(() => {
    const results: { content: string; timeLabel: string; timeAbsoluteHint: string | null }[] = [];

    const postNodes = document.querySelectorAll<HTMLElement>("div[role='article']");

    postNodes.forEach((node) => {
      // Post body text: Facebook doesn't tag this with a stable class, so we grab the largest
      // block of text inside the article that isn't part of the reaction/comment/share bar.
      const textCandidates = Array.from(
        node.querySelectorAll<HTMLElement>("div[dir='auto'], span[dir='auto']")
      )
        .map((el) => el.innerText?.trim() ?? "")
        .filter((t) => t.length > 0);
      const content = textCandidates.sort((a, b) => b.length - a.length)[0] ?? "";
      if (!content) return;

      // The timestamp is almost always the text of the link pointing at the permalink
      // (.../posts/... or /photo/... or a "story.php" URL), often wrapping an <abbr> that
      // carries a `data-utime` (Unix seconds) attribute — the most reliable signal available.
      let timeLink = node.querySelector<HTMLElement>(
        "a[href*='/posts/'] abbr, a[href*='/photo/'] abbr, a[href*='story_fbid'] abbr, a[aria-label][role='link'] abbr"
      );
      
      let timeLabel = timeLink?.textContent?.trim() ?? "";
      let timeAbsoluteHint =
        timeLink?.getAttribute("data-utime") ??
        timeLink?.getAttribute("title") ??
        timeLink?.parentElement?.getAttribute("aria-label") ??
        null;

      // If no abbr found, try looking for any link with aria-label that contains a timestamp
      if (!timeLabel) {
        const ariaLinks = node.querySelectorAll<HTMLElement>("a[aria-label][role='link']");
        for (const link of ariaLinks) {
          const ariaLabel = link.getAttribute("aria-label") || "";
          // Check if it looks like a timestamp (has date or time patterns)
          if (ariaLabel.match(/\d{1,2}\s+[a-zà-ÿ]+\s+\d{4}|\d{1,2}:\d{2}|yesterday|hier|just now|à l'instant/i)) {
            // Get the text from the span inside the link
            const span = link.querySelector("span");
            timeLabel = span?.textContent?.trim() || link.textContent?.trim() || "";
            timeAbsoluteHint = ariaLabel; // Use the aria-label as the absolute hint
            break;
          }
        }
      }

      // If still no timeLabel, try fallback to time element
      if (!timeLabel) {
        const timeElement = node.querySelector<HTMLElement>("time");
        if (timeElement) {
          timeLabel = timeElement.textContent?.trim() ?? "";
          timeAbsoluteHint = timeElement.getAttribute("datetime") ?? 
                           timeElement.getAttribute("data-utime") ?? null;
        }
      }

      results.push({ content, timeLabel, timeAbsoluteHint });
    });

    return results;
  });
}
