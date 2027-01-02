import { describe, expect, it } from "vitest";
import { CANONICAL_THEME_COLOR_TOKENS, THEME_GRADIENT_TOKENS } from "./types";
import { parseSiteTheme } from "./validation";

// Loose on purpose: each case writes a value the real types would forbid.
interface DraftGradient { kind: string; angle?: unknown; shape?: unknown; stops: unknown[] }
interface DraftTheme {
  [key: string]: unknown;
  palettes: Record<string, Record<string, unknown>>;
  gradients: Record<string, Record<string, DraftGradient>>;
}

const stops = (): unknown[] => [{ color: { kind: "token", value: "primary" }, position: 0 }, { color: { kind: "custom", value: "#ffffff" }, position: 100 }];
const palette = () => Object.fromEntries(CANONICAL_THEME_COLOR_TOKENS.map(token => [token, "#112233"])) as Record<string, unknown>;
const gradients = () => Object.fromEntries(THEME_GRADIENT_TOKENS.map((token, index) => [token, index === 0
  ? { kind: "radial-gradient", shape: "circle", stops: stops() }
  : { kind: "linear-gradient", angle: 90, stops: stops() }])) as Record<string, DraftGradient>;
const theme = (): DraftTheme => ({ version: 1, defaultMode: "light", palettes: { light: palette(), dark: palette() }, gradients: { light: gradients(), dark: gradients() } });
const paths = (input: unknown) => parseSiteTheme(input).issues.map(item => item.path);

describe("site theme validation", () => {
  it("accepts a complete theme with optional legacy colors and trims color values", () => {
    const input = theme();
    input.palettes.light.primary = "  #abcdef ";
    input.palettes.light.inverse = "#000000";
    const result = parseSiteTheme(input);
    expect(result.issues).toEqual([]);
    expect(result.success && result.value.palettes.light.primary).toBe("#abcdef");
  });

  it.each([null, [], "theme", new Date()])("rejects a non-object theme", (input) => {
    expect(parseSiteTheme(input)).toMatchObject({ success: false, issues: [{ path: "$", code: "theme.object_required" }] });
  });

  it("reports every missing top-level part", () => {
    expect(paths({})).toEqual(["$.version", "$.defaultMode", "$.palettes", "$.gradients"]);
  });

  it.each<[string, (input: DraftTheme) => void]>([
    ["$.extra", input => { input.extra = 1; }],
    ["$.palettes.dark", input => { Object.assign(input.palettes, { dark: null }); }],
    ["$.palettes.light.primary", input => { delete input.palettes.light.primary; }],
    ["$.palettes.light.accent", input => { input.palettes.light.accent = "url(javascript:alert(1))"; }],
    ["$.palettes.light.inverse", input => { input.palettes.light.inverse = 4; }],
    ["$.palettes.light.neon", input => { input.palettes.light.neon = "#ffffff"; }],
    ["$.gradients.dark", input => { Object.assign(input.gradients, { dark: [] }); }],
    ["$.gradients.light.gradient-hero", input => { delete input.gradients.light["gradient-hero"]; }],
    ["$.gradients.light.gradient-hero", input => { Object.assign(input.gradients.light, { "gradient-hero": "red" }); }],
    ["$.gradients.light.gradient-hero.kind", input => { input.gradients.light["gradient-hero"].kind = "conic-gradient"; }],
    ["$.gradients.light.gradient-hero.angle", input => { input.gradients.light["gradient-hero"].angle = 361; }],
    ["$.gradients.light.gradient-primary.shape", input => { input.gradients.light["gradient-primary"].shape = "square"; }],
    ["$.gradients.light.gradient-hero.stops", input => { input.gradients.light["gradient-hero"].stops.pop(); }],
    ["$.gradients.light.gradient-hero.stops[1]", input => { input.gradients.light["gradient-hero"].stops[1] = null; }],
    ["$.gradients.light.gradient-hero.stops[1].position", input => { input.gradients.light["gradient-hero"].stops = stops().reverse(); }],
    ["$.gradients.light.gradient-hero.stops[0].color", input => { input.gradients.light["gradient-hero"].stops[0] = { color: "red", position: 0 }; }],
    ["$.gradients.light.gradient-hero.stops[0].color", input => { input.gradients.light["gradient-hero"].stops[0] = { color: { kind: "token", value: "unknown" }, position: 0 }; }],
    ["$.gradients.light.gradient-hero.stops[0].color", input => { input.gradients.light["gradient-hero"].stops[0] = { color: { kind: "custom", value: "var(--x)" }, position: 0 }; }],
  ])("rejects an invalid value at %s", (path, change) => {
    const input = theme();
    change(input);
    expect(parseSiteTheme(input).success).toBe(false);
    expect(paths(input)).toContain(path);
  });
});
