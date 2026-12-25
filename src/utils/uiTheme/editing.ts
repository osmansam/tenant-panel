import { sanitizeUITheme } from "./validation";
import type { UIThemeConfig } from "./types";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Immutably sets (or, with undefined/"", removes) a nested theme leaf and prunes
 * empty branches. Returns undefined when nothing is configured so payloads stay clean.
 */
export function setThemeValue(
  theme: UIThemeConfig | undefined,
  path: readonly string[],
  value: unknown,
): UIThemeConfig | undefined {
  const write = (source: unknown, depth: number): Record<string, unknown> | undefined => {
    const next: Record<string, unknown> = isRecord(source) ? { ...source } : {};
    const key = path[depth];
    if (depth === path.length - 1) {
      if (value === undefined || value === "") delete next[key];
      else next[key] = value;
    } else {
      const child = write(next[key], depth + 1);
      if (child) next[key] = child;
      else delete next[key];
    }
    return Object.keys(next).length ? next : undefined;
  };
  return write(theme, 0) as UIThemeConfig | undefined;
}

export function getThemeValue(theme: UIThemeConfig | undefined, path: readonly string[]): unknown {
  return path.reduce<unknown>((current, key) => (isRecord(current) ? current[key] : undefined), theme);
}

/** Save cleaner: keeps only valid leaves; undefined when the theme is empty. */
export function cleanThemeConfig(theme: unknown): UIThemeConfig | undefined {
  if (theme === undefined || theme === null) return undefined;
  const { value } = sanitizeUITheme(theme);
  return Object.keys(value).length ? value : undefined;
}
