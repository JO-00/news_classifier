import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const CONFIG = {
  // Directory where Chromium's persistent profile (cookies, localStorage, etc.) is stored,
  // so we don't have to log in on every run.
  USER_DATA_DIR: process.env.LINKEDIN_USER_DATA_DIR ?? path.resolve(__dirname, "../.browser-session"),

  HEADLESS: process.env.LINKEDIN_HEADLESS
    ? process.env.LINKEDIN_HEADLESS === "true"
    : false, // default to headed, since manual login may be required the first time

  LINKEDIN_LOGIN_URL: "https://www.linkedin.com/login",
  LINKEDIN_FEED_URL: "https://www.linkedin.com/feed/",

  // How long we're willing to wait for the human to complete a manual login.
  LOGIN_WAIT_TIMEOUT_MS: 5 * 60 * 1000, // 5 minutes
  LOGIN_POLL_INTERVAL_MS: 2000,

  // Scraping behavior
  MAX_SCROLL_ITERATIONS: 40, // hard ceiling so we never infinite-scroll if a watermark is stale/missing
  SCROLL_PAUSE_MS: 1500,
  STABLE_ITERATIONS_BEFORE_STOP : 15,
  NAVIGATION_TIMEOUT_MS: 60_000,

  // Reference "now" used to resolve relative timestamps like "4d" or "5 mois".
  // Exposed as a function (not a constant) so it's always evaluated at scrape time.
  now(): Date {
    return new Date();
  },
} as const;
