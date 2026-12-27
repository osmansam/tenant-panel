import { useTranslation } from "react-i18next";
import type {
  CalculationNote,
  CalculationReport,
  ImportTable,
  SuggestedCalculation,
} from "../../utils/api/excelImport";
import { Badge, Checkbox, Field, Input } from "../ui";

const VISIBLE_EXAMPLES = 5;

interface ExcelCalculationCardProps {
  suggestion: SuggestedCalculation;
  equation: string;
  active: boolean;
  report?: CalculationReport;
  table?: ImportTable;
  /** Names that can be used in the calculation, such as product.price. */
  available: string[];
  checking: boolean;
  disabled: boolean;
  onChange: (changes: { equation?: string; active?: boolean }) => void;
}

export function ExcelCalculationCard({
  suggestion,
  equation,
  active,
  report,
  table,
  available,
  checking,
  disabled,
  onChange,
}: ExcelCalculationCardProps) {
  const { t, i18n } = useTranslation();
  const label =
    table?.columns.find((column) => column.name === suggestion.column)?.label ??
    suggestion.column;
  const title = `${table?.displayName}.${label}`;
  const number = (value: number) =>
    new Intl.NumberFormat(i18n?.language, { maximumFractionDigits: 6 }).format(
      value,
    );

  const explain = ({ code, detail }: CalculationNote) => {
    switch (code) {
      case "function":
        return t("This formula uses {{name}}, which calculations do not support.", { name: detail });
      case "otherRow":
        return t("This formula uses {{name}}, a fixed cell or another row.", { name: detail });
      case "otherSheet":
        return t("This formula uses another sheet. Only the first sheet of each file is imported.");
      case "missingFile":
        return t("This formula uses {{name}}. Upload that file too to keep it calculated.", { name: detail || t("another file") });
      case "partialRange":
        return t("This formula searches only part of {{name}}, while a link uses the whole file.", { name: detail });
      case "noHeader":
        return t("This formula uses {{name}}, which has no column name.", { name: detail });
      case "lookupLink":
        return t("This formula looks up {{name}}, but the column is linked elsewhere.", { name: detail });
      case "mixed":
        return t("The rows use different formulas.");
      case "textResult":
        return t("This formula gives text, so its results are imported as they are.");
      default:
        return t("This formula cannot be used as a calculation.");
    }
  };

  const reason = (item: CalculationReport["blocked"][number]) => {
    const values = { row: item.row, column: item.column };
    switch (item.reason) {
      case "empty":
        return t("Row {{row}}: {{column}} is empty", values);
      case "text":
        return t("Row {{row}}: {{column}} is not a number", values);
      case "unlinked":
        return t("Row {{row}}: {{column}} has no linked record", values);
      default:
        return t("Row {{row}}: divides by zero", values);
    }
  };

  if (suggestion.textResult) {
    return (
      <li className="rounded-ui-lg border border-ui-border p-4">
        <p className="text-sm font-semibold text-ui-foreground">{title}</p>
        <p className="mt-1 text-sm text-ui-muted">
          {explain({ code: "textResult" })}
        </p>
      </li>
    );
  }

  const problems =
    report && !report.error ? report.differenceCount + report.blockedCount : 0;
  const status = !active ? (
    <Badge>{t("Plain values")}</Badge>
  ) : checking ? (
    <Badge>{t("Checking…")}</Badge>
  ) : !report || report.error ? (
    <Badge variant="warning">{t("Needs a calculation")}</Badge>
  ) : problems ? (
    <Badge variant="warning">
      {t("Rows to check: {{count}}", { count: problems })}
    </Badge>
  ) : report.uncomparedCount > 0 ? (
    <Badge variant="warning">
      {t("Not compared with Excel: {{count}}", { count: report.uncomparedCount })}
    </Badge>
  ) : (
    <Badge variant="success">{t("Same as Excel")}</Badge>
  );

  return (
    <li
      className="rounded-ui-lg border border-ui-border p-4"
      aria-label={t("Calculation for {{name}}", { name: title })}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-ui-foreground">{title}</span>
        <span role="status">{status}</span>
      </div>
      <p className="mt-1 break-words text-xs text-ui-muted">
        {t("In Excel")}: <code>{suggestion.formula}</code>
      </p>
      {suggestion.note && (
        <p className="mt-2 text-sm text-ui-muted">{explain(suggestion.note)}</p>
      )}

      <label className="mt-3 flex items-center gap-2 text-sm text-ui-foreground">
        <Checkbox
          checked={active}
          disabled={disabled}
          onChange={(event) => onChange({ active: event.target.checked })}
        />
        {t("Keep {{name}} calculated", { name: label })}
      </label>

      {active && (
        <div className="mt-3">
          <Field
            label={t("Calculation")}
            description={t("Use + - * / and brackets with: {{names}}", {
              names: available.join(", "),
            })}
            error={
              checking || !equation.trim() ? undefined : report?.error || undefined
            }
          >
            {({ controlId, describedBy, invalid }) => (
              <Input
                id={controlId}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                value={equation}
                disabled={disabled}
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => onChange({ equation: event.target.value })}
              />
            )}
          </Field>
        </div>
      )}

      {active && !checking && report && !report.error && report.uncomparedCount > 0 && (
        <p className="mt-3 text-sm text-ui-muted">
          {t("The file holds no saved result for these rows. Open and save it in Excel to compare them.")}
        </p>
      )}

      {problems > 0 && !checking && report && (
        <div className="mt-3 space-y-3 rounded-ui-md bg-ui-surface-subtle p-3 text-sm text-ui-foreground">
          {report.differenceCount > 0 && (
            <div>
              <p className="font-medium">
                {t("Rows that differ from Excel: {{count}}", { count: report.differenceCount })}
              </p>
              <ul className="mt-1 text-ui-muted">
                {report.differences.slice(0, VISIBLE_EXAMPLES).map((item) => (
                  <li key={item.row}>
                    {t("Row {{row}}: Excel has {{excel}}, the calculation gives {{calculated}}", {
                      row: item.row,
                      excel: Number.isFinite(Number(item.excel)) ? number(Number(item.excel)) : item.excel,
                      calculated: number(item.calculated),
                    })}
                  </li>
                ))}
              </ul>
              {active && (
                <p className="mt-1">{t("These rows will get the calculated value.")}</p>
              )}
            </div>
          )}
          {report.blockedCount > 0 && (
            <div>
              <p className="font-medium">
                {t("Rows that cannot be calculated: {{count}}", { count: report.blockedCount })}
              </p>
              <ul className="mt-1 text-ui-muted">
                {report.blocked.slice(0, VISIBLE_EXAMPLES).map((item) => (
                  <li key={item.row}>{reason(item)}</li>
                ))}
              </ul>
              {active && (
                <p className="mt-1">
                  {t("They keep the number from Excel. Before one of them can be edited in AutoTable, the missing value must be filled in.")}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
