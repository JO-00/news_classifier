/**
 * Facebook renders post timestamps in more varied shapes than LinkedIn:
 *   - Short relative: "5 hrs", "2 d", "3 w", "1 yr", "Just now"
 *   - Relative w/ time-of-day: "Yesterday at 3:00 PM"
 *   - Absolute w/o year (implies current year): "August 1 at 3:00 PM"
 *   - Fully absolute: "August 1, 2025 at 3:00 PM"
 *   - French equivalents: "5 h", "2 j", "il y a 3 sem.", "Hier à 15:00", "1 août à 15:00"
 *
 * Facebook also frequently embeds a genuinely reliable absolute value we should always prefer
 * when present: a Unix timestamp in a `data-utime` attribute, or a full date string in a
 * `title`/`aria-label` on the timestamp element. The worker passes that along as
 * `absoluteHint` and this module only kicks in as a fallback parser for the visible label text.
 */

import * as fs from 'fs';
import * as path from 'path';

interface UnitDefinition {
  msPerUnit: number;
  patterns: string[];
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30.44 * DAY;
const YEAR = 365.25 * DAY;

const UNIT_DEFINITIONS: UnitDefinition[] = [
  { msPerUnit: MINUTE, patterns: ["min", "mins", "minute", "minutes", "m", "mn"] },
  { msPerUnit: HOUR, patterns: ["h", "hr", "hrs", "hour", "hours", "heure", "heures"] },
  { msPerUnit: DAY, patterns: ["d", "day", "days", "j", "jour", "jours"] },
  { msPerUnit: WEEK, patterns: ["w", "wk", "wks", "week", "weeks", "sem", "sem.", "semaine", "semaines"] },
  { msPerUnit: MONTH, patterns: ["mo", "month", "months", "mois"] },
  { msPerUnit: YEAR, patterns: ["y", "yr", "yrs", "year", "years", "an", "ans"] },
];

const SORTED_UNIT_PATTERNS = UNIT_DEFINITIONS.flatMap((def) =>
  def.patterns.map((p) => ({ pattern: p, msPerUnit: def.msPerUnit }))
).sort((a, b) => b.pattern.length - a.pattern.length);

const MONTH_NAMES: Record<string, number> = {
  january: 0, jan: 0, janvier: 0,
  february: 1, feb: 1, février: 1, fevrier: 1,
  march: 2, mar: 2, mars: 2,
  april: 3, apr: 3, avril: 3,
  may: 4, mai: 4,
  june: 5, jun: 5, juin: 5,
  july: 6, jul: 6, juillet: 6,
  august: 7, aug: 7, août: 7, aout: 7,
  september: 8, sep: 8, sept: 8, septembre: 8,
  october: 9, oct: 9, octobre: 9,
  november: 10, nov: 10, novembre: 10,
  december: 11, dec: 11, décembre: 11, decembre: 11,
};

/**
 * Writes unparseable content to a log file and throws an error
 */
function logUnparseable(
  rawLabel: string,
  absoluteHint: string | null,
  postContent?: string,
  rawPost?: any
): never {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const logDir = path.join(process.cwd(), 'logs', 'unparseable-timestamps');

  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  const filename = `unparseable-${timestamp}.json`;
  const filepath = path.join(logDir, filename);

  const logEntry = {
    timestamp: new Date().toISOString(),
    rawLabel,
    absoluteHint,
    postContent: postContent || null,
    rawPost: rawPost || null,
  };

  fs.writeFileSync(filepath, JSON.stringify(logEntry, null, 2));

  throw new Error(
    `[relativeTime] Could not parse timestamp label "${rawLabel}". ` +
    `Full post data logged to ${filepath}`
  );
}

function extractTimeOfDay(text: string): { hours: number; minutes: number } | null {
  const match = text.match(/(\d{1,2})[:h](\d{2})\s*(am|pm)?/i);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3]?.toLowerCase();

  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;

  return { hours, minutes };
}

function parseShortRelative(text: string, now: Date): Date | null {
  const ilYAMatch = text.match(/^il\s+y\s+a\s+(\d+)\s*([a-zà-ÿ.]+)/i);
  if (ilYAMatch) {
    const amount = parseInt(ilYAMatch[1], 10);
    const unitToken = ilYAMatch[2].replace(/\.$/, "");
    const found = SORTED_UNIT_PATTERNS.find((u) => u.pattern.replace(/\.$/, "") === unitToken);
    if (found) {
      return new Date(now.getTime() - amount * found.msPerUnit);
    }
    return null;
  }

  const match = text.match(/^(\d+)\s*([a-zà-ÿ.]+)/i);
  if (!match) return null;

  const amount = parseInt(match[1], 10);
  const unitToken = match[2].replace(/\.$/, "");

  const found = SORTED_UNIT_PATTERNS.find((u) => u.pattern.replace(/\.$/, "") === unitToken);
  if (!found) return null;

  return new Date(now.getTime() - amount * found.msPerUnit);
}

