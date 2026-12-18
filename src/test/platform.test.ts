import { afterEach, describe, expect, it, vi } from "vitest";

import { formatShortcut, getModLabel, isMacOS, isModKey } from "../lib/platform";

describe("platform helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detects macOS from navigator.platform and formats Command shortcuts", () => {
    vi.stubGlobal("navigator", {
      platform: "MacIntel",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
    });

    expect(isMacOS()).toBe(true);
    expect(getModLabel()).toBe("⌘");
    expect(formatShortcut("K")).toBe("⌘K");
    expect(isModKey({ ctrlKey: false, metaKey: true })).toBe(true);
    expect(isModKey({ ctrlKey: true, metaKey: false })).toBe(false);
  });

  it("detects non-macOS platforms and formats Ctrl shortcuts", () => {
    vi.stubGlobal("navigator", {
      platform: "Win32",
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    });

    expect(isMacOS()).toBe(false);
    expect(getModLabel()).toBe("Ctrl");
    expect(formatShortcut("K")).toBe("Ctrl+K");
    expect(isModKey({ ctrlKey: true, metaKey: false })).toBe(true);
    expect(isModKey({ ctrlKey: false, metaKey: true })).toBe(false);
  });
});
