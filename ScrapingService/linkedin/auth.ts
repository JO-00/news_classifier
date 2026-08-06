import type { Page } from "puppeteer";
import { CONFIG } from "../config.ts";

/**
 * Heuristic check for "are we currently logged in?" — LinkedIn redirects logged-out users
 * to /login (or shows a login/signup form on the page) whenever they hit a page that requires
 * auth.
 */
async function isLoggedIn(page: Page): Promise<boolean> {
  const url = page.url();
  if (url.includes("/login") || url.includes("/checkpoint") || url.includes("/authwall")) {
    return false;
  }

  // The global nav search box / "Me" menu only render for authenticated sessions.
  const hasAuthedNav = await page
    .$("nav.global-nav, #global-nav, a[data-control-name='identity_welcome_message']")
    .then((el) => el !== null)
    .catch(() => false);

  if (hasAuthedNav) return true;

  // Fallback: presence of an email/password login form means we're logged out.
  const hasLoginForm = await page
    .$("form.login__form, input#username, input#session_key")
    .then((el) => el !== null)
    .catch(() => false);

  return !hasLoginForm;
}

/**
 * Ensures the current puppeteer session is authenticated against LinkedIn.
 *
 * Because we use a persistent `userDataDir` (see config.ts), cookies from a previous
 * successful login are normally already present and this resolves immediately. The first
 * time the script ever runs (or if the session has expired), no valid cookies exist, so we
 * navigate to the login page and wait for a human to complete the login (including any
 * 2FA/checkpoint challenge) manually in the visible browser window.
 */
export async function ensureLoggedIn(page: Page): Promise<void> {
  await page.goto(CONFIG.LINKEDIN_FEED_URL, {
    waitUntil: "domcontentloaded",
    timeout: CONFIG.NAVIGATION_TIMEOUT_MS,
  });

  if (await isLoggedIn(page)) {
    console.log("[AUTH] ✅ Existing session is valid, no login needed.");
    return;
  }

  console.log(
    "[AUTH] ⚠️  Not logged in. Please log in manually in the opened browser window " +
      `(waiting up to ${CONFIG.LOGIN_WAIT_TIMEOUT_MS / 1000}s)...`
  );

  if (!page.url().includes("/login")) {
    await page.goto(CONFIG.LINKEDIN_LOGIN_URL, {
      waitUntil: "domcontentloaded",
      timeout: CONFIG.NAVIGATION_TIMEOUT_MS,
    });
  }

  const deadline = Date.now() + CONFIG.LOGIN_WAIT_TIMEOUT_MS;

  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, CONFIG.LOGIN_POLL_INTERVAL_MS));

    if (await isLoggedIn(page)) {
      console.log("[AUTH] ✅ Login detected, continuing.");
      // Cookies are persisted automatically to CONFIG.USER_DATA_DIR by the browser profile,
      // so subsequent runs won't need to repeat this.
      return;
    }
  }

  throw new Error(
    "[AUTH] Timed out waiting for manual LinkedIn login. Re-run the script and log in within " +
      `${CONFIG.LOGIN_WAIT_TIMEOUT_MS / 1000}s.`
  );
}
