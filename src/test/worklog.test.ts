import { describe, it, expect } from "vitest";
import {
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
});
