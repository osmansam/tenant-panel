// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BACKGROUND_TEMPLATE_STARTERS } from "../fixtures/backgroundStarters";
import { TemplatePanel } from "./TemplatePanel";

const starter = BACKGROUND_TEMPLATE_STARTERS[0];

function mount(onSelectStarter = vi.fn()) {
  render(
    <TemplatePanel
      templates={[]}
      starters={[starter]}
      onSaveAsTemplate={vi.fn()}
      onImportTemplate={vi.fn()}
      onUseTemplate={vi.fn()}
      onSelectStarter={onSelectStarter}
    />,
  );
  return onSelectStarter;
}

describe("React Bits starter template panel integration", () => {
  it("classifies the starter as a hero instead of a feature", async () => {
    const user = userEvent.setup();
    mount();

    await user.click(screen.getByRole("tab", { name: /Heroes/ }));
    expect(screen.getByText("React Bits background lab")).toBeTruthy();

    await user.click(screen.getByRole("tab", { name: /Features/ }));
    expect(screen.queryByText("React Bits background lab")).toBeNull();
    expect(screen.getByText("No templates in this category.")).toBeTruthy();
  });

  it("applies the starter with its navbar intact", async () => {
    const user = userEvent.setup();
    const onSelectStarter = mount();

    await user.click(screen.getByRole("tab", { name: /Heroes/ }));
    await user.click(screen.getByRole("button", { name: /React Bits background lab/ }));

    expect(onSelectStarter).toHaveBeenCalledTimes(1);
    const document = onSelectStarter.mock.calls[0][0];
    expect(document.id).toBe("hero-react-bits-showcase");
    expect(document.root.children[0].children.map((child: { id: string }) => child.id)).toEqual([
      "reactbits-nav",
      "reactbits-content",
    ]);
  });
});
