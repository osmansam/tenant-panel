import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useCurrentProject } from "../../hooks/useCurrentProject";
import { useTenant } from "../../hooks/useTenant";
import { axiosClient } from "./axiosClient";

export interface ImportColumn {
  name: string;
  label: string;
  type: string;
}

export interface ImportTable {
  key: string;
  fileName: string;
  schemaName: string;
  displayName: string;
  rowCount: number;
  nameTaken: boolean;
  columns: ImportColumn[];
}

export interface ImportCollection {
  schemaName: string;
  columns: ImportColumn[];
}

export interface ImportLink {
  source: string;
  column: string;
  target: { kind: "file" | "existing" | ""; key: string };
  matchBy: string;
  showAs: string;
  multiple: boolean;
  tieBreaker?: { column: string; matchBy: string };
  onMissing: "" | "empty" | "create";
  onAmbiguous: "" | "empty";
  valueChoices?: Record<string, string>;
  rowChoices?: Record<string, string>;
}

export interface LinkProblem {
  key: string;
  value: string;
  row?: number;
  context?: string;
  count: number;
  candidates: { ref: string; label: string }[] | null;
}

export interface LinkReport {
  total: number;
  matched: number;
  missingCount: number;
  missingValues: number;
  ambiguousCount: number;
  unresolved: number;
  missing: LinkProblem[];
  ambiguous: LinkProblem[];
}

export interface ImportCalculation {
  source: string;
  column: string;
  equation: string;
}

export interface CalculationNote {
  code: string;
  detail?: string;
}

/** A column that contains formulas; equation is empty if none could be used. */
export interface SuggestedCalculation extends ImportCalculation {
  formula: string;
  textResult: boolean;
  note?: CalculationNote;
}

export interface CalculationReport {
  total: number;
  calculated: number;
  differenceCount: number;
  blockedCount: number;
  /** Calculated rows for which the file holds no result to compare with. */
  uncomparedCount: number;
  differences: { row: number; excel: string; calculated: number }[];
  blocked: {
    row: number;
    reason: "empty" | "text" | "unlinked" | "zero";
    column?: string;
  }[];
  error?: string;
}

export interface ExcelAnalysis {
  tables: ImportTable[];
  existing: ImportCollection[];
  links: ImportLink[];
  reports: LinkReport[];
  suggestedCalculations: SuggestedCalculation[];
  /** The calculations that were checked, in the same order as their reports. */
  calculations: ImportCalculation[];
  calculationReports: CalculationReport[];
}

export interface ImportPlan {
  tables: { key: string; schemaName: string }[];
  links: ImportLink[];
  calculations: ImportCalculation[];
  pages: ImportPage[];
}

/** One table fills the page; several become its tabs. */
export interface ImportPage {
  name: string;
  tables: { key: string; title: string }[];
}

export interface ImportedCollection {
  containerId: string;
  schemaName: string;
  rowsInserted: number;
  recordsAdded: number;
  leftEmpty: number;
}

/** A link can only be checked once every part of it has been chosen. */
export const isLinkComplete = (link: ImportLink) =>
  Boolean(
    link.column &&
      link.target.key &&
      link.matchBy &&
      link.showAs &&
      (!link.tieBreaker || (link.tieBreaker.column && link.tieBreaker.matchBy)),
  );

const NUMBER_TYPES = ["int", "float", "string", "decimal", "autoIncrementId"];

/** Column names a calculation in this file can use, linked ones included. */
export const calculationNames = (
  { source, column }: ImportCalculation,
  tables: ImportTable[],
  existing: ImportCollection[],
  links: ImportLink[],
) => {
  const own = links.filter((link) => link.source === source);
  const numbers = (columns: ImportColumn[] = []) =>
    columns.filter((item) => NUMBER_TYPES.includes(item.type));
  const local = numbers(
    tables.find((table) => table.key === source)?.columns,
  ).filter(
    (item) =>
      item.name !== column && !own.some((link) => link.column === item.name),
  );
  const linked = own
    .filter((link) => isLinkComplete(link) && !link.multiple)
    .flatMap((link) =>
      numbers(
        link.target.kind === "existing"
          ? existing.find((item) => item.schemaName === link.target.key)
              ?.columns
          : tables.find((table) => table.key === link.target.key)?.columns,
      ).map((item) => `${link.column}.${item.name}`),
    );
  return [...local.map((item) => item.name), ...linked];
};

/** Values still waiting for a decision, given the choices made on screen. */
export const countUndecided = (link: ImportLink, report: LinkReport) => {
  const decided = (problems: LinkProblem[], choices?: Record<string, string>) =>
    problems.reduce(
      (sum, problem) => sum + (choices?.[problem.key] ? problem.count : 0),
      0,
    );
  const missing = link.onMissing
    ? 0
    : report.missingCount - decided(report.missing, link.valueChoices);
  const ambiguous = link.onAmbiguous
    ? 0
    : report.ambiguousCount - decided(report.ambiguous, link.rowChoices);
  return missing + ambiguous;
};

export function useExcelImport() {
  const queryClient = useQueryClient();
  const { currentTenant } = useTenant();
  const { currentProject } = useCurrentProject();
  const tenantSlug = currentTenant?.slug;
  const projectSlug = currentProject?.slug;

  const post = useCallback(
    async <T,>(action: string, files: File[], plan?: ImportPlan) => {
      if (!tenantSlug || !projectSlug) {
        throw new Error("Tenant and project context required");
      }
      const form = new FormData();
      files.forEach((file) => form.append("files", file));
      if (plan) form.append("plan", JSON.stringify(plan));
      const response = await axiosClient.post<{ data: T }>(
        `/${tenantSlug}/${projectSlug}/excel/${action}`,
        form,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      return response.data.data;
    },
    [tenantSlug, projectSlug],
  );

  const analyze = useCallback(
    (files: File[], plan?: ImportPlan) =>
      post<ExcelAnalysis>("analyze", files, plan),
    [post],
  );

  const importFiles = useCallback(
    async (files: File[], plan: ImportPlan) => {
      const result = await post<{
        collections: ImportedCollection[];
        pages?: { id: string; name: string; slug: string }[];
      }>(
        "upload-multiple",
        files,
        plan,
      );
      void queryClient.invalidateQueries({
        queryKey: ["containers", tenantSlug, projectSlug],
      });
      for (const key of ["pages", "tenantPages"]) {
        void queryClient.invalidateQueries({
          queryKey: [key, tenantSlug, projectSlug],
        });
      }
      return { collections: result.collections, pages: result.pages ?? [] };
    },
    [post, queryClient, tenantSlug, projectSlug],
  );

  return { analyze, importFiles };
}
