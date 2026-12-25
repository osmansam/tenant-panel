// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ThemeEditor } from "./ThemeEditor";
import { cleanTableConfig } from "./designerConfigCleaners";
import type { UIThemeConfig } from "../../utils/uiTheme";

afterEach(cleanup);

function ControlledEditor({
  scope,
  initial,
  onCapture,
}: {
  scope: "page" | "table";
  initial?: UIThemeConfig;
  onCapture?: (value: UIThemeConfig | undefined) => void;
}) {
  const [value, setValue] = useState<UIThemeConfig | undefined>(initial);
  return (
    <ThemeEditor
      scope={scope}
      value={value}
      onChange={(next) => {
        setValue(next);
        onCapture?.(next);
      }}
    />
  );
}

describe("ThemeEditor", () => {
  it("updates page preset, mode, personalization, color, live preview, and resets cleanly", async () => {
    const user = userEvent.setup();
    let latest: UIThemeConfig | undefined;
    render(<ControlledEditor scope="page" onCapture={(v) => { latest = v; }} />);

    await user.click(screen.getByRole("button", { name: /Executive/i }));
    expect(latest?.preset).toBe("executive");
    expect(screen.getByTestId("page-theme-preview").getAttribute("data-preset")).toBe("executive");

    await user.click(screen.getByRole("button", { name: /^Dark$/i }));
    expect(latest?.mode).toBe("dark");
    expect(screen.getByTestId("page-theme-preview").getAttribute("data-mode")).toBe("dark");

    await user.click(screen.getByRole("button", { name: "Emerald" }));
    expect(latest?.page?.accent).toBe("#047857");

    await user.click(screen.getByRole("switch", { name: /Let viewers choose their own theme/i }));
    expect(latest?.allowPersonalization).toBe(true);

    await user.click(screen.getByRole("button", { name: /Custom fonts & colors/i }));
    const accentInput = screen.getByRole("textbox", { name: "Accent" });
    fireEvent.change(accentInput, { target: { value: "#115e59" } });
    expect(latest?.page?.accent).toBe("#115e59");

    await user.click(screen.getByRole("button", { name: /Reset appearance/i }));
    expect(latest).toBeUndefined();
    expect(screen.getByTestId("page-theme-preview").getAttribute("data-preset")).toBe("modern");
  });

  it("supports table-scoped options and cleanTableConfig preserves valid themes", async () => {
    const user = userEvent.setup();
    let latest: UIThemeConfig | undefined;
    render(
      <ControlledEditor
        scope="table"
        initial={{ preset: "compact", mode: "system", table: { zebra: true } }}
        onCapture={(v) => { latest = v; }}
      />,
    );

    expect(screen.queryByRole("switch", { name: /Let viewers choose their own theme/i })).toBeNull();
    expect(screen.getByRole("switch", { name: /Striped rows/i }).getAttribute("aria-checked")).toBe("true");

    await user.click(screen.getByRole("switch", { name: /Sticky header/i }));
    expect(latest?.table?.stickyHeader).toBe(false);

    const cleaned = cleanTableConfig({
      theme: { preset: "night", mode: "system", table: { zebra: true, surface: "url(bad)" } },
      columns: [{ field: "name" }],
    });
    expect(cleaned.theme).toEqual({ preset: "night", mode: "system", table: { zebra: true } });

    const stripped = cleanTableConfig({
      theme: { preset: "unknown" as never },
      columns: [{ field: "name" }],
    });
    expect(stripped.theme).toBeUndefined();
  });
});
