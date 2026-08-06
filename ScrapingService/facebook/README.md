# facebook-scraper

Puppeteer-based Facebook post scraper with Postgres-backed watermark deduplication.
Structurally a direct port of the linkedin-scraper project — same orchestration pattern,
same DB layer, same robust scroll/watermark logic — retargeted at Facebook's markup and
timestamp formats.

## Structure

```
src/
  main_scraper.ts     # orchestrator: facebook_scraper(TARGET_PROFILES) — entry point
  index.ts             # CLI runner that calls facebook_scraper() with profiles from env
  worker.ts            # scrapePosts(): puppeteer session, login handling, per-profile scraping
  auth.ts               # login-state detection + waiting for manual login
  db_api.ts            # get_most_recent_document() / update_db() — Postgres via `pg`
  types.ts             # ScrapedDocument interface + shared types
  config.ts            # tunables (timeouts, headless mode, session dir, scroll limits)
  utils/
    relativeTime.ts    # parses "5 hrs","2 d","Yesterday at 3:00 PM","1 août à 15:00", etc.
    documentKey.ts      # sha256 hashing + document_key builder (facebook-* prefix)
```

## Setup

```bash
npm install
cp .env.example .env
# edit .env: set DATABASE_URL and TARGET_PROFILES
```

Make sure the `sources`, `documents` (and related) tables from the shared schema already exist
in the target Postgres database — `type = 'facebook'` rows are upserted into the same tables
the linkedin-scraper writes to, just with a different `source_type`.

## Running

```bash
npm start
```

On the very first run (or whenever the saved session has expired / Facebook forces a
re-verification checkpoint), a visible Chromium window opens and the script waits (up to 5
minutes, configurable in `config.ts`) for you to log in manually — including any 2FA/checkpoint
challenge. Once logged in, cookies are persisted to `.browser-session/` (configurable via
`FACEBOOK_USER_DATA_DIR`), so subsequent runs skip the login step automatically.

## How it works

Same three-step flow as the LinkedIn version:

1. `main_scraper.ts` pulls the current watermark (`document_key` of the most recent stored
   post) per profile from Postgres via `get_most_recent_document`.
2. `worker.ts` opens a single browser session, ensures the session is authenticated
   (`auth.ts`), then visits each profile/Page's `/posts` timeline in turn:
   - If a profile doesn't exist or its content isn't public/available, it's skipped with a
     warning and the run continues with the remaining profiles.
   - Posts are extracted and the page is scrolled incrementally (in small steps, not one big
     jump, to reliably retrigger Facebook's lazy loader) until either the profile's watermark
     post is encountered or a hard scroll-iteration ceiling is hit. Exhaustion is only declared
     after several consecutive iterations with zero new posts *and* zero page growth — a single
     "nothing changed" reading is treated as a stale-load, not proof of the end of the feed.
   - Each post's timestamp is resolved via, in order of trust: a `data-utime` Unix-epoch
     attribute if present, then a title/aria-label absolute date string, then the visible label
     text — parsed for short relative forms (`5 hrs`, `2 d`, `1 yr`), "Yesterday at 3:00 PM",
     bare month/day (assumes current year, corrected backward if that lands in the future), and
     full dated forms, in both English and French (`il y a`, `Hier à`, `août`, etc.).
3. New/changed posts are batch-upserted into `documents` (with `sources` rows
   auto-created/matched per profile) via `update_db`.

## Notes on selectors (read this before relying on it)

Facebook's DOM is considerably more volatile and obfuscated than LinkedIn's — class names are
machine-generated and change frequently, and there's no equivalent of LinkedIn's semi-stable
`feed-shared-update-v2` naming. `worker.ts` anchors on the few things that have stayed stable
for years:

- Each post's container has `role="article"`.
- Post body text is inferred as the longest `div[dir='auto']`/`span[dir='auto']` block inside
  that container — Facebook doesn't tag post text with a dedicated class.
- Timestamps are read from the permalink `<a>` (`/posts/...`, `/photo/...`,
  `story_fbid=...`) wrapping an `<abbr>`, preferring its `data-utime` attribute.

If scraping comes back empty or timestamps stop parsing, `extractVisiblePosts()` in
`worker.ts` is the one function to check first — Facebook is far more likely to have shifted
its markup than LinkedIn.
