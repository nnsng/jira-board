const JIRA_DURATION_TOKEN = /^(\d+(\.\d+)?[wdhm]\s*)+$/i;

/**
 * Validates Jira duration strings such as "1h 30m", "45m", "1d", "0.5h".
 */
export function isValidJiraDuration(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  return JIRA_DURATION_TOKEN.test(trimmed);
}

/**
 * Formats a duration in seconds into a compact Jira-style string (e.g. "1h 30m").
 */
export function formatSecondsToDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0m";
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes <= 0) return "0m";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function pad3(n: number): string {
  return String(n).padStart(3, "0");
}

/**
 * Normalizes Jira offset (+0700 -> +07:00) and parses into a valid local Date.
 */
export function parseJiraTimestamp(input: Date | string = new Date()): Date {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? new Date() : input;
  }
  const normalized = input.trim().replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

/**
 * Formats a Date (or date-time string) into Jira's expected
 * `YYYY-MM-DDTHH:mm:ss.SSSZ` offset format (e.g. `2026-12-13T09:00:00.000+0700`).
 */
export function toJiraStartedTimestamp(input: Date | string = new Date()): string {
  const validDate = parseJiraTimestamp(input);

  const year = validDate.getFullYear();
  const month = pad2(validDate.getMonth() + 1);
  const day = pad2(validDate.getDate());
  const hours = pad2(validDate.getHours());
  const minutes = pad2(validDate.getMinutes());
  const seconds = pad2(validDate.getSeconds());
  const ms = pad3(validDate.getMilliseconds());

  const offsetMinutes = -validDate.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMinutes);
  const offHours = pad2(Math.floor(absOffset / 60));
  const offMins = pad2(absOffset % 60);

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}.${ms}${sign}${offHours}${offMins}`;
}

/**
 * Formats a Date or ISO string into local 12h `YYYY-MM-DD hh:mm AM/PM`.
 */
export function formatLocal12hDateTime(input: Date | string = new Date()): string {
  const d = parseJiraTimestamp(input);
  const rawHours = d.getHours();
  const period = rawHours >= 12 ? "PM" : "AM";
  const hours12 = rawHours % 12 || 12;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(hours12)}:${pad2(d.getMinutes())} ${period}`;
}

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

function parseDateOnlyOrTimestamp(input: Date | string): Date {
  if (typeof input === "string") {
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
    if (dateOnly) {
      return new Date(
        Number(dateOnly[1]),
        Number(dateOnly[2]) - 1,
        Number(dateOnly[3]),
      );
    }
  }
  return parseJiraTimestamp(input);
}

/**
 * Formats a Date or ISO/YYYY-MM-DD string into `Dec 2` (or `Dec 2, 2025` if year !== current year or `alwaysIncludeYear` is true).
 */
export function formatDisplayDate(
  input: Date | string,
  options?: { alwaysIncludeYear?: boolean },
): string {
  const d = parseDateOnlyOrTimestamp(input);
  if (Number.isNaN(d.getTime())) return String(input);
  const monthDay = `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
  const includeYear =
    options?.alwaysIncludeYear || d.getFullYear() !== new Date().getFullYear();
  return includeYear ? `${monthDay}, ${d.getFullYear()}` : monthDay;
}

/**
 * Formats a Date or ISO string into `Dec 2, 12:03 PM` (or `Dec 2, 2025, 12:03 PM` if year !== current year or `alwaysIncludeYear` is true).
 */
export function formatDisplayDateTime(
  input: Date | string,
  options?: { alwaysIncludeYear?: boolean },
): string {
  const d = parseJiraTimestamp(input);
  if (Number.isNaN(d.getTime())) return String(input);
  const datePart = formatDisplayDate(d, options);
  const rawHours = d.getHours();
  const period = rawHours >= 12 ? "PM" : "AM";
  const hours12 = rawHours % 12 || 12;
  return `${datePart}, ${pad2(hours12)}:${pad2(d.getMinutes())} ${period}`;
}

export function formatRelativeDateTime(input: Date | string): string {
  const d = parseJiraTimestamp(input);
  const diffMs = Date.now() - d.getTime();
  if (diffMs >= 0) {
    if (diffMs < 60_000) return "just now";
    if (diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)}m ago`;
    if (diffMs < 86_400_000) return `${Math.floor(diffMs / 3_600_000)}h ago`;
    if (diffMs < 7 * 86_400_000) return `${Math.floor(diffMs / 86_400_000)}d ago`;
  }
  return formatDisplayDateTime(d);
}

/**
 * Formats a Date or ISO string into `YYYY-MM-DDTHH:mm` for `<input type="datetime-local">`.
 */
export function toLocalDateTimeInputValue(input: Date | string = new Date()): string {
  const d = parseJiraTimestamp(input);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
