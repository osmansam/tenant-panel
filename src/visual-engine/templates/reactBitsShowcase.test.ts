import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ComponentNode } from "../model";
import { migrateComponentDocument } from "../model/migrations";
import { resolveNodeEffects, validateEffectProps } from "../effects/core";
import { ozmishowEffectRegistry } from "../effects/registry";
import { VisualRenderer } from "../renderer/VisualRenderer";
import { STARTER_CATALOG, loadStarter } from "./starterCatalog";

async function loadReactBitsStarter() {
  const entry = STARTER_CATALOG.find((candidate) => candidate.id === "hero-react-bits-showcase");
  expect(entry).toBeDefined();
  const loaded = await loadStarter(entry!);
  const migrated = migrateComponentDocument(loaded);
  expect(migrated.success).toBe(true);
  if (!migrated.success) throw new Error(JSON.stringify(migrated.issues));
  return migrated.value;
}

function findNode(root: ComponentNode, id: string): ComponentNode | undefined {
  if (root.id === id) return root;
  if (!("children" in root)) return undefined;
  for (const child of root.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return undefined;
}

describe("React Bits background starter", () => {
  it("keeps the navbar and hero content as positioned grid children", async () => {
    const document = await loadReactBitsStarter();
    expect(document.id).toBe("hero-react-bits-showcase");

    const grid = document.root.children[0];
    expect(grid.type).toBe("grid");
    if (grid.type !== "grid") throw new Error("React Bits shell is not a grid");
    expect(grid.children.map((child) => child.id)).toEqual(["reactbits-nav", "reactbits-content"]);

    for (const child of grid.children) {
      expect(child.layout?.placement, child.id).toBeDefined();
      for (const breakpoint of ["mobile", "tablet", "desktop"] as const) {
        const placement = child.layout?.placement?.[breakpoint];
        expect(placement, `${child.id}.${breakpoint}`).toBeDefined();
        expect(placement!.row).toBeGreaterThanOrEqual(1);
        expect(placement!.row + placement!.rowSpan).toBeLessThanOrEqual(13);
      }
    }
  });

  it("keeps the Threads effect registered and valid", async () => {
    const document = await loadReactBitsStarter();
    const attachment = document.root.effects?.[0];
    expect(attachment?.effectId).toBe("reactbits.background.threads");
    const registration = ozmishowEffectRegistry.get(attachment!.effectId);
    expect(registration).toBeDefined();
    expect(validateEffectProps(registration!, attachment!.props)).toMatchObject({ success: true });
    expect(resolveNodeEffects(document.root, ozmishowEffectRegistry).all[0]).toMatchObject({
      status: "ready",
      diagnostics: [],
    });
  });

  it("uses fixed light text paints that keep contrast in every palette", async () => {
    const document = await loadReactBitsStarter();
    const expectedPaints = {
      "reactbits-brand": "#ffffff",
      "reactbits-features": "#cbd5e1",
      "reactbits-about": "#cbd5e1",
      "reactbits-badge": "#cbd5e1",
      "reactbits-title": "#ffffff",
      "reactbits-description": "#cbd5e1",
      "reactbits-secondary": "#cbd5e1",
    } as const;

    for (const [id, value] of Object.entries(expectedPaints)) {
      const node = findNode(document.root, id);
      expect(node, id).toBeDefined();
      expect(node?.style?.textPaint, id).toMatchObject({ kind: "custom", value });
      expect(node?.style?.color?.text, `${id} must not depend on a palette-relative token`).toBeUndefined();
    }
  });

  it("renders the restored navbar and contrast-safe heading", async () => {
    const document = await loadReactBitsStarter();
    const markup = renderToStaticMarkup(createElement(VisualRenderer, {
      document,
      mode: "preview",
      effectRegistry: ozmishowEffectRegistry,
    }));

    expect(markup).toContain("Ozmishow Effects");
    expect(markup).toContain("Make every background feel alive.");
    expect(markup).toContain("color:#ffffff");
    expect(markup).toContain("color:#cbd5e1");
  });
});
