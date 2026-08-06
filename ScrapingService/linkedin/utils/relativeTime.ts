/**
 * LinkedIn renders post timestamps as short relative strings next to the author's name,
 * e.g. "3h", "1d", "2w", "5mo", "1yr" in English, or "3 h", "1 j", "2 sem.", "5 mois", "1 an"
 * in French. Occasionally there's a trailing " • Edited" or a bullet separator, and a leading
 * "Il y a" ("ago") in some French locales.
 *
 * This module normalizes all of those into an absolute ISO-8601 timestamp, resolved against
 * a reference "now" (the time we're scraping at).
 */

interface UnitDefinition {
  msPerUnit: number;
  // All the abbreviation patterns (case-insensitive) that map to this unit, in English and French.
  patterns: string[];
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
// Average month/year lengths — good enough for relative-label resolution, LinkedIn itself is approximate.
const MONTH = 30.44 * DAY;
const YEAR = 365.25 * DAY;

const UNIT_DEFINITIONS: UnitDefinition[] = [
  { msPerUnit: MINUTE, patterns: ["min", "minute", "minutes", "m"] },
  { msPerUnit: HOUR, patterns: ["h", "hr", "hrs", "heure", "heures"] },
  { msPerUnit: DAY, patterns: ["d", "day", "days", "j", "jour", "jours"] },
  { msPerUnit: WEEK, patterns: ["w", "wk", "week", "weeks", "sem", "sem.", "semaine", "semaines"] },
  { msPerUnit: MONTH, patterns: ["mo", "month", "months", "mois"] },
  { msPerUnit: YEAR, patterns: ["y", "yr", "yrs", "year", "years", "an", "ans"] },
];

// Sort patterns longest-first so e.g. "mois" is tried before "mo", and "sem" before "s".
const SORTED_UNIT_PATTERNS = UNIT_DEFINITIONS.flatMap((def) =>
  def.patterns.map((p) => ({ pattern: p, msPerUnit: def.msPerUnit }))
).sort((a, b) => b.pattern.length - a.pattern.length);

/**
 * Parses a LinkedIn-style relative timestamp string (e.g. "4d", "1j", "5 mois", "Il y a 2 sem.")
 * into an absolute Date, relative to `now`.
 *
 * Returns null if the string couldn't be confidently parsed (caller should decide the fallback,
 * e.g. skipping the post or falling back to `now`).
 */
export function parseRelativeTimestamp(raw: string, now: Date = new Date()): Date | null {
  if (!raw) return null;

  let text = raw
    .trim()
    .toLowerCase()
    .replace(/^il\s+y\s+a\s+/i, "") // French "ago" prefix: "il y a 2 j"
    .replace(/^about\s+/i, "") // English "about 1 hour"
    .replace(/\bedited\b/gi, "")
    .replace(/[•·]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // "Now"/"just now"/"maintenant" edge case.
  if (/^(now|just now|maintenant|à l'instant|a l'instant)$/.test(text)) {
    return new Date(now.getTime());
  }

  // Expected shape: "<number><optional space><unit>" possibly followed by junk we don't care about.
  const match = text.match(/^(\d+)\s*([a-zà-ÿ.]+)/i);
  if (!match) return null;

  const amount = parseInt(match[1], 10);
  const unitToken = match[2].replace(/\.$/, ""); // strip trailing period, e.g. "sem."

  const found = SORTED_UNIT_PATTERNS.find((u) => u.pattern.replace(/\.$/, "") === unitToken);
  if (!found) return null;

  const deltaMs = amount * found.msPerUnit;
  return new Date(now.getTime() - deltaMs);
}

/**
 * Attempts to resolve a post timestamp that might be either a relative label ("4d", "5 mois")
 * or an absolute date/tooltip string LinkedIn sometimes exposes (e.g. in a `<time datetime=...>`
 * attribute or a hover tooltip like "July 12, 2026"). Falls back to `now` only as a last resort
 * so we never crash on an unrecognized format — callers should log when that happens.
 */
export function resolvePublishedAt(rawLabel: string, absoluteHint: string | null, now: Date = new Date()): Date {
  if (absoluteHint) {
    const parsedAbsolute = new Date(absoluteHint);
    if (!Number.isNaN(parsedAbsolute.getTime())) {
      return parsedAbsolute;
    }
  }

  const relative = parseRelativeTimestamp(rawLabel, now);
  if (relative) return relative;

  // Last-ditch attempt: maybe the raw label is itself already an absolute, parseable date.
  const parsedRaw = new Date(rawLabel);
  if (!Number.isNaN(parsedRaw.getTime())) return parsedRaw;

  console.warn(`[relativeTime] Could not parse timestamp label "${rawLabel}", falling back to now().`);
  return new Date(now.getTime());
}
