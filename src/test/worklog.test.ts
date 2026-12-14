import { describe, it, expect } from "vitest";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatLocal12hDateTime,
  formatSecondsToDuration,
  isValidJiraDuration,
  toJiraStartedTimestamp,
  toLocalDateTimeInputValue,
} from "../lib/worklog";

describe("worklog helpers", () => {
  it("validates Jira duration strings", () => {
    expect(isValidJiraDuration("30m")).toBe(true);
    expect(isValidJiraDuration("1h 30m")).toBe(true);
    expect(isValidJiraDuration("2d 4h")).toBe(true);
    expect(isValidJiraDuration("0.5h")).toBe(true);
    expect(isValidJiraDuration("")).toBe(false);
    expect(isValidJiraDuration("abc")).toBe(false);
    expect(isValidJiraDuration("1x")).toBe(false);
  });

  it("formats seconds into readable durations", () => {
    expect(formatSecondsToDuration(0)).toBe("0m");
    expect(formatSecondsToDuration(1800)).toBe("30m");
    expect(formatSecondsToDuration(3600)).toBe("1h");
    expect(formatSecondsToDuration(5400)).toBe("1h 30m");
  });

  it("formats started timestamp with Jira timezone offset", () => {
    const formatted = toJiraStartedTimestamp("2026-12-13T09:30");
    expect(formatted).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{4}$/,
    );
  });

  it("formats 12h display and datetime-local input in consistent local time", () => {
    const iso = "2026-12-13T08:15:00.000+0000";
    const displayed = formatLocal12hDateTime(iso);
    const inputVal = toLocalDateTimeInputValue(iso);
    expect(displayed).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2} (AM|PM)$/);
    expect(inputVal).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(displayed.slice(0, 10)).toBe(inputVal.slice(0, 10));
  });

  it("formats display date and datetime, omitting current year and including other years", () => {
    const currentYear = new Date().getFullYear();
    const sameYearDate = new Date(currentYear, 11, 2, 12, 3);
    const otherYear = currentYear - 1;
    const otherYearDate = new Date(otherYear, 11, 2, 12, 3);

    expect(formatDisplayDate(`${currentYear}-12-02`)).toBe("Dec 2");
    expect(formatDisplayDate(`${otherYear}-12-02`)).toBe(`Dec 2, ${otherYear}`);
    expect(formatDisplayDateTime(sameYearDate)).toBe("Dec 2, 12:03 PM");
    expect(formatDisplayDateTime(otherYearDate)).toBe(
      `Dec 2, ${otherYear}, 12:03 PM`,
    );
  });
});
