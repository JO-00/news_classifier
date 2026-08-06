import type { Page } from "puppeteer";

/**
 * Heuristic check for "are we currently logged in?" — Facebook redirects logged-out visitors
 * to /login (or shows a login form/checkpoint dialog) on any page that requires auth.
 */
export async function ensureLoggedIn(
  page: Page, 
  timeoutMs: number = 120000 // 2 minutes default
): Promise<boolean> {
  try {
    console.log("[AUTH] Checking login status...");

    // First, go to Facebook if not already there
    const currentUrl = page.url();
    if (!currentUrl.includes('facebook.com')) {
      await page.goto('https://www.facebook.com', { waitUntil: 'networkidle2' });
    }

    // LOOP INSIDE THIS FUNCTION - wait for login
    const startTime = Date.now();
    let loggedIn = false;

    while (Date.now() - startTime < timeoutMs) {
      // Check for c_user cookie
      const cookies = await page.cookies();
      const hasUserCookie = cookies.some((cookie) => cookie.name === "c_user");

      if (hasUserCookie) {
        console.log("[AUTH] ✅ Login detected!");
        loggedIn = true;
        break;
      }

      console.log("[AUTH] ⏳ Waiting for you to log in... (no c_user cookie yet)");
      
      // Wait 2 seconds before checking again
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    if (!loggedIn) {
      console.error(`[AUTH] ❌ Login timeout after ${timeoutMs/1000} seconds`);
      return false;
    }

    // Once logged in, wait a moment for the page to stabilize
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    return true;
  } catch (err) {
    console.error("[AUTH] Failed to check login state:", err);
    return false;
  }
}