import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiPlus, FiUpload } from "react-icons/fi";
import { toast } from "react-toastify";
import { cn } from "../../utils/cn";
import { apiErrorMessage } from "../../utils/api/errorMessage";
import {
  calculationNames,
  countUndecided,
  isLinkComplete,
  useExcelImport,
  type CalculationReport,
  type ExcelAnalysis,
  type ImportLink,
  type ImportPage,
  type LinkReport,
  type SuggestedCalculation,
} from "../../utils/api/excelImport";
import {
  layoutPages,
  pagesComplete,
  plannedPages,
  suggestLayout,
  type PageLayout,
} from "../../utils/excelPages";
import { GenericButton } from "../panelComponents/FormElements/GenericButton";
import { Button, Field, Input, ResponsiveActionBar, Select, WorkspaceDialog } from "../ui";
import { ExcelCalculationCard } from "./ExcelCalculationCard";
import { ExcelLinkCard } from "./ExcelLinkCard";
import { ExcelLinkDiagram } from "./ExcelLinkDiagram";
import { ExcelPagesEditor } from "./ExcelPagesEditor";

interface ExcelUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadSuccess?: () => void;
}

interface ReviewLink {
  id: number;
  link: ImportLink;
  report?: LinkReport;
}

interface ReviewCalculation {
  suggestion: SuggestedCalculation;
  equation: string;
  active: boolean;
  report?: CalculationReport;
}

const planned = ({ suggestion, equation }: ReviewCalculation) => ({
  source: suggestion.source,
  column: suggestion.column,
  equation: equation.trim(),
});
const isChecked = (item: ReviewCalculation) =>
  item.active && Boolean(item.equation.trim());

const usesLinkedRecord = (item: ReviewCalculation) =>
  isChecked(item) && /[A-Za-z_]\w*\s*\./.test(item.equation);

const RECHECK_DELAY = 350;
const COLLECTION_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

export function ExcelUploadModal(props: ExcelUploadModalProps) {
  // Mounting on open gives every import a clean start.
  return props.isOpen ? <ExcelImportDialog {...props} /> : null;
}

