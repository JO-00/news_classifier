# linkedin-scraper

Puppeteer-based LinkedIn post scraper with Postgres-backed watermark deduplication.

## Structure

```
src/
  main_scraper.ts     # orchestrator: linkedin_scraper(TARGET_PROFILES) — entry point
  index.ts             # CLI runner that calls linkedin_scraper() with profiles from env
  worker.ts            # scrapePosts(): puppeteer session, login handling, per-profile scraping
  auth.ts               # login-state detection + waiting for manual login
  db_api.ts            # get_most_recent_document() / update_db() — Postgres via `pg`
  types.ts             # ScrapedDocument interface + shared types
  config.ts            # tunables (timeouts, headless mode, session dir, scroll limits)
  utils/
    relativeTime.ts    # parses "4d", "5mo", "1 j", "5 mois" etc. into absolute timestamps
    documentKey.ts      # sha256 hashing + document_key builder
```

## Setup

```bash
npm install
cp .env.example .env
# edit .env: set DATABASE_URL and TARGET_PROFILES
```

Make sure the `sources`, `documents` (and related) tables from the provided schema already
exist in the target Postgres database.

## Running

```bash
npm start
```

On the very first run (or whenever the saved session has expired), a visible Chromium window
opens and the script waits (up to 5 minutes, configurable in `config.ts`) for you to log in to
LinkedIn manually — including any 2FA/checkpoint challenge. Once logged in, cookies are
persisted to `.browser-session/` (configurable via `LINKEDIN_USER_DATA_DIR`), so subsequent runs
skip the login step automatically.

## How it works

1. `main_scraper.ts` pulls the current watermark (`document_key` of the most recent stored
   post) per profile from Postgres via `get_most_recent_document`.
2. `worker.ts` opens a single browser session, ensures the session is authenticated
   (`auth.ts`), then visits each profile's `recent-activity/all/` page in turn:
   - If a profile doesn't exist (404 / "page not found"), it's skipped with a warning and the
     run continues with the remaining profiles.
   - Posts are extracted and the page is scrolled incrementally until either the profile's
     watermark post is encountered (meaning everything older is already stored) or a hard
     scroll-iteration ceiling is hit.
   - Each post's relative timestamp label (e.g. `4d`, `1w`, `5mo`, or French `1 j`, `2 sem.`,
     `5 mois`, `1 an`) is resolved into an absolute ISO timestamp relative to scrape time. If
     LinkedIn exposes an absolute `<time datetime>` hint, that's trusted over the relative label.
3. New/changed posts are batch-upserted into `documents` (with `sources` rows
   auto-created/matched per profile) via `update_db`.

## Notes on selectors

LinkedIn's DOM/class names change periodically and are not officially documented, so
`worker.ts` uses a small set of best-effort CSS selectors for post containers, body text, and
the actor sub-description (where the relative time label lives). If LinkedIn changes its
markup, update `extractVisiblePosts()` in `worker.ts`.