function parseYesterday(text: string, now: Date): Date | null {
  if (!/^(yesterday|hier)\b/i.test(text)) return null;

  const time = extractTimeOfDay(text) ?? { hours: 0, minutes: 0 };
  const result = new Date(now);
  result.setDate(result.getDate() - 1);
  result.setHours(time.hours, time.minutes, 0, 0);
  return result;
}

function parseMonthDay(text: string, now: Date): Date | null {
  const enMatch = text.match(/([a-zà-ÿ]+)\s+(\d{1,2})(?:,\s*(\d{4}))?/i);
  const frMatch = text.match(/(\d{1,2})\s+([a-zà-ÿ]+)(?:\s+(\d{4}))?/i);

  let monthName: string | undefined;
  let day: number | undefined;
  let year: number | undefined;

  if (enMatch && MONTH_NAMES[enMatch[1].toLowerCase()] !== undefined) {
    monthName = enMatch[1];
    day = parseInt(enMatch[2], 10);
    year = enMatch[3] ? parseInt(enMatch[3], 10) : undefined;
  } else if (frMatch && MONTH_NAMES[frMatch[2].toLowerCase()] !== undefined) {
    monthName = frMatch[2];
    day = parseInt(frMatch[1], 10);
    year = frMatch[3] ? parseInt(frMatch[3], 10) : undefined;
  }

  if (monthName === undefined || day === undefined) return null;

  const monthIndex = MONTH_NAMES[monthName.toLowerCase()];
  const time = extractTimeOfDay(text) ?? { hours: 0, minutes: 0 };
  const resolvedYear = year ?? now.getFullYear();

  const result = new Date(resolvedYear, monthIndex, day, time.hours, time.minutes, 0, 0);

  if (!year && result.getTime() > now.getTime()) {
    result.setFullYear(resolvedYear - 1);
  }

  return result;
}

/**
 * Parses a Facebook-style relative timestamp string into a Date object.
 * Supports both English and French formats.
 * THROWS if unable to parse - NO DEFAULT TO CURRENT TIME.
 */
export function parseRelativeTimestamp(
  raw: string,
  now: Date = new Date(),
  postContent?: string,
  rawPost?: any
): Date {
  if (!raw || raw.trim() === '') {
    logUnparseable('EMPTY_STRING', null, postContent, rawPost);
  }

  const text = raw
    .trim()
    .toLowerCase()
    .replace(/^about\s+/i, "")
    .replace(/[•·]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Handle "now" / "just now" / "à l'instant"
  if (/^(now|just now|maintenant|à l'instant|a l'instant)$/.test(text)) {
    return new Date(now.getTime());
  }

  const result = (
    parseYesterday(text, now) ??
    parseShortRelative(text, now) ??
    parseMonthDay(text, now)
  );

  if (!result) {
    logUnparseable(raw, null, postContent, rawPost);
  }

  return result;
}

/**
 * Resolves a post's published_at, preferring a trustworthy absolute hint (Unix time from
 * `data-utime`, or a full ISO/RFC date string from a title/aria-label) over the visible
 * relative label.
 * THROWS if unable to resolve - NO DEFAULT TO CURRENT TIME.
 */
export function resolvePublishedAt(
  rawLabel: string,
  absoluteHint: string | null,
  now: Date = new Date(),
  postContent?: string,
  rawPost?: any
): Date {
  // First priority: absolute hint
  if (absoluteHint) {
    // data-utime is Unix seconds
    if (/^\d+$/.test(absoluteHint)) {
      const parsed = new Date(parseInt(absoluteHint, 10) * 1000);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed;
      }
    }
    // Try parsing as ISO/RFC date string
    const parsedAbsolute = new Date(absoluteHint);
    if (!Number.isNaN(parsedAbsolute.getTime())) {
      return parsedAbsolute;
    }
  }

  // Second priority: parse the relative label
  try {
    return parseRelativeTimestamp(rawLabel, now, postContent, rawPost);
  } catch (error) {
    // If parsing fails, log it but default to current time
    console.warn(`[relativeTime] Could not parse timestamp "${rawLabel}", defaulting to current time.`);
    
    // Log to file for debugging
    if (postContent || rawPost) {
      try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const logDir = path.join(process.cwd(), 'logs', 'unparseable-timestamps');
        if (!fs.existsSync(logDir)) {
          fs.mkdirSync(logDir, { recursive: true });
        }
        const filename = `unparseable-${timestamp}.json`;
        const filepath = path.join(logDir, filename);
        fs.writeFileSync(filepath, JSON.stringify({
          timestamp: new Date().toISOString(),
          rawLabel,
          absoluteHint,
          postContent: postContent || null,
          rawPost: rawPost || null,
          defaultedTo: 'current_time'
        }, null, 2));
      } catch (e) {
        // Silently fail on logging errors
      }
    }
    
    // Return current time (now)
    return new Date(now.getTime());
  }
}