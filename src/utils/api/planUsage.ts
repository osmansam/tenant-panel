import { axiosClient } from "./axiosClient";
import type { WorkspacePlan } from "./tenantSecurity";

/** The server sends -1 when a plan has no limit. */
export const UNLIMITED = -1;
export interface UsageItem { key: string; used: number; limit: number }
export interface PlanUsage { plan: WorkspacePlan; usage: UsageItem[]; monthlyResetAt: string }

export async function fetchPlanUsage(signal?: AbortSignal): Promise<PlanUsage> {
  return (await axiosClient.get("/tenant/plan-usage", { signal })).data.data;
}
