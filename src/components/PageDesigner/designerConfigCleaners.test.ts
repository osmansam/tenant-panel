import { describe, expect, it } from "vitest";
import type { FormComponentConfig, TableComponentConfig } from "../../types/page";
import { cleanFormConfig, cleanTableConfig } from "./designerConfigCleaners";

const table = (value: object) => cleanTableConfig(value as unknown as TableComponentConfig);
const form = (value: object) => cleanFormConfig({ schemaName: " order ", fields: [], ...value } as unknown as FormComponentConfig);

describe("saving table settings", () => {
  it("keeps only the settings that belong to each column type", () => {
    const { columns } = table({ columns: [
      { field: "  " },
      { field: " day ", type: "date", dateFormat: "DD/MM", displayName: " Day " },
      { field: "name", type: "field", dateFormat: "DD/MM", fallbackValue: "unused" },
      { field: "owner", type: "lookupLabel", lookup: { schemaName: " user ", labelField: " name " }, fallbackValue: " None " },
      { field: "other", type: "lookupLabel", lookup: { schemaName: "user", labelField: " " } },
      { field: "state", type: "computedLabel", fallbackValue: " ? ", computedLabelRules: [{ condition: " a=1 ", value: " One " }, { condition: " ", value: "" }, { value: "Two" }] },
    ] });
    expect(columns).toEqual([
      { field: "day", type: "date", displayName: "Day", dateFormat: "DD/MM" },
      { field: "name" },
      { field: "owner", type: "lookupLabel", lookup: { schemaName: "user", matchField: "_id", labelField: "name" }, fallbackValue: "None" },
      { field: "other", type: "lookupLabel" },
      { field: "state", type: "computedLabel", fallbackValue: "?", computedLabelRules: [{ condition: "a=1", value: "One" }, { condition: "", value: "Two" }] },
    ]);
  });

  it("fills progress bar defaults and preserves explicit choices", () => {
    const { columns } = table({ columns: [
      { field: "done", type: "progressBar" },
      { field: "done", type: "progressBar", progressBar: { sourceField: " ratio ", max: 20, maxField: " total ", color: " red ", trackColor: " blue ", height: 4, width: 90, showValue: false, colorRules: [{ condition: " a ", color: " green " }, { condition: "", color: "" }] } },
    ] });
    expect(columns?.map(column => column.progressBar)).toEqual([
      { sourceField: "done", max: 8, color: "#4d9f24", trackColor: "#e7e5df", height: 12, width: 260, showValue: true },
      { sourceField: "ratio", max: 20, maxField: "total", color: "red", trackColor: "blue", height: 4, width: 90, showValue: false, colorRules: [{ condition: "a", color: "green" }] },
    ]);
  });

  it("saves usable nested rows and drops incomplete ones", () => {
    const nestedRows = { enabled: true, field: " items ", header: " Lines ", columns: [
      { field: " " }, { field: " at ", type: "date", dateFormat: "YYYY", displayName: " At " },
      { field: "sku", type: "lookupLabel", lookup: { schemaName: "sku", matchField: " code ", labelField: "name" }, fallbackValue: " - " },
    ] };
    expect(table({ nestedRows }).nestedRows).toEqual({ enabled: true, field: "items", header: "Lines", columns: [
      { field: "at", displayName: "At", type: "date", dateFormat: "YYYY" },
      { field: "sku", type: "lookupLabel", lookup: { schemaName: "sku", matchField: "code", labelField: "name" }, fallbackValue: "-" },
    ] });
    expect(table({ nestedRows: { ...nestedRows, enabled: false } })).not.toHaveProperty("nestedRows");
    expect(table({ nestedRows: { ...nestedRows, field: " " } })).not.toHaveProperty("nestedRows");
    expect(table({ nestedRows: { ...nestedRows, columns: [{ field: " " }] } })).not.toHaveProperty("nestedRows");
  });

  it("trims cache keys and keeps an explicitly disabled search", () => {
    expect(table({ enableSearch: false, cache: { invalidateKeys: [" a ", " "] } })).toMatchObject({ enableSearch: false, cache: { invalidateKeys: ["a"] } });
    const empty = table({ enableSearch: true, cache: { invalidateKeys: [" "] } });
    expect(empty).not.toHaveProperty("enableSearch");
    expect(empty).not.toHaveProperty("cache");
  });
});

describe("saving form settings", () => {
  it("applies layout, field and submit defaults", () => {
    const saved = form({ fields: [{ formKey: " name ", type: "text" }, { formKey: " ", type: "text" }, { formKey: "x" }] });
    expect(saved).toMatchObject({ title: "", schemaName: "order", layout: { variant: "page", columns: 2, areas: [] }, objectLists: [], actions: [], submit: { mode: "create", buttonName: "" } });
    expect(saved.fields).toHaveLength(1);
    expect(saved.fields?.[0]).toMatchObject({ formKey: "name", label: "name", area: "main", width: "full", order: 1 });
  });

  it("cleans areas, option templates and repeated source fields", () => {
    const saved = form({ layout: { areas: [{ key: "main", title: " Main " }, { key: "" }] }, fields: [{ formKey: "item", type: "select", sourceDataFields: [" a ", "a", ""], invalidateKeys: [" k ", ""], optionDisplay: { leftTemplate: " {{name}} " } }] });
    expect(saved.layout?.areas).toEqual([{ key: "main", title: "Main", className: "" }]);
    expect(saved.fields?.[0]).toMatchObject({ sourceDataFields: ["a"], invalidateKeys: ["k"], optionDisplay: { leftTemplate: "{{name}}", rightTemplate: "" } });
  });

  it("links an add action to its own list and fills row action defaults", () => {
    const saved = form({ objectLists: [
      { key: " lines ", addAction: { sourceFields: ["a", ""], targetObjectList: "wrong" }, actions: [{ kind: "remove", label: " Remove " }] },
      { key: "plain", title: " Plain ", area: "left" }, { key: " " },
    ] });
    expect(saved.objectLists).toHaveLength(2);
    expect(saved.objectLists?.[0]).toMatchObject({ key: "lines", title: "lines", area: "right", source: "embedded", addAction: { kind: "addObject", label: "Add Item", area: "left", targetObjectList: "lines", sourceFields: ["a"], clearSourceFields: [], enabled: true }, actions: [{ label: "Remove", position: "end", icon: "", field: "" }] });
    expect(saved.objectLists?.[1]).toMatchObject({ title: "Plain", area: "left", addAction: undefined, actions: [] });
  });

  it("places submit actions on the right and keeps disabled actions disabled", () => {
    const saved = form({ actions: [{ kind: "submit" }, { kind: "cancel", enabled: false, order: 9 }] });
    expect(saved.actions?.map(action => [action.area, action.enabled, action.order])).toEqual([["right", true, 1], ["left", false, 9]]);
  });

  it("saves only the target settings its submit mode uses", () => {
    expect(form({ submit: { mode: "createMany", bulkObjectListKey: " lines " } }).submit).toEqual({ mode: "createMany", buttonName: "", bulkObjectListKey: "lines" });
    expect(form({ submit: { mode: "workflow", workflowSchema: " order ", workflowName: " ship " } }).submit).toEqual({ mode: "workflow", buttonName: "", bulkObjectListKey: "", workflowSchema: "order", workflowName: "ship" });
  });
});
