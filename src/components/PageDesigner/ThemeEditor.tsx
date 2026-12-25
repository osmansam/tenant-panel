import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { FiCheck, FiEdit2, FiMonitor, FiMoon, FiRotateCcw, FiSearch, FiSliders, FiSun, FiTrash2 } from "react-icons/fi";
import { GenericButton } from "../panelComponents/FormElements/GenericButton";
import { Input, Select, Switch } from "../ui";
import {
  THEME_DENSITY_OPTIONS,
  THEME_FONT_OPTIONS,
  THEME_MODE_OPTIONS,
  THEME_PRESET_OPTIONS,
  getThemeValue,
  isSafeThemeColor,
  resolveUITheme,
  sanitizeUITheme,
  setThemeValue,
  type ResolvedUITheme,
  type ThemeMode,
  type UIThemeConfig,
} from "../../utils/uiTheme";

export interface ThemeEditorProps {
  scope: "page" | "table";
  value?: UIThemeConfig;
  onChange: (next: UIThemeConfig | undefined) => void;
  disabled?: boolean;
}

type Option = { value: string; label: string };
const inheritLabel = (scope: ThemeEditorProps["scope"]) => (scope === "table" ? "Inherit" : "Default");

const usePreviewSystemMode = (): ThemeMode => {
  const query = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const [mode, setMode] = useState<ThemeMode>(query?.matches ? "dark" : "light");
  useEffect(() => {
    if (!query) return;
    const listener = (event: { matches: boolean }) => setMode(event.matches ? "dark" : "light");
    query.addEventListener?.("change", listener);
    return () => query.removeEventListener?.("change", listener);
  }, [query]);
  return mode;
};

const ACCENT_SWATCHES = [
  { label: "Ink", value: "#18181b" },
  { label: "Blue", value: "#2563eb" },
  { label: "Emerald", value: "#047857" },
  { label: "Violet", value: "#6d28d9" },
  { label: "Amber", value: "#b45309" },
  { label: "Rose", value: "#be123c" },
] as const;

const PAGE_COLORS = [
  { path: ["page", "accent"], label: "Accent" },
  { path: ["page", "canvas"], label: "Page background" },
  { path: ["page", "surface"], label: "Card surface" },
  { path: ["page", "text"], label: "Text" },
] as const;
const TABLE_COLORS = [
  { path: ["table", "accent"], label: "Accent" },
  { path: ["table", "surface"], label: "Table surface" },
  { path: ["table", "headerBackground"], label: "Header background" },
  { path: ["table", "text"], label: "Text" },
] as const;
const RADIUS_OPTIONS: Option[] = [
  { value: "0", label: "Square" },
  { value: "0.375rem", label: "Small" },
  { value: "0.5rem", label: "Medium" },
  { value: "0.75rem", label: "Large" },
  { value: "1.25rem", label: "XL" },
];
const SHADOW_OPTIONS: Option[] = [
  { value: "none", label: "Flat" },
  { value: "subtle", label: "Subtle" },
  { value: "elevated", label: "Elevated" },
];

const modeIcons = { light: FiSun, dark: FiMoon, system: FiMonitor } as const;