function ExcelImportDialog({ onClose, onUploadSuccess }: ExcelUploadModalProps) {
  const { t } = useTranslation();
  const { analyze, importFiles } = useExcelImport();

  const [files, setFiles] = useState<File[]>([]);
  const [analysis, setAnalysis] = useState<ExcelAnalysis | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [links, setLinks] = useState<ReviewLink[]>([]);
  const [calculations, setCalculations] = useState<ReviewCalculation[]>([]);
  const [chosenLayout, setChosenLayout] = useState<PageLayout | null>(null);
  const [editedPages, setEditedPages] = useState<ImportPage[] | null>(null);
  const [busy, setBusy] = useState<"" | "reading" | "checking" | "importing">("");
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const latestCheck = useRef(0);
  const checkTimer = useRef<number>();

  useEffect(
    () => () => {
      latestCheck.current += 1;
      window.clearTimeout(checkTimer.current);
    },
    [],
  );

  const importing = busy === "importing";
  const tables = analysis?.tables ?? [];
  const currentLinks = links.map((item) => item.link);
  const suggestedLayout = suggestLayout(tables, currentLinks);
  // "Grouped" stops being an option when the links no longer support it.
  const layout =
    chosenLayout && (chosenLayout !== "grouped" || suggestedLayout === "grouped")
      ? chosenLayout
      : suggestedLayout;
  // Until someone edits the pages, they follow the links on screen.
  const pages =
    editedPages ??
    layoutPages(layout, tables, currentLinks, t("Imported data"));

  const addFiles = (incoming: FileList | null) => {
    const selected = Array.from(incoming ?? []);
    const accepted = selected.filter((file) => /\.xlsx$/i.test(file.name));
    setError(
      accepted.length < selected.length
        ? t("Only .xlsx files can be imported. Save older Excel files as .xlsx first.")
        : "",
    );
    // Choosing a file with the same name again replaces it.
    setFiles((current) => [
      ...current.filter(
        (file) => !accepted.some((added) => added.name === file.name),
      ),
      ...accepted,
    ]);
  };

  const readFiles = async () => {
    setBusy("reading");
    setError("");
    try {
      const result = await analyze(files);
      setAnalysis(result);
      setNames(
        Object.fromEntries(
          result.tables.map((table) => [table.key, table.schemaName]),
        ),
      );
      setLinks(
        result.links.map((link, index) => ({
          id: nextId.current++,
          link,
          report: result.reports[index],
        })),
      );
      setCalculations(
        result.suggestedCalculations.map((suggestion) => {
          const report =
            result.calculationReports[
              result.calculations.findIndex(
                (item) =>
                  item.source === suggestion.source &&
                  item.column === suggestion.column,
              )
            ];
          return {
            suggestion,
            equation: suggestion.equation,
            report,
            // Anything that does not match Excel is left for the user to turn on.
            active: Boolean(
              report &&
                !report.error &&
                !report.differenceCount &&
                !report.blockedCount,
            ),
          };
        }),
      );
    } catch (failure) {
      setError(apiErrorMessage(failure, t("The files could not be read")));
    } finally {
      setBusy("");
    }
  };

  const recheck = (next: ReviewLink[], nextCalculations = calculations) => {
    const check = ++latestCheck.current;
    window.clearTimeout(checkTimer.current);
    setError("");
    const complete = next.filter((item) => isLinkComplete(item.link));
    const checked = nextCalculations.filter(isChecked);
    if (!complete.length && !checked.length) {
      setBusy("");
      return;
    }
    setBusy("checking");
    // One change can affect every calculation, so no earlier result counts.
    setCalculations(
      nextCalculations.map((item) =>
        isChecked(item) ? { ...item, report: undefined } : item,
      ),
    );
    const run = async () => {
      try {
        const result = await analyze(files, {
          tables: [],
          // Decisions count here because calculations may use linked records.
          links: complete.map(({ link }) => link),
          calculations: checked.map(planned),
          pages: [],
        });
        if (check !== latestCheck.current) return;
        const reports = new Map(
          complete.map((item, index) => [item.id, result.reports[index]]),
        );
        setLinks((current) =>
          current.map((item) => ({ ...item, report: reports.get(item.id) })),
        );
        setCalculations((current) =>
          current.map((item) => {
            const index = checked.findIndex(
              (other) => other.suggestion === item.suggestion,
            );
            return index < 0
              ? item
              : { ...item, report: result.calculationReports[index] };
          }),
        );
      } catch (failure) {
        if (check !== latestCheck.current) return;
        setError(apiErrorMessage(failure, t("The links could not be checked")));
      }
      setBusy("");
    };
    checkTimer.current = window.setTimeout(() => void run(), RECHECK_DELAY);
  };

  const updateLinks = (next: ReviewLink[], needsCheck: boolean) => {
    // A changed link has no valid result until the server has checked it again.
    const updated = needsCheck
      ? next.map((item) =>
          links.includes(item) ? item : { ...item, report: undefined },
        )
      : next;
    setLinks(updated);
    if (needsCheck || calculations.some(usesLinkedRecord)) recheck(updated);
  };

  const updateCalculation = (
    suggestion: SuggestedCalculation,
    changes: { equation?: string; active?: boolean },
  ) => {
    const next = calculations.map((item) =>
      item.suggestion === suggestion
        ? { ...item, ...changes, report: undefined }
        : item,
    );
    setCalculations(next);
    recheck(links, next);
  };

  const addLink = (source: string) =>
    setLinks((current) => [
      ...current,
      {
        id: nextId.current++,
        link: {
          source,
          column: "",
          target: { kind: "", key: "" },
          matchBy: "",
          showAs: "",
          multiple: false,
          onMissing: "",
          onAmbiguous: "",
        },
      },
    ]);

  const nameError = (key: string) => {
    const name = (names[key] ?? "").trim();
    const table = analysis?.tables.find((item) => item.key === key);
    if (!COLLECTION_NAME.test(name)) {
      return t("Use letters, numbers and underscores, starting with a letter");
    }
    const lower = name.toLowerCase();
    if (
      (table?.nameTaken && lower === table.schemaName.toLowerCase()) ||
      analysis?.existing.some((item) => item.schemaName.toLowerCase() === lower)
    ) {
      return t("A collection with this name already exists");
    }
    const twice = Object.entries(names).some(
      ([other, value]) => other !== key && value.trim().toLowerCase() === lower,
    );
    return twice ? t("Two files use this name") : undefined;
  };

  const incomplete = links.some((item) => !isLinkComplete(item.link));
  const undecided = links.reduce(
    (sum, item) =>
      sum + (item.report ? countUndecided(item.link, item.report) : 0),
    0,
  );
  const badName = analysis?.tables.some((table) => nameError(table.key));
  const badCalculation = calculations.some(
    (item) => item.active && (!item.report || Boolean(item.report.error)),
  );
  const badPage = !pagesComplete(pages);
  const ready =
    !busy &&
    !badPage &&
    !badName &&
    !incomplete &&
    !badCalculation &&
    undecided === 0 &&
    links.every((item) => item.report);

  const runImport = async () => {
    if (!analysis) return;
    setBusy("importing");
    setError("");
    try {
      const result = await importFiles(files, {
        tables: analysis.tables.map((table) => ({
          key: table.key,
          schemaName: names[table.key].trim(),
        })),
        links: links.map((item) => item.link),
        calculations: calculations.filter((item) => item.active).map(planned),
        pages: plannedPages(pages),
      });
      const values = {
        count: result.collections.length,
        rows: result.collections.reduce(
          (sum, item) => sum + item.rowsInserted,
          0,
        ),
        pages: result.pages.map((page) => page.name).join(", "),
      };
      toast.success(
        result.pages.length
          ? t(
              "{{count}} collections imported with {{rows}} records. New pages: {{pages}}",
              values,
            )
          : t("{{count}} collections imported with {{rows}} records", values),
      );
      onUploadSuccess?.();
      onClose();
    } catch (failure) {
      setError(
        apiErrorMessage(
          failure,
          t("The import could not be completed. Nothing was saved."),
        ),
      );
      setBusy("");
    }
  };

  const hint = badName
    ? t("Fix the collection names to continue")
    : incomplete
      ? t("Finish or remove the incomplete link")
      : undecided > 0
        ? t("{{count}} values need a decision", { count: undecided })
        : badCalculation && !busy
          ? t("Finish the calculation or import plain values")
          : badPage
            ? t("Name every page and tab to continue")
            : "";

  return (
    <WorkspaceDialog
      open
      className={analysis ? undefined : "max-w-xl"}
      title={analysis ? t("Review collections and links") : t("Upload Excel files")}
      description={
        analysis
          ? t("Nothing is saved until you import.")
          : t("Add related files together, such as customers and orders, to link them.")
      }
      onClose={() => {
        if (!importing) onClose();
      }}
      footer={
        <ResponsiveActionBar>
          {hint && analysis && (
            <p className="mr-auto text-sm text-ui-muted">{hint}</p>
          )}
          <GenericButton
            variant="outline"
            disabled={importing}
            onClick={() => {
              if (!analysis) return onClose();
              latestCheck.current += 1;
              window.clearTimeout(checkTimer.current);
              setAnalysis(null);
              setLinks([]);
              setCalculations([]);
              setChosenLayout(null);
              setEditedPages(null);
              setBusy("");
              setError("");
            }}
          >
            {analysis ? t("Back") : t("Cancel")}
          </GenericButton>
          {analysis ? (
            <GenericButton disabled={!ready} onClick={() => void runImport()}>
              {importing ? t("Importing…") : t("Import")}
            </GenericButton>
          ) : (
            <GenericButton
              disabled={!files.length || Boolean(busy)}
              onClick={() => void readFiles()}
            >
              {busy === "reading" ? t("Reading files…") : t("Continue")}
            </GenericButton>
          )}
        </ResponsiveActionBar>
      }
    >
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-ui-md bg-ui-danger-subtle px-3 py-2 text-sm text-ui-danger"
        >
          {error}
        </p>
      )}

      {!analysis ? (
        <div className="space-y-4">
          <button
            type="button"
            disabled={Boolean(busy)}
            className={cn(
              "ui-focus-ring flex w-full flex-col items-center gap-2 rounded-ui-lg border border-dashed px-6 py-8 text-center",
              isDragging
                ? "border-ui-primary bg-ui-active-subtle"
                : "border-ui-border-hover bg-ui-page hover:border-ui-border-strong",
            )}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              addFiles(event.dataTransfer.files);
            }}
          >
            <FiUpload aria-hidden="true" size={24} className="text-ui-muted" />
            <span className="text-sm font-medium text-ui-foreground">
              {t("Drop your Excel files here or click to browse")}
            </span>
            <span className="text-xs text-ui-muted">
              {t("Each file becomes one collection, using its first sheet (.xlsx)")}
            </span>
          </button>
          <Input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            multiple
            aria-label={t("Excel files")}
            className="hidden"
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          {files.length > 0 && (
            <ul className="divide-y divide-ui-border">
              {files.map((file) => (
                <li
                  key={file.name}
                  className="flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <span className="min-w-0 truncate text-ui-foreground">
                    {file.name}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={t("Remove {{name}}", { name: file.name })}
                    disabled={Boolean(busy)}
                    onClick={() =>
                      setFiles((current) =>
                        current.filter((item) => item !== file),
                      )
                    }
                  >
                    {t("Remove")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-7">
          <section aria-labelledby="excel-import-collections">
            <h3
              id="excel-import-collections"
              className="mb-3 text-sm font-semibold text-ui-foreground"
            >
              {t("New collections")}
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {analysis.tables.map((table) => (
                <Field
                  key={table.key}
                  label={table.fileName}
                  description={t("{{rows}} rows, {{columns}} columns", {
                    rows: table.rowCount,
                    columns: table.columns.length,
                  })}
                  error={nameError(table.key)}
                >
                  {({ controlId, describedBy, invalid }) => (
                    <Input
                      id={controlId}
                      aria-describedby={describedBy}
                      aria-invalid={invalid || undefined}
                      value={names[table.key] ?? ""}
                      disabled={importing}
                      onChange={(event) =>
                        setNames((current) => ({
                          ...current,
                          [table.key]: event.target.value,
                        }))
                      }
                    />
                  )}
                </Field>
              ))}
            </div>
          </section>

          <section aria-labelledby="excel-import-links">
            <h3
              id="excel-import-links"
              className="text-sm font-semibold text-ui-foreground"
            >
              {t("Links")}
            </h3>
            <p className="mb-3 mt-1 text-sm leading-6 text-ui-muted">
              {links.length
                ? t(
                    "Match by finds the right record using the text in your file. Show as is what people see afterwards.",
                  )
                : t("No links were found. Add one if these files are related.")}
            </p>
            <ExcelLinkDiagram
              tables={analysis.tables}
              existing={analysis.existing}
              links={links.map((item) => item.link)}
            />
            <ul className="space-y-3">
              {links.map((item) => (
                <ExcelLinkCard
                  key={item.id}
                  link={item.link}
                  report={item.report}
                  tables={analysis.tables}
                  existing={analysis.existing}
                  usedColumns={links
                    .filter((other) => other.link.source === item.link.source)
                    .map((other) => other.link.column)}
                  checking={busy === "checking" && isLinkComplete(item.link)}
                  disabled={importing}
                  onChange={(link, needsCheck) =>
                    updateLinks(
                      links.map((other) =>
                        other.id === item.id ? { ...other, link } : other,
                      ),
                      needsCheck,
                    )
                  }
                  onRemove={() =>
                    updateLinks(
                      links.filter((other) => other.id !== item.id),
                      true,
                    )
                  }
                />
              ))}
            </ul>
            <div className="mt-3 max-w-xs">
              {analysis.tables.length === 1 ? (
                <GenericButton
                  size="sm"
                  variant="outline"
                  disabled={importing}
                  iconLeft={<FiPlus size={14} />}
                  onClick={() => addLink(analysis.tables[0].key)}
                >
                  {t("Add link")}
                </GenericButton>
              ) : (
                <Select
                  aria-label={t("Add a link from")}
                  value={null}
                  placeholder={t("Add a link from…")}
                  disabled={importing}
                  options={analysis.tables.map((table) => ({
                    value: table.key,
                    label: table.displayName,
                  }))}
                  onChange={(next) => {
                    if (next && "value" in next) addLink(String(next.value));
                  }}
                />
              )}
            </div>
          </section>

          {calculations.length > 0 && (
            <section aria-labelledby="excel-import-calculations">
              <h3
                id="excel-import-calculations"
                className="text-sm font-semibold text-ui-foreground"
              >
                {t("Calculations")}
              </h3>
              <p className="mb-3 mt-1 text-sm leading-6 text-ui-muted">
                {t(
                  "These columns contain Excel formulas. A calculated column updates when its record is edited; otherwise only the current values are imported.",
                )}
              </p>
              <ul className="space-y-3">
                {calculations.map((item) => (
                  <ExcelCalculationCard
                    key={`${item.suggestion.source}:${item.suggestion.column}`}
                    suggestion={item.suggestion}
                    equation={item.equation}
                    active={item.active}
                    report={item.report}
                    table={analysis.tables.find(
                      (table) => table.key === item.suggestion.source,
                    )}
                    available={calculationNames(
                      item.suggestion,
                      analysis.tables,
                      analysis.existing,
                      links.map((other) => other.link),
                    )}
                    checking={busy === "checking" && isChecked(item)}
                    disabled={importing}
                    onChange={(changes) =>
                      updateCalculation(item.suggestion, changes)
                    }
                  />
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="excel-import-pages">
            <h3
              id="excel-import-pages"
              className="text-sm font-semibold text-ui-foreground"
            >
              {t("Pages")}
            </h3>
            <p className="mb-3 mt-1 text-sm leading-6 text-ui-muted">
              {t(
                "Choose the pages to create for this data. You can edit or delete them later.",
              )}
            </p>
            <ExcelPagesEditor
              tables={analysis.tables}
              pages={pages}
              layout={editedPages ? null : layout}
              suggested={suggestedLayout}
              disabled={importing}
              onLayoutChange={(next) => {
                setChosenLayout(next);
                setEditedPages(null);
              }}
              onPagesChange={setEditedPages}
            />
          </section>
        </div>
      )}
    </WorkspaceDialog>
  );
}
