// @vitest-environment jsdom
import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "react-toastify";
import { axiosClient } from "./axiosClient";
import {
  getProjectId, getProjectStatusDisplay, useCreateProject, useCreateProjectFactory,
  useDeleteProject, useProject, useProjects, useProjectTemplates,
  useUpdateProject, useUpdateProjectTemplate, type Project,
} from "./project";

vi.mock("./axiosClient", () => ({ axiosClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../logger", () => ({ logger: { error: vi.fn() } }));

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

describe("project API workflows", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    localStorage.setItem("user", JSON.stringify({ email: "owner@example.test", tenantId: "tenant-a" }));
  });

  it.each([
    [{ id: "project-a", _id: "legacy" }, "project-a"],
    [{ _id: "legacy" }, "legacy"],
    [{ id: { hex: "hex-id" } }, "hex-id"],
    [{ id: { $oid: "mongo-id" } }, "mongo-id"],
    [{ id: 42 }, "42"],
    [{}, ""],
  ])("normalizes backend project identity %j", (record, id) => {
    expect(getProjectId(record as unknown as Partial<Project>)).toBe(id);
  });

  it("isolates project lists when the management tenant changes", async () => {
    const { client, wrapper } = setup();
    vi.mocked(axiosClient.get)
      .mockResolvedValueOnce({ data: { data: { projects: [{ id: "a", name: "Tenant A" }] } } })
      .mockResolvedValueOnce({ data: { data: { projects: [{ _id: "b", name: "Tenant B" }] } } });
    const { result, rerender } = renderHook(() => useProjects(), { wrapper });
    expect(result.current).toEqual([]);
    await waitFor(() => expect(result.current).toEqual([{ id: "a", _id: "a", name: "Tenant A" }]));
    localStorage.setItem("user", JSON.stringify({ email: "owner@example.test", tenantId: "tenant-b" }));
    rerender();
    expect(result.current).toEqual([]);
    await waitFor(() => expect(result.current).toEqual([{ id: "b", _id: "b", name: "Tenant B" }]));
    expect(client.getQueryData(["projects", "tenant-a"])).toMatchObject({ data: { projects: [{ id: "a" }] } });
    expect(axiosClient.get).toHaveBeenCalledTimes(2);
    expect(axiosClient.get).toHaveBeenCalledWith("/tenant/projects", expect.objectContaining({ headers: { "Content-Type": "application/json" } }));
  });

  it("does not request disabled lists or an absent project id", () => {
    const { wrapper } = setup();
    localStorage.clear();
    const { result } = renderHook(() => ({ projects: useProjects(false), project: useProject(""), templates: useProjectTemplates(false) }), { wrapper });
    expect(result.current).toEqual({ projects: [], project: undefined, templates: [] });
    expect(axiosClient.get).not.toHaveBeenCalled();
  });

  it("loads project details and normalizes template identities", async () => {
    const { wrapper } = setup();
    vi.mocked(axiosClient.get).mockImplementation(async path => ({ data: String(path).endsWith("/templates")
      ? { data: { templates: [{ _id: "template-a", name: "Starter" }] } }
      : { id: "project-a", name: "Orders" } }));
    const { result } = renderHook(() => ({ project: useProject("project-a"), templates: useProjectTemplates() }), { wrapper });
    await waitFor(() => expect(result.current.project).toEqual({ id: "project-a", name: "Orders" }));
    await waitFor(() => expect(result.current.templates).toEqual([{ id: "template-a", _id: "template-a", name: "Starter" }]));
  });

  it("creates projects, returns their response and invalidates cached lists", async () => {
    const { client, wrapper } = setup();
    client.setQueryData(["projects", "tenant-a"], { data: { projects: [] } });
    vi.mocked(axiosClient.post).mockResolvedValue({ data: { id: "created" } });
    const { result } = renderHook(() => useCreateProject(), { wrapper });
    await act(async () => {
      await expect(result.current.createProject({ name: "Orders", slug: "orders" })).resolves.toEqual({ id: "created" });
    });
    expect(axiosClient.post).toHaveBeenCalledWith("/tenant/projects", { name: "Orders", slug: "orders" });
    expect(client.getQueryState(["projects", "tenant-a"])?.isInvalidated).toBe(true);
    expect(toast.success).toHaveBeenCalledWith("Project created successfully");
    expect(result.current.isCreating).toBe(false);
  });

  it("returns creation failures and displays the backend message", async () => {
    const { wrapper } = setup();
    const error = { response: { data: { message: "Slug already exists" } } };
    vi.mocked(axiosClient.post).mockRejectedValue(error);
    const { result } = renderHook(() => useCreateProject(), { wrapper });
    await act(async () => { await expect(result.current.createProject({ name: "Orders", slug: "orders" })).rejects.toBe(error); });
    expect(toast.error).toHaveBeenCalledWith("Slug already exists");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("rejects invalid template ids, then updates the template and invalidates both lists", async () => {
    const { client, wrapper } = setup();
    for (const key of [["projects", "tenant-a"], ["projects", "tenant-a", "templates"]]) client.setQueryData(key, []);
    vi.mocked(axiosClient.patch).mockResolvedValue({ data: { message: "Template saved" } });
    const { result } = renderHook(() => useUpdateProjectTemplate(), { wrapper });
    for (const id of ["", "undefined", "[object Object]"]) act(() => result.current.updateProjectTemplate(id, { isTemplate: true }));
    expect(axiosClient.patch).not.toHaveBeenCalled();
    act(() => result.current.updateProjectTemplate("project-a", { isTemplate: true }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Template saved"));
    expect(axiosClient.patch).toHaveBeenCalledWith("/tenant/projects/project-a/template", { isTemplate: true });
    expect(client.getQueryState(["projects", "tenant-a", "templates"])?.isInvalidated).toBe(true);
    expect(client.getQueryState(["projects", "tenant-a"])?.isInvalidated).toBe(true);
  });

  it("reports template update errors without a success notification", async () => {
    const { wrapper } = setup();
    vi.mocked(axiosClient.patch).mockRejectedValue({ response: { data: { message: "Template is locked" } } });
    const { result } = renderHook(() => useUpdateProjectTemplate(), { wrapper });
    act(() => result.current.updateProjectTemplate("project-a", { isTemplate: false }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Template is locked"));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("deletes a valid project and rejects invalid ids without sending a request", async () => {
    const { client, wrapper } = setup();
    client.setQueryData(["projects", "tenant-a"], []);
    vi.mocked(axiosClient.delete).mockResolvedValue({ data: { removed: true } });
    const { result } = renderHook(() => useDeleteProject(), { wrapper });
    for (const id of ["", "undefined", "[object Object]"]) await expect(result.current.deleteProject(id)).rejects.toThrow("Invalid project ID");
    expect(axiosClient.delete).not.toHaveBeenCalled();
    await act(async () => { await expect(result.current.deleteProject("project-a")).resolves.toEqual({ removed: true }); });
    expect(axiosClient.delete).toHaveBeenCalledWith("/tenant/projects/project-a");
    expect(toast.success).toHaveBeenCalledWith("Project deleted successfully");
    expect(client.getQueryState(["projects", "tenant-a"])?.isInvalidated).toBe(true);
  });

  it("propagates deletion failures and displays a safe fallback message", async () => {
    const { wrapper } = setup();
    vi.mocked(axiosClient.delete).mockRejectedValue({});
    const { result } = renderHook(() => useDeleteProject(), { wrapper });
    await act(async () => { await expect(result.current.deleteProject("project-a")).rejects.toEqual({}); });
    expect(toast.error).toHaveBeenCalledWith("Failed to delete project");
  });

  it("keeps factory updates sorted newest first and exposes the create adapter", async () => {
    const { client, wrapper } = setup();
    client.setQueryData(["projects"], [{ _id: "old", createdAt: "2025-01-01" }, { _id: "new", createdAt: "2026-01-01" }]);
    vi.mocked(axiosClient.patch).mockResolvedValue({ data: {} });
    vi.mocked(axiosClient.post).mockResolvedValue({ data: {} });
    const { result } = renderHook(() => ({ update: useUpdateProject(), create: useCreateProjectFactory() }), { wrapper });
    act(() => result.current.update.updateProject({ id: "old", payload: { name: "Renamed" } }));
    await waitFor(() => expect(axiosClient.patch).toHaveBeenCalledWith("/tenant/projects/old", { name: "Renamed" }));
    expect(client.getQueryData(["projects"])).toEqual([{ _id: "new", createdAt: "2026-01-01" }, { _id: "old", createdAt: "2025-01-01", name: "Renamed" }]);
    act(() => result.current.create.createProject({ name: "Another", slug: "another" }));
    await waitFor(() => expect(axiosClient.post).toHaveBeenCalledWith("/tenant/projects", { name: "Another", slug: "another" }));
  });

  it("translates all project statuses and defaults unknown statuses to active", () => {
    const t = (key: string) => `translated:${key}`;
    expect(getProjectStatusDisplay("inactive", t)).toEqual({ label: "translated:Inactive", color: "gray" });
    expect(getProjectStatusDisplay("archived", t)).toEqual({ label: "translated:Archived", color: "red" });
    expect(getProjectStatusDisplay("unknown", t)).toEqual({ label: "translated:Active", color: "green" });
    expect(getProjectStatusDisplay(undefined, t)).toEqual({ label: "translated:Active", color: "green" });
  });
});
