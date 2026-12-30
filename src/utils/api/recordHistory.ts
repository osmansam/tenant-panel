import { axiosClient } from "./axiosClient";

export interface RecordChange { field: string; before: unknown; after: unknown; added?: boolean; removed?: boolean }
export interface RecordHistoryEntry { id: string; timestamp: string; action: string; userId?: string; userDisplayName?: string; changes: RecordChange[]; detailsAvailable: boolean }
export interface RecordHistoryPage { items: RecordHistoryEntry[]; totalItems: number; totalPages: number; page: number; limit: number; historyDays?: number }
export interface RecordHistoryRequest { tenantSlug: string; projectSlug: string; schema: string; recordID: string; page: number; limit: number }

export async function fetchRecordHistory(request: RecordHistoryRequest, signal?: AbortSignal): Promise<RecordHistoryPage> {
  const { tenantSlug, projectSlug, schema, recordID, page, limit } = request;
  const path = `/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(projectSlug)}/admin/audit-logs/records/${encodeURIComponent(schema)}/${encodeURIComponent(recordID)}`;
  return (await axiosClient.get<RecordHistoryPage>(path, { params: { page, limit }, signal })).data;
}
