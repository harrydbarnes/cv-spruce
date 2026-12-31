import { localStorage } from "@/lib/workspace-storage";

export type ThemePreference = "light" | "dark" | "lime" | null;

export const THEME_STORAGE_KEY = "cv-spruce-theme";
export const THEME_CHANGE_EVENT = "cv-spruce-theme-change";

export function parseTheme(value: string | null): ThemePreference {
  return value === "dark" || value === "light" || value === "lime" ? value : null;
}

export function getStoredTheme(): ThemePreference {
  if (typeof window === "undefined") return null;
  return parseTheme(localStorage.getItem(THEME_STORAGE_KEY));
}

export function getSystemDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function applyTheme(themeOverride: ThemePreference, systemDark: boolean): void {
  const isDark = themeOverride ? themeOverride === "dark" : systemDark;
  const lime = themeOverride === "lime";

  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.classList.toggle("og-lime", lime);

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  themeMeta?.setAttribute("content", lime ? "#CCFF00" : isDark ? "#111C18" : "#F6F7F2");

  let colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (!colorSchemeMeta && document.head) {
    colorSchemeMeta = document.createElement("meta");
    colorSchemeMeta.setAttribute("name", "color-scheme");
    document.head.appendChild(colorSchemeMeta);
  }
  colorSchemeMeta?.setAttribute("content", lime ? "light" : themeOverride ?? "light dark");

  if (themeOverride) {
    localStorage.setItem(THEME_STORAGE_KEY, themeOverride);
  } else {
    localStorage.removeItem(THEME_STORAGE_KEY);
  }
}

export function setThemePreference(next: ThemePreference): void {
  applyTheme(next, getSystemDark());
  window.dispatchEvent(new CustomEvent<ThemePreference>(THEME_CHANGE_EVENT, { detail: next }));
}
