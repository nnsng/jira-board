import type { ThemeMode } from "../types/config";

let transitionTimer: number | undefined;

export function applyTheme(theme: ThemeMode, animate = true) {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const isDark = theme === "dark" || (theme === "system" && prefersDark);
  const wasDark = root.classList.contains("dark");

  if (animate && wasDark !== isDark) {
    root.classList.add("theme-transition");
    if (transitionTimer !== undefined) {
      window.clearTimeout(transitionTimer);
    }
    transitionTimer = window.setTimeout(() => {
      root.classList.remove("theme-transition");
      transitionTimer = undefined;
    }, 220);
  }

  root.classList.toggle("dark", isDark);
  root.style.colorScheme = isDark ? "dark" : "light";
}
