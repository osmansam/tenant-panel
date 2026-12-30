// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import RecordHistoryPage from "./RecordHistoryPage";
import { fetchRecordHistory } from "../utils/api/recordHistory";

const state = vi.hoisted(() => ({ roles: ["project_developer"] }));
vi.mock("../context/User.context", () => ({ useUserContext: () => ({ user: { id: "user", tenantId: "tenant-id", tenantSlug: "tenant", projectId: "project-id", roleScope: "project", roles: state.roles } }) }));
vi.mock("../hooks/useCurrentProject", () => ({ useCurrentProject: () => ({ isInProject: true, currentProject: { id: "project-id", slug: "project" } }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string) => s }) }));
vi.mock("../utils/api/recordHistory", () => ({ fetchRecordHistory: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); state.roles = ["project_developer"]; });
function mount() { render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RecordHistoryPage /></QueryClientProvider></MemoryRouter>); }

it("requires project audit permission before retrieving any history", () => {
  state.roles = ["project_viewer"]; mount();
  expect(screen.getByRole("alert")).toHaveTextContent("Audit access required");
  expect(fetchRecordHistory).not.toHaveBeenCalled();
});

it("looks up a record, renders field changes, and requests bounded pages", async () => {
  vi.mocked(fetchRecordHistory).mockResolvedValue({ items: [{ id: "event-1", action: "update", timestamp: "2026-12-01T12:00:00Z", userDisplayName: "Owner", detailsAvailable: true, changes: [{ field: "name", before: "Ada", after: "Ada Lovelace" }] }], totalItems: 21, totalPages: 2, page: 1, limit: 20 });
  const user = userEvent.setup(); mount();
  expect(fetchRecordHistory).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Schema name"), "customers");
  await user.type(screen.getByLabelText("Record ID"), "aaaaaaaaaaaaaaaaaaaaaaaa");
  await user.click(screen.getByRole("button", { name: "View history" }));
  expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument();
  expect(fetchRecordHistory).toHaveBeenCalledWith(expect.objectContaining({ tenantSlug: "tenant", projectSlug: "project", schema: "customers", recordID: "aaaaaaaaaaaaaaaaaaaaaaaa", page: 1, limit: 20 }), expect.any(AbortSignal));
  await user.click(screen.getByRole("button", { name: "Next page" }));
  await waitFor(() => expect(fetchRecordHistory).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, limit: 20 }), expect.any(AbortSignal)));
});

it("distinguishes retained events without snapshots from an empty history", async () => {
  vi.mocked(fetchRecordHistory).mockResolvedValue({ items: [{ id: "event-1", action: "bulk_update", timestamp: "2026-12-01T12:00:00Z", detailsAvailable: false, changes: [] }], totalItems: 1, totalPages: 1, page: 1, limit: 20 });
  const user = userEvent.setup(); mount();
  await user.type(screen.getByLabelText("Schema name"), "customers");
  await user.type(screen.getByLabelText("Record ID"), "aaaaaaaaaaaaaaaaaaaaaaaa");
  await user.click(screen.getByRole("button", { name: "View history" }));
  expect(await screen.findByText("Historical values were not captured for this event.")).toBeInTheDocument();
  expect(screen.queryByText("No retained changes found")).not.toBeInTheDocument();
});

it("explains when the plan does not include record history", async () => {
  vi.mocked(fetchRecordHistory).mockRejectedValue({ response: { status: 403, data: { data: { code: "plan_upgrade_required" } } } });
  const user = userEvent.setup(); mount();
  await user.type(screen.getByLabelText("Schema name"), "customers");
  await user.type(screen.getByLabelText("Record ID"), "aaaaaaaaaaaaaaaaaaaaaaaa");
  await user.click(screen.getByRole("button", { name: "View history" }));
  expect(await screen.findByText("Record history is not included in your plan")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
});
