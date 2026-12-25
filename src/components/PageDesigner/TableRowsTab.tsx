import { FiTrash2 } from "react-icons/fi";
import { Input } from "../ui";
import type { RowClassConfig, TableComponentConfig } from "../../types/page";

export interface TableRowsTabProps {
  tableConfig: TableComponentConfig;
  addRowRule: () => void;
  updateRowRule: (ruleIndex: number, updates: Partial<RowClassConfig>) => void;
  removeRowRule: (ruleIndex: number) => void;
}

export function TableRowsTab({
  tableConfig,
  addRowRule,
  updateRowRule,
  removeRowRule,
}: TableRowsTabProps) {
  const rules = tableConfig.rows?.className || [];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="block text-xs font-semibold text-ui-foreground uppercase tracking-wide">
            Row Class Rules
          </span>
          <p className="mt-1 text-xs text-ui-muted">
            Highlight rows dynamically based on a row condition.
          </p>
        </div>
        <button
          type="button"
          onClick={addRowRule}
          className="shrink-0 rounded-ui-md border border-ui-border bg-ui-surface px-3 py-1.5 text-xs font-medium text-ui-foreground transition-colors hover:bg-ui-surface-subtle"
        >
          + Add rule
        </button>
      </div>

      {rules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ui-border bg-ui-surface-subtle/40 px-5 py-8 text-center">
          <p className="text-sm font-medium text-ui-foreground">No row rules yet</p>
          <p className="mt-1 text-xs text-ui-muted">
            Add a condition like <code className="rounded bg-ui-surface px-1.5 py-0.5 font-mono text-[11px]">status = &apos;active&apos;</code> and a utility class such as <code className="rounded bg-ui-surface px-1.5 py-0.5 font-mono text-[11px]">bg-ui-success-subtle</code>.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 px-0.5 text-[11px] font-medium text-ui-muted">
            <span>Condition</span>
            <span>CSS Class</span>
            <span className="w-8" />
          </div>
          {rules.map((rule, ruleIndex) => (
            <div
              key={ruleIndex}
              className="grid grid-cols-[1fr_1fr_auto] gap-2"
            >
              <Input
                type="text"
                aria-label={`Row rule ${ruleIndex + 1} condition`}
                value={rule.condition}
                onChange={(e) =>
                  updateRowRule(ruleIndex, {
                    condition: e.target.value,
                  })
                }
                className="px-3 py-2 text-sm border border-ui-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ui-focus"
                placeholder="status = 'active'"
              />
              <Input
                type="text"
                aria-label={`Row rule ${ruleIndex + 1} class`}
                value={rule.className}
                onChange={(e) =>
                  updateRowRule(ruleIndex, {
                    className: e.target.value,
                  })
                }
                className="px-3 py-2 text-sm border border-ui-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ui-focus"
                placeholder="bg-ui-success-subtle"
              />
              <button
                type="button"
                aria-label={`Remove row rule ${ruleIndex + 1}`}
                onClick={() => removeRowRule(ruleIndex)}
                className="flex w-8 items-center justify-center rounded-lg bg-ui-danger-subtle text-ui-danger transition-opacity hover:opacity-80"
              >
                <FiTrash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
