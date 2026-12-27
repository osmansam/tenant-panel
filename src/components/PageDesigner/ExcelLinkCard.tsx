import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FiTrash2 } from "react-icons/fi";
import {
  countUndecided,
  type ImportCollection,
  type ImportColumn,
  type ImportLink,
  type ImportTable,
  type LinkProblem,
  type LinkReport,
} from "../../utils/api/excelImport";
import { Badge, Button, Checkbox, Field, Select } from "../ui";

const VISIBLE_PROBLEMS = 8;

interface ExcelLinkCardProps {
  link: ImportLink;
  report?: LinkReport;
  tables: ImportTable[];
  existing: ImportCollection[];
  usedColumns: string[];
  checking: boolean;
  disabled: boolean;
  onChange: (link: ImportLink, needsCheck: boolean) => void;
  onRemove: () => void;
}

const NAME_COLUMN = /^(full|company|product)?_?(name|title|ad|adi|isim|unvan)$/i;

const PickList = ({
  label,
  value,
  options,
  placeholder,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) => (
  <Field label={label}>
    {({ controlId }) => (
      <Select
        id={controlId}
        value={options.find((option) => option.value === value) || null}
        options={options}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(next) => {
          if (next && "value" in next) onChange(String(next.value));
        }}
      />
    )}
  </Field>
);

const columnOptions = (columns: ImportColumn[]) =>
  columns.map((column) => ({ value: column.name, label: column.label }));

export function ExcelLinkCard({
  link,
  report,
  tables,
  existing,
  usedColumns,
  checking,
  disabled,
  onChange,
  onRemove,
}: ExcelLinkCardProps) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);

  const source = tables.find((table) => table.key === link.source);
  const sourceColumns = source?.columns ?? [];
  const targetColumns =
    (link.target.kind === "existing"
      ? existing.find((item) => item.schemaName === link.target.key)?.columns
      : tables.find((table) => table.key === link.target.key)?.columns) ?? [];
  const canCreate = link.target.kind === "file";
  const undecided = report ? countUndecided(link, report) : 0;

  // Earlier answers belong to the old matching, so a new match starts clean.
  const rematch = (changes: Partial<ImportLink>) =>
    onChange(
      {
        ...link,
        onMissing: "",
        onAmbiguous: "",
        valueChoices: undefined,
        rowChoices: undefined,
        ...changes,
      },
      true,
    );

  const chooseTarget = (value: string) => {
    const separator = value.indexOf(":");
    const kind = value.slice(0, separator) as "file" | "existing";
    const key = value.slice(separator + 1);
    const columns =
      (kind === "existing"
        ? existing.find((item) => item.schemaName === key)?.columns
        : tables.find((table) => table.key === key)?.columns) ?? [];
    const name =
      columns.find((column) => NAME_COLUMN.test(column.name)) ??
      columns.find((column) => column.type === "string") ??
      columns[0];
    rematch({
      target: { kind, key },
      matchBy: name?.name ?? "",
      showAs: name?.name ?? "",
      tieBreaker: undefined,
    });
  };

  const status = checking ? (
    <Badge>{t("Checking…")}</Badge>
  ) : !report ? (
    <Badge>{t("Choose the columns to link")}</Badge>
  ) : undecided > 0 ? (
    <Badge variant="warning">
      {t("{{matched}} of {{total}} matched", {
        matched: report.matched,
        total: report.total,
      })}
    </Badge>
  ) : report.matched === report.total ? (
    <Badge variant="success">{t("All matched")}</Badge>
  ) : (
    <Badge variant="success">
      {t("{{matched}} matched, the rest decided", { matched: report.matched })}
    </Badge>
  );

  const problemRow = (problem: LinkProblem, kind: "missing" | "ambiguous") => {
    const missing = kind === "missing";
    const choices = missing ? link.valueChoices : link.rowChoices;
    const fallback = missing ? link.onMissing : link.onAmbiguous;
    const name = missing
      ? `“${problem.value}”`
      : `${t("Row {{row}}", { row: problem.row })}: “${problem.value}”`;
    return (
      <li
        key={problem.key}
        className="grid gap-2 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-center"
      >
        <div className="min-w-0 text-sm text-ui-foreground">
          <p className="break-words">
            {name}
            {missing && problem.count > 1 && (
              <span className="text-ui-muted">
                {" "}
                {t("in {{count}} rows", { count: problem.count })}
              </span>
            )}
          </p>
          {problem.context && (
            <p className="truncate text-xs text-ui-muted">{problem.context}</p>
          )}
        </div>
        <Select
          aria-label={t("Decision for {{value}}", { value: name })}
          controlSize="sm"
          disabled={disabled}
          value={choices?.[problem.key] || fallback || ""}
          onChange={(event) =>
            onChange(
              {
                ...link,
                [missing ? "valueChoices" : "rowChoices"]: {
                  ...choices,
                  [problem.key]: event.target.value,
                },
              },
              false,
            )
          }
        >
          <option value="">{t("Choose…")}</option>
          {(problem.candidates ?? []).map((candidate) => (
            <option key={candidate.ref} value={candidate.ref}>
              {candidate.label}
            </option>
          ))}
          {missing && canCreate && (
            <option value="create">{t("Create a new record")}</option>
          )}
          <option value="empty">{t("Leave empty")}</option>
        </Select>
      </li>
    );
  };

  const problems = report
    ? [
        ...report.ambiguous.map((item) => ({ item, kind: "ambiguous" as const })),
        ...report.missing.map((item) => ({ item, kind: "missing" as const })),
      ]
    : [];
  const visible = showAll ? problems : problems.slice(0, VISIBLE_PROBLEMS);

  const columnLabel = (columns: ImportColumn[], name: string) =>
    columns.find((column) => column.name === name)?.label;
  const targetName =
    link.target.kind === "existing"
      ? link.target.key
      : tables.find((table) => table.key === link.target.key)?.displayName;
  const summary =
    link.column && link.target.key
      ? `${source?.displayName}.${columnLabel(sourceColumns, link.column)} → ${targetName}.${columnLabel(targetColumns, link.matchBy)}`
      : source?.displayName;

  const tieColumn = link.tieBreaker?.column ?? "";
  const tieMatch = link.tieBreaker?.matchBy ?? "";

  return (
    <li
      className="rounded-ui-lg border border-ui-border p-4"
      aria-label={t("Link from {{source}}", { source: source?.displayName })}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-ui-foreground">
            {summary}
          </span>
          <span role="status">{status}</span>
        </div>
        <Button
          type="button"
          variant="icon"
          size="sm"
          aria-label={t("Remove link")}
          disabled={disabled}
          onClick={onRemove}
        >
          <FiTrash2 aria-hidden="true" size={15} />
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PickList
          label={t("Column")}
          value={link.column}
          options={columnOptions(
            sourceColumns.filter(
              (column) =>
                column.name === link.column ||
                !usedColumns.includes(column.name),
            ),
          )}
          placeholder={t("Choose…")}
          disabled={disabled}
          onChange={(column) => rematch({ column })}
        />
        <PickList
          label={t("Links to")}
          value={link.target.key ? `${link.target.kind}:${link.target.key}` : ""}
          options={[
            ...tables.map((table) => ({
              value: `file:${table.key}`,
              label: table.displayName,
            })),
            ...existing.map((item) => ({
              value: `existing:${item.schemaName}`,
              label: `${item.schemaName} (${t("existing")})`,
            })),
          ]}
          placeholder={t("Choose…")}
          disabled={disabled}
          onChange={chooseTarget}
        />
        <PickList
          label={t("Match by")}
          value={link.matchBy}
          options={columnOptions(targetColumns)}
          placeholder={t("Choose…")}
          disabled={disabled || !link.target.key}
          onChange={(matchBy) => rematch({ matchBy })}
        />
        <PickList
          label={t("Show as")}
          value={link.showAs}
          options={columnOptions(targetColumns)}
          placeholder={t("Choose…")}
          disabled={disabled || !link.target.key}
          onChange={(showAs) => onChange({ ...link, showAs }, true)}
        />
      </div>

      {problems.length > 0 && !checking && (
        <div className="mt-4 rounded-ui-md bg-ui-surface-subtle p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-ui-foreground">
              {undecided > 0
                ? t("{{count}} values need a decision", { count: undecided })
                : t("Every value has a decision")}
            </p>
            <div className="flex flex-wrap gap-2">
              {canCreate && report!.missingCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  onClick={() =>
                    onChange({ ...link, onMissing: "create" }, false)
                  }
                >
                  {t("Create all missing")}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() =>
                  onChange(
                    {
                      ...link,
                      onMissing: link.onMissing || "empty",
                      onAmbiguous: "empty",
                    },
                    false,
                  )
                }
              >
                {t("Leave the rest empty")}
              </Button>
            </div>
          </div>
          {report!.ambiguousCount > 0 && (
            <p className="mt-1 text-xs leading-5 text-ui-muted">
              {t(
                "Several records share the same value. Pick the right one for each row, or add a second matching column below.",
              )}
            </p>
          )}
          <ul className="mt-2 divide-y divide-ui-border">
            {visible.map(({ item, kind }) => problemRow(item, kind))}
          </ul>
          {problems.length > VISIBLE_PROBLEMS && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowAll((current) => !current)}
            >
              {showAll
                ? t("Show fewer")
                : t("Show all {{count}}", { count: problems.length })}
            </Button>
          )}
          {(report!.ambiguousCount > report!.ambiguous.length ||
            report!.missingValues > report!.missing.length) && (
            <p className="mt-2 text-xs text-ui-muted">
              {t(
                "There are more values than can be listed here. Use the buttons above for the rest.",
              )}
            </p>
          )}
        </div>
      )}

      <details className="mt-3" open={Boolean(link.tieBreaker) || undefined}>
        <summary className="ui-focus-ring cursor-pointer rounded-ui-sm text-xs font-medium text-ui-muted">
          {t("More options")}
        </summary>
        <div className="mt-3 space-y-3">
          <label className="flex items-center gap-2 text-sm text-ui-foreground">
            <Checkbox
              checked={link.multiple}
              disabled={disabled}
              onChange={(event) => rematch({ multiple: event.target.checked })}
            />
            {t("A cell can list several values, separated by commas")}
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <PickList
              label={t("Second column in {{name}}", {
                name: source?.displayName,
              })}
              value={tieColumn}
              options={[
                { value: "", label: t("None") },
                ...columnOptions(
                  sourceColumns.filter((column) => column.name !== link.column),
                ),
              ]}
              placeholder={t("None")}
              disabled={disabled || !link.target.key}
              onChange={(column) =>
                rematch({
                  tieBreaker: column
                    ? { column, matchBy: tieMatch }
                    : undefined,
                })
              }
            />
            {link.tieBreaker && (
              <PickList
                label={t("Must equal")}
                value={tieMatch}
                options={columnOptions(
                  targetColumns.filter(
                    (column) => column.name !== link.matchBy,
                  ),
                )}
                placeholder={t("Choose…")}
                disabled={disabled}
                onChange={(matchBy) =>
                  rematch({ tieBreaker: { column: tieColumn, matchBy } })
                }
              />
            )}
          </div>
        </div>
      </details>
    </li>
  );
}
