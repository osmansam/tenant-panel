// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import * as api from "../utils/api/planUsage";
import PlanUsagePage from "./PlanUsagePage";

const state = vi.hoisted(() => ({ scope: "tenant", roles: ["tenant_owner"] }));
vi.mock("../context/User.context", () => ({ useUserContext: () => ({ user: { id: "owner", tenantId: "tenant", roleScope: state.scope, roles: state.roles } }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (text: string) => text, i18n: { language: "en-US" } }) }));
vi.mock("../utils/api/planUsage", async original => ({ ...await original<typeof import("../utils/api/planUsage")>(), fetchPlanUsage: vi.fn() }));

const plan = { key: "starter", name: "Starter", mfa: false, historyDays: 0 };
const result = (usage: api.UsageItem[]): api.PlanUsage => ({ plan, usage, monthlyResetAt: "2027-02-01T00:00:00Z" });
beforeEach(() => { vi.clearAllMocks(); state.scope = "tenant"; state.roles = ["tenant_owner"]; });
function mount() {
  render(<QueryClientProvider client={new QueryClient()}><PlanUsagePage /></QueryClientProvider>);
}

it("shows each limit and how close the workspace is", async () => {
  vi.mocked(api.fetchPlanUsage).mockResolvedValue(result([
    { key: "projects", used: 4, limit: 3 }, { key: "builders", used: 1, limit: 1 },
    { key: "records", used: 16000, limit: 20000 }, { key: "websiteAi", used: 2, limit: api.UNLIMITED }, { key: "future", used: 1, limit: 1 },
  ]));
  mount();
  const [projects, builders, records, ai, ...extra] = await screen.findAllByRole("listitem");
  expect(extra).toHaveLength(0);
  expect(projects).toHaveTextContent("Over limit4 / 3");
  expect(within(projects).getByRole("progressbar", { name: "Projects" })).toHaveAttribute("aria-valuenow", "3");
  expect(builders).toHaveTextContent("Limit reached1 / 1");
  expect(records).toHaveTextContent("Almost full16,000 / 20,000");
  expect(ai).toHaveTextContent("2 / Unlimited");
  expect(within(ai).queryByRole("progressbar")).toBeNull();
  expect(screen.getByText("Starter")).toBeInTheDocument();
  expect(screen.getByText(/February 1/)).toBeInTheDocument();
});

it.each([["tenant", "tenant_member"], ["project", "tenant_owner"]])("does not load usage for a %s session with %s", (scope, role) => {
  state.scope = scope; state.roles = [role];
  mount();
  expect(screen.getByRole("alert")).toHaveTextContent("Open your tenant workspace");
  expect(api.fetchPlanUsage).not.toHaveBeenCalled();
});

it("recovers after a failed load", async () => {
  vi.mocked(api.fetchPlanUsage).mockRejectedValueOnce(new Error("down")).mockResolvedValue(result([{ key: "projects", used: 1, limit: 3 }]));
  mount();
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText("1 / 3")).toBeInTheDocument();
});
