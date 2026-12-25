import { describe, expect, it } from "vitest";
import {
  cleanThemeConfig,
  getThemeValue,
  resolveUITheme,
  sanitizeUITheme,
  setThemeValue,
  type UIThemeConfig,
} from "./index";

describe("tenantPanel uiTheme contract", () => {
  it("resolves system mode without losing the configured modeSetting", () => {
    const dark = resolveUITheme({ page: { preset: "modern", mode: "system" }, systemMode: "dark" });
    expect(dark.mode).toBe("dark");
    expect(dark.modeSetting).toBe("system");

    const light = resolveUITheme({ page: { preset: "night", mode: "system" }, systemMode: "light" });
    expect(light.mode).toBe("light");
    expect(light.modeSetting).toBe("system");
    expect(light.table.surface).toBe("#ffffff");
  });

  it("immutably updates nested theme paths and prunes empty branches", () => {
    let theme: UIThemeConfig | undefined = undefined;
    theme = setThemeValue(theme, ["preset"], "executive");
    theme = setThemeValue(theme, ["page", "accent"], "#115e59");
    theme = setThemeValue(theme, ["typography", "heading", "fontFamily"], "Georgia, Cambria, serif");

    expect(theme).toEqual({
      preset: "executive",
      page: { accent: "#115e59" },
      typography: { heading: { fontFamily: "Georgia, Cambria, serif" } },
    });
    expect(getThemeValue(theme, ["page", "accent"])).toBe("#115e59");

    theme = setThemeValue(theme, ["page", "accent"], "");
    expect(theme?.page).toBeUndefined();
    theme = setThemeValue(theme, ["typography", "heading", "fontFamily"], undefined);
    expect(theme?.typography).toBeUndefined();
    theme = setThemeValue(theme, ["preset"], "");
    expect(theme).toBeUndefined();
  });

  it("cleans theme configs by stripping invalid leaves and returning undefined when empty", () => {
    expect(cleanThemeConfig(undefined)).toBeUndefined();
    expect(cleanThemeConfig({})).toBeUndefined();
    expect(cleanThemeConfig({ preset: "invalid", page: { accent: "url(evil)" } })).toBeUndefined();
    expect(
      cleanThemeConfig({
        preset: "compact",
        mode: "system",
        allowPersonalization: true,
        page: { accent: "#115e59", canvas: "var(--bad)" },
      }),
    ).toEqual({
      preset: "compact",
      mode: "system",
      allowPersonalization: true,
      page: { accent: "#115e59" },
    });
    expect(sanitizeUITheme({ mode: "system", allowPersonalization: false }).issues).toEqual([]);
  });
});
