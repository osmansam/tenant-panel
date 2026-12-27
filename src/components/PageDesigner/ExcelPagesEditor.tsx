import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FiFileText, FiTrash2 } from "react-icons/fi";
import type { ImportPage, ImportTable } from "../../utils/api/excelImport";
import {
  moveTable,
  NEW_PAGE,
  NO_PAGE,
  pageTitle,
  type PageLayout,
} from "../../utils/excelPages";
import { cn } from "../../utils/cn";
import { Badge, Button, Field, Input, Select } from "../ui";

interface ExcelPagesEditorProps {
  tables: ImportTable[];
  pages: ImportPage[];
  /** Null after the pages have been changed by hand. */
  layout: PageLayout | null;
  suggested: PageLayout;
  disabled: boolean;
  onLayoutChange: (layout: PageLayout) => void;
  onPagesChange: (pages: ImportPage[]) => void;
}

const MAX_NAME = 100;

export function ExcelPagesEditor({
  tables,
  pages,
  layout,
  suggested,
  disabled,
  onLayoutChange,
  onPagesChange,
}: ExcelPagesEditorProps) {
  const { t } = useTranslation();
  const groupName = useId();
  const single = tables.length === 1;

  const layouts: { value: PageLayout; label: string; description: string }[] = [
    {
      value: "separate",
      label: single ? t("One page") : t("A page for each file"),
      description: single
        ? t("Shows the imported records in a table")
        : t("Every file gets its own menu item"),
    },
    ...(suggested === "grouped"
      ? [
          {
            value: "grouped" as const,
            label: t("Related files together"),
            description: t("Closely related files share a page as tabs"),
          },
        ]
      : []),
    ...(single
      ? []
      : [
          {
            value: "tabs" as const,
            label: t("One page with tabs"),
            description: t("Every file is a tab on the same page"),
          },
        ]),
    {
      value: "none",
      label: t("No pages"),
      description: t("Only import the collections"),
    },
  ];

  const updatePage = (index: number, changes: Partial<ImportPage>) =>
    onPagesChange(
      pages.map((page, other) =>
        other === index ? { ...page, ...changes } : page,
      ),
    );
  const unplaced = tables.filter(
    (table) =>
      !pages.some((page) => page.tables.some((item) => item.key === table.key)),
  );

  const destinations = (current: number, alone: boolean) => [
    ...pages.flatMap((page, index) =>
      index === current
        ? []
        : [
            {
              value: String(index),
              label: page.name.trim() || t("Page {{number}}", { number: index + 1 }),
            },
          ],
    ),
    ...(alone ? [] : [{ value: String(NEW_PAGE), label: t("New page") }]),
    ...(current === NO_PAGE
      ? []
      : [{ value: String(NO_PAGE), label: t("No page") }]),
  ];
  const mover = (
    table: ImportPage["tables"][number],
    fileName: string,
    current: number,
    alone: boolean,
  ) => (
    <Select
      aria-label={
        current === NO_PAGE
          ? t("Add {{name}} to", { name: fileName })
          : t("Move {{name}} to", { name: fileName })
      }
      value={null}
      placeholder={current === NO_PAGE ? t("Add to…") : t("Move to…")}
      disabled={disabled}
      options={destinations(current, alone)}
      onChange={(next) => {
        if (next && "value" in next) {
          onPagesChange(moveTable(pages, table, Number(next.value)));
        }
      }}
    />
  );

  return (
    <div className="space-y-4">
      <fieldset
        disabled={disabled}
        className="grid min-w-0 gap-3 border-0 p-0 sm:grid-cols-2"
      >
        <legend className="sr-only">{t("Page layout")}</legend>
        {layouts.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-ui-lg border p-3",
              layout === option.value
                ? "border-ui-primary bg-ui-active-subtle"
                : "border-ui-border hover:border-ui-border-hover",
            )}
          >
            <Input
              type="radio"
              name={groupName}
              aria-label={option.label}
              className="mt-1 h-4 w-4 shrink-0"
              checked={layout === option.value}
              onChange={() => onLayoutChange(option.value)}
            />
            <span className="min-w-0 text-sm">
              <span className="flex min-h-6 flex-wrap items-center gap-2 font-medium text-ui-foreground">
                {option.label}
                {option.value === suggested && <Badge>{t("Suggested")}</Badge>}
              </span>
              <span className="mt-0.5 block text-ui-muted">
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {pages.length > 0 && (
        <ul className="space-y-3">
          {pages.map((page, index) => (
            <li
              key={index}
              aria-label={t("Page {{number}}", { number: index + 1 })}
              className="rounded-ui-lg border border-ui-border p-4"
            >
              <div className="flex items-start gap-3">
                <Field
                  className="flex-1"
                  label={t("Page name")}
                  error={page.name.trim() ? undefined : t("Enter a name")}
                >
                  {({ controlId, describedBy, invalid }) => (
                    <Input
                      id={controlId}
                      aria-describedby={describedBy}
                      aria-invalid={invalid || undefined}
                      maxLength={MAX_NAME}
                      value={page.name}
                      disabled={disabled}
                      onChange={(event) =>
                        updatePage(index, { name: event.target.value })
                      }
                    />
                  )}
                </Field>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="mt-7"
                  aria-label={t("Remove page {{name}}", { name: page.name })}
                  disabled={disabled}
                  onClick={() =>
                    onPagesChange(pages.filter((_, other) => other !== index))
                  }
                >
                  <FiTrash2 aria-hidden="true" size={14} />
                </Button>
              </div>
              <ul className="mt-3 space-y-2">
                {page.tables.map((table) => {
                  const file = tables.find((item) => item.key === table.key);
                  const fileName = file?.fileName ?? "";
                  return (
                    <li
                      key={table.key}
                      className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem]"
                    >
                      <span
                        className={cn(
                          "flex min-w-0 items-center gap-2 text-sm text-ui-muted",
                          page.tables.length === 1 && "sm:col-span-2",
                        )}
                      >
                        <FiFileText aria-hidden="true" className="shrink-0" />
                        <span className="truncate">{fileName}</span>
                      </span>
                      {page.tables.length > 1 && (
                        <Input
                          aria-label={t("Tab name for {{name}}", {
                            name: fileName,
                          })}
                          aria-invalid={!table.title.trim() || undefined}
                          maxLength={MAX_NAME}
                          value={table.title}
                          disabled={disabled}
                          onChange={(event) =>
                            updatePage(index, {
                              tables: page.tables.map((item) =>
                                item.key === table.key
                                  ? { ...item, title: event.target.value }
                                  : item,
                              ),
                            })
                          }
                        />
                      )}
                      {mover(table, fileName, index, page.tables.length === 1)}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {layout !== "none" && unplaced.length > 0 && (
        <div className="rounded-ui-lg border border-dashed border-ui-border p-4">
          <p className="text-sm text-ui-muted">
            {t("Imported without a page")}
          </p>
          <ul className="mt-2 space-y-2">
            {unplaced.map((table) => (
              <li
                key={table.key}
                className="grid items-center gap-2 text-sm text-ui-foreground sm:grid-cols-[minmax(0,1fr)_10rem]"
              >
                <span className="truncate">{table.fileName}</span>
                {mover(
                  { key: table.key, title: pageTitle(table) },
                  table.fileName,
                  NO_PAGE,
                  false,
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
