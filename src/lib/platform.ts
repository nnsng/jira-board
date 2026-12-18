/**
 * Platform detection and OS-aware keyboard shortcut helpers.
 * Evaluated dynamically so tests can mock `navigator.platform` / `navigator.userAgent`.
 */
export function isMacOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const platform = navigator.platform ?? "";
  if (/Mac|iPhone|iPad|iPod/i.test(platform)) return true;
  if (/Win|Linux/i.test(platform)) return false;
  return /Macintosh|Mac OS X/i.test(navigator.userAgent ?? "");
}

export function isModKey(e: { ctrlKey: boolean; metaKey: boolean }): boolean {
  return isMacOS() ? e.metaKey : e.ctrlKey;
}

export function getModLabel(): string {
  return isMacOS() ? "⌘" : "Ctrl";
}

export function formatShortcut(key: string): string {
  return isMacOS() ? `⌘${key}` : `Ctrl+${key}`;
}