function SegmentedControl({
  label,
  options,
  value,
  onChange,
  disabled,
  inherit,
  withModeIcons,
}: {
  label: string;
  options: readonly Option[];
  value: unknown;
  onChange: (next: string) => void;
  disabled?: boolean;
  inherit: string;
  withModeIcons?: boolean;
}) {
  const active = typeof value === "string" ? value : "";
  const all = [{ value: "", label: inherit }, ...options];
  return (
    <div className="space-y-1.5">
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-ui-muted">{label}</span>
      <div role="group" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-ui-md border border-ui-border bg-ui-surface-subtle p-0.5">
        {all.map((option) => {
          const selected = active === option.value;
          const Icon = withModeIcons && option.value in modeIcons ? modeIcons[option.value as keyof typeof modeIcons] : null;
          return (
            <button
              key={option.value || "__inherit"}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus disabled:opacity-50 ${
                selected
                  ? "bg-ui-surface text-ui-foreground shadow-ui-sm ring-1 ring-ui-border"
                  : "text-ui-muted hover:text-ui-foreground"
              }`}
            >
              {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OptionSelect({ label, options, value, onChange, disabled, inherit }: { label: string; options: readonly Option[]; value: unknown; onChange: (next: string) => void; disabled?: boolean; inherit: string }) {
  const all = useMemo(() => [{ value: "", label: inherit }, ...options], [inherit, options]);
  return (
    <label className="block space-y-1.5 text-xs font-medium text-ui-foreground">
      <span>{label}</span>
      <Select<Option>
        aria-label={label}
        value={all.find((option) => option.value === (typeof value === "string" ? value : "")) ?? all[0]}
        options={all}
        disabled={disabled}
        onChange={(next) => onChange(next && !Array.isArray(next) ? (next as Option).value : "")}
      />
    </label>
  );
}

function ColorField({ label, value, inherited, onChange, disabled }: { label: string; value: unknown; inherited: string; onChange: (next: string | undefined) => void; disabled?: boolean }) {
  const current = typeof value === "string" ? value : "";
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [current]);
  const invalid = draft.trim() !== "" && !isSafeThemeColor(draft.trim());
  const swatch = /^#[\da-f]{6}$/i.test(current || inherited) ? current || inherited : "#000000";
  return (
    <div className="space-y-1 text-xs font-medium text-ui-foreground">
      <span>{label}</span>
      <div className="flex items-center gap-1.5">
        <Input type="color" aria-label={`${label} color picker`} value={swatch} disabled={disabled} className="h-8 w-9 shrink-0 cursor-pointer p-0.5" onChange={(event) => onChange(event.target.value)} />
        <Input
          aria-label={label}
          value={draft}
          placeholder={inherited}
          disabled={disabled}
          aria-invalid={invalid}
          className="h-8 w-full font-mono text-xs"
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            if (!next.trim()) onChange(undefined);
            else if (isSafeThemeColor(next.trim())) onChange(next.trim());
          }}
        />
      </div>
      {invalid && <p className="text-[11px] font-normal text-ui-danger">Use a HEX, RGB(A) or HSL(A) color.</p>}
    </div>
  );
}

const shadowCss = { none: "none", subtle: "0 1px 3px #1020440a, 0 1px 2px #10204406", elevated: "0 12px 36px #10204426, 0 2px 6px #10204414" } as const;

/** Token-driven preview mirroring the runtime's inset table, uppercase headers, borderless actions, and minimal footer. */
export function ThemePreview({ theme, scope }: { theme: ResolvedUITheme; scope: ThemeEditorProps["scope"] }) {
  const { page, table, typography } = theme;
  const cell: CSSProperties = { padding: `${table.cellPaddingY} ${table.cellPaddingX}`, borderTop: `1px solid ${table.rowBorder}`, fontFamily: typography.tableCell.fontFamily, fontSize: typography.tableCell.fontSize };
  const head: CSSProperties = { padding: `${table.headerPaddingY} ${table.cellPaddingX}`, textAlign: "left", fontFamily: typography.tableHeader.fontFamily, fontSize: typography.tableHeader.fontSize, fontWeight: typography.tableHeader.fontWeight, letterSpacing: typography.tableHeader.letterSpacing, textTransform: typography.tableHeader.textTransform, color: table.headerText, background: table.headerBackground };
  const rows = [["Ada Lovelace", "Active"], ["Grace Hopper", "Pending"], ["Alan Turing", "Active"]];
  return (
    <div data-testid={`${scope}-theme-preview`} data-mode={theme.mode} data-preset={theme.preset} aria-label="Theme preview" role="img"
      style={{ background: page.canvas, color: page.text, padding: "1rem", borderRadius: "0.75rem", border: `1px solid ${table.border}`, fontFamily: typography.body.fontFamily }}>
      {scope === "page" && (
        <div style={{ marginBottom: "0.75rem" }}>
          <div style={{ color: page.title, fontFamily: typography.h1.fontFamily, fontWeight: typography.h1.fontWeight, fontSize: "1.0625rem" }}>Students</div>
          <div style={{ color: page.muted, fontSize: "0.75rem" }}>Preview of headings, surfaces, and accent</div>
        </div>
      )}
      <div style={{ background: table.surface, color: table.text, border: `${table.borderWidth} solid ${table.border}`, borderRadius: table.radius, boxShadow: shadowCss[table.shadow], overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", padding: "0.75rem 1rem", background: table.toolbarBackground }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.375rem", flex: 1, maxWidth: "10rem", height: "1.75rem", paddingInline: "0.5rem", borderRadius: table.inputRadius, border: `1px solid ${table.border}`, background: table.inputBackground, color: table.muted, fontSize: "0.75rem" }}>
            <FiSearch size={11} aria-hidden="true" />
            <span>Search</span>
          </span>
          <span style={{ background: table.accent, color: table.accentForeground, borderRadius: table.inputRadius, padding: "0.3125rem 0.75rem", fontSize: "0.75rem", fontWeight: 500 }}>Add</span>
        </div>
        <div style={{ padding: "0 1rem" }}>
          <div style={{ border: `1px solid ${table.rowBorder}`, borderRadius: table.inputRadius, overflow: "hidden" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={head}>Name</th><th style={head}>Status</th><th style={{ ...head, textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>
                {rows.map(([name, status], index) => (
                  <tr key={name} style={{ background: table.zebra && index % 2 === 1 ? table.zebraBackground : table.surface }}>
                    <td style={cell}>{name}</td>
                    <td style={cell}><span style={{ background: table.chipBackground, color: table.chipText, borderRadius: "999px", padding: "0.125rem 0.5rem", fontSize: "0.75rem" }}>{status}</span></td>
                    <td style={{ ...cell, textAlign: "right" }}>
                      <span style={{ display: "inline-flex", gap: "0.375rem", color: table.muted }}>
                        <FiEdit2 size={12} aria-hidden="true" />
                        <FiTrash2 size={12} aria-hidden="true" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", padding: "0.625rem 1rem", background: table.footerBackground, color: table.footerText, fontSize: "0.75rem" }}>
          <span>Rows: 10</span>
          <span>1–3 of 3</span>
        </div>
      </div>
    </div>
  );
}

export function ThemeEditor({ scope, value, onChange, disabled }: ThemeEditorProps) {
  const osSystemMode = usePreviewSystemMode();
  const [simulatedSystemMode, setSimulatedSystemMode] = useState<ThemeMode | null>(null);
  const previewSystemMode = simulatedSystemMode ?? osSystemMode;
  const [showAdvanced, setShowAdvanced] = useState(false);
  const resolved = useMemo(
    () => resolveUITheme(scope === "page" ? { page: value, systemMode: previewSystemMode } : { table: value, systemMode: previewSystemMode }),
    [scope, value, previewSystemMode],
  );
  const issues = useMemo(() => sanitizeUITheme(value).issues, [value]);
  const set = (path: readonly string[], next: unknown) => onChange(setThemeValue(value, path, next));
  const get = (path: readonly string[]) => getThemeValue(value, path);
  const inherit = inheritLabel(scope);
  const activePreset = typeof get(["preset"]) === "string" ? (get(["preset"]) as string) : "";
  const accentPath = scope === "page" ? (["page", "accent"] as const) : (["table", "accent"] as const);
  const shadowPath = scope === "page" ? (["page", "shadow"] as const) : (["table", "shadow"] as const);
  const activeAccent = typeof get(accentPath) === "string" ? (get(accentPath) as string) : "";
  const fontRoles = scope === "page"
    ? [{ path: ["typography", "heading", "fontFamily"], label: "Heading font" }, { path: ["typography", "body", "fontFamily"], label: "Body font" }]
    : [{ path: ["typography", "tableHeader", "fontFamily"], label: "Header font" }, { path: ["typography", "tableCell", "fontFamily"], label: "Cell font" }];
  const colors = scope === "page" ? PAGE_COLORS : TABLE_COLORS;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(310px,410px)]">
      <div className="space-y-5">
        <section aria-label="Theme preset" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ui-muted">Preset</span>
            {activePreset && (
              <button type="button" disabled={disabled} onClick={() => set(["preset"], "")} className="text-xs text-ui-muted underline-offset-2 hover:text-ui-foreground hover:underline">
                Use {inherit.toLowerCase()}
              </button>
            )}
          </div>
          <div role="group" aria-label="Theme preset" className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {THEME_PRESET_OPTIONS.map((option) => {
              const preview = resolveUITheme({ page: { preset: option.value }, systemMode: previewSystemMode });
              const selected = activePreset === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => set(["preset"], selected ? "" : option.value)}
                  className={`group flex flex-col gap-2 rounded-ui-lg border p-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus disabled:opacity-50 ${
                    selected
                      ? "border-ui-ink bg-ui-surface shadow-ui-sm ring-1 ring-ui-ink/20"
                      : "border-ui-border bg-ui-surface hover:border-ui-foreground/30"
                  }`}
                >
                  {/* Miniature UI wireframe */}
                  <div
                    aria-hidden="true"
                    className="h-14 w-full overflow-hidden rounded-md border p-1.5"
                    style={{ background: preview.page.canvas, borderColor: preview.table.border }}
                  >
                    <div
                      className="flex h-full flex-col overflow-hidden border"
                      style={{
                        background: preview.table.surface,
                        borderColor: preview.table.border,
                        borderRadius: preview.table.radius === "0" ? "0px" : "4px",
                      }}
                    >
                      <div className="flex items-center justify-between px-1.5 py-1" style={{ background: preview.table.headerBackground }}>
                        <span className="h-1 w-6 rounded-full opacity-50" style={{ background: preview.table.headerText }} />
                        <span className="h-1.5 w-3 rounded-full" style={{ background: preview.table.accent }} />
                      </div>
                      <div className="flex flex-1 flex-col justify-evenly px-1.5 py-0.5">
                        <span className="h-1 w-full rounded-full opacity-25" style={{ background: preview.table.text }} />
                        <span
                          className="h-1 w-3/4 rounded-full"
                          style={{
                            background: preview.table.zebra ? preview.table.zebraBackground : preview.table.text,
                            opacity: preview.table.zebra ? 1 : 0.15,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <span className="truncate text-xs font-semibold text-ui-foreground">{option.label}</span>
                    {selected && <FiCheck className="h-3.5 w-3.5 shrink-0 text-ui-foreground" aria-hidden="true" />}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-ui-muted">
            {THEME_PRESET_OPTIONS.find((option) => option.value === resolved.preset)?.description}
            {resolved.modeSetting === "system" ? " · Adapts automatically to each viewer's light/dark OS setting." : ""}
          </p>
        </section>

        <section aria-label="Mode and density" className="flex flex-wrap gap-4 border-t border-ui-border pt-4">
          <SegmentedControl label="Color mode" inherit={inherit} options={THEME_MODE_OPTIONS} value={get(["mode"])} disabled={disabled} withModeIcons onChange={(next) => set(["mode"], next)} />
          <SegmentedControl label="Density" inherit={inherit} options={THEME_DENSITY_OPTIONS} value={get(["density"])} disabled={disabled} onChange={(next) => set(["density"], next)} />
          <SegmentedControl label="Elevation" inherit={inherit} options={SHADOW_OPTIONS} value={get(shadowPath)} disabled={disabled} onChange={(next) => set(shadowPath, next)} />
        </section>

        <section aria-label="Accent color" className="space-y-2.5 border-t border-ui-border pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ui-muted">Accent color</span>
            {activeAccent && (
              <button type="button" disabled={disabled} onClick={() => set(accentPath, undefined)} className="text-xs text-ui-muted hover:text-ui-foreground hover:underline">
                Clear accent
              </button>
            )}
          </div>
          <div role="group" aria-label="Quick accent colors" className="flex flex-wrap items-center gap-2">
            {ACCENT_SWATCHES.map((swatch) => {
              const selected = activeAccent.toLowerCase() === swatch.value.toLowerCase();
              return (
                <button
                  key={swatch.value}
                  type="button"
                  disabled={disabled}
                  aria-label={swatch.label}
                  aria-pressed={selected}
                  title={swatch.label}
                  onClick={() => set(accentPath, selected ? undefined : swatch.value)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus ${
                    selected ? "ring-2 ring-ui-foreground ring-offset-2" : "border-black/15"
                  }`}
                  style={{ background: swatch.value }}
                >
                  {selected && <FiCheck className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </section>

        {scope === "page" && (
          <section aria-label="Personalization" className="border-t border-ui-border pt-4">
            <Switch
              label="Let viewers choose their own theme"
              description="Shows a theme and light/dark picker in the page header. Choices are saved per viewer, tenant, project, and page."
              checked={get(["allowPersonalization"]) === true}
              disabled={disabled}
              onCheckedChange={(checked) => set(["allowPersonalization"], checked ? true : undefined)}
            />
          </section>
        )}

        {scope === "table" && (
          <section aria-label="Table style" className="space-y-3 border-t border-ui-border pt-4">
            <SegmentedControl label="Corner radius" inherit={inherit} options={RADIUS_OPTIONS} value={get(["table", "radius"])} disabled={disabled} onChange={(next) => set(["table", "radius"], next)} />
            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <Switch label="Striped rows" checked={resolved.table.zebra} disabled={disabled} onCheckedChange={(checked) => set(["table", "zebra"], checked)} />
              <Switch label="Sticky header" checked={resolved.table.stickyHeader} disabled={disabled} onCheckedChange={(checked) => set(["table", "stickyHeader"], checked)} />
            </div>
          </section>
        )}

        <section aria-label="Custom typography and colors" className="border-t border-ui-border pt-3">
          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((open) => !open)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-ui-muted transition-colors hover:text-ui-foreground"
          >
            <FiSliders className="h-3.5 w-3.5" aria-hidden="true" />
            {showAdvanced ? "Hide custom fonts & colors" : "Custom fonts & colors"}
          </button>
          {showAdvanced && (
            <div className="mt-4 space-y-4 rounded-ui-md border border-ui-border bg-ui-surface-subtle/40 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {fontRoles.map((role) => (
                  <OptionSelect key={role.label} label={role.label} inherit={inherit} options={THEME_FONT_OPTIONS} value={get(role.path)} disabled={disabled} onChange={(next) => set(role.path, next)} />
                ))}
              </div>
              <div className="grid gap-3 border-t border-ui-border pt-3 sm:grid-cols-2">
                {colors.map((color) => (
                  <ColorField key={color.label} label={color.label} value={get(color.path)} disabled={disabled}
                    inherited={String(getThemeValue(resolved as unknown as UIThemeConfig, color.path) ?? "")}
                    onChange={(next) => set(color.path, next)} />
                ))}
              </div>
            </div>
          )}
        </section>

        {issues.length > 0 && (
          <div role="alert" className="rounded-ui-md border border-ui-warning/30 bg-ui-warning/10 p-3 text-xs text-ui-foreground">
            <p className="font-semibold">Some saved theme values are invalid and will be ignored:</p>
            <ul className="mt-1 list-disc pl-4 font-mono">{issues.slice(0, 5).map((issue) => <li key={issue.path}>{issue.path}</li>)}</ul>
          </div>
        )}

        <GenericButton variant="outline" size="sm" disabled={disabled || !value} onClick={() => onChange(undefined)} iconLeft={<FiRotateCcw size={14} />}>
          Reset appearance
        </GenericButton>
      </div>
      <div className="space-y-2.5 xl:sticky xl:top-0 xl:self-start">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ui-muted">
            Live preview · {resolved.preset} · {resolved.mode === "dark" ? "Dark" : "Light"}
          </p>
          {resolved.modeSetting === "system" && (
            <div role="group" aria-label="Simulate system appearance" className="inline-flex rounded border border-ui-border bg-ui-surface-subtle p-0.5 text-[11px]">
              <button
                type="button"
                aria-pressed={previewSystemMode === "light"}
                onClick={() => setSimulatedSystemMode("light")}
                className={`rounded px-2 py-0.5 font-medium ${previewSystemMode === "light" ? "bg-ui-surface text-ui-foreground shadow-ui-sm" : "text-ui-muted"}`}
              >
                Light
              </button>
              <button
                type="button"
                aria-pressed={previewSystemMode === "dark"}
                onClick={() => setSimulatedSystemMode("dark")}
                className={`rounded px-2 py-0.5 font-medium ${previewSystemMode === "dark" ? "bg-ui-surface text-ui-foreground shadow-ui-sm" : "text-ui-muted"}`}
              >
                Dark
              </button>
            </div>
          )}
        </div>
        <ThemePreview theme={resolved} scope={scope} />
        {scope === "table" && <p className="text-xs text-ui-muted">Unset options inherit the page appearance at runtime.</p>}
      </div>
    </div>
  );
}
