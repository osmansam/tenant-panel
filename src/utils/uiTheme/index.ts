/**
 * Admin page/table theme contract. Mirrors react-template/src/ui-theme (pure parts only):
 * the runtime renders these settings, tenantPanel edits and validates them.
 */
export * from "./types";
export { DEFAULT_UI_THEME } from "./defaults";
export { UI_THEME_PRESETS } from "./presets";
export { THEME_DENSITY_OPTIONS, THEME_FONT_OPTIONS, THEME_MODE_OPTIONS, THEME_PRESET_OPTIONS } from "./catalog";
export { sanitizeUITheme, isSafeThemeColor } from "./validation";
export { resolveUITheme } from "./resolver";
export { uiThemeVariables } from "./css";
export { cleanThemeConfig, getThemeValue, setThemeValue } from "./editing";
