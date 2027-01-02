import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge, Button, PageHeader, PageShell, Section } from "../components/ui";
import { useUserContext } from "../context/User.context";
import { fetchPlanUsage, UNLIMITED, type UsageItem } from "../utils/api/planUsage";
import { hasManagementPermission } from "../utils/managementPermissions";

const labels: Record<string, { name: string; help: string }> = {
  projects: { name: "Projects", help: "Includes deactivated projects." },
  builders: { name: "Builders", help: "People who can change a project. Viewers and app users are free." },
  records: { name: "Records", help: "Rows in all your collections. App users are not counted." },
  websiteAi: { name: "Website AI requests this month", help: "Each time AI writes or changes website content." },
};

export default function PlanUsagePage() {
  const { user } = useUserContext();
  const { t } = useTranslation();
  const permitted = user?.roleScope === "tenant" && hasManagementPermission(user.roles, "tenant.projects.read");
  return <PageShell width="content">
    <PageHeader title={t("Plan & usage")} description={t("See your workspace plan and how much of it you use.")} />
    {permitted
      ? <Usage key={`${user.id}/${user.tenantId}`} tenantID={user.tenantId || ""} />
      : <p role="alert">{t("Open your tenant workspace as an owner, administrator, billing manager or auditor to see its plan.")}</p>}
  </PageShell>;
}

function Usage({ tenantID }: { tenantID: string }) {
  const { t, i18n } = useTranslation();
  const query = useQuery({ queryKey: ["plan-usage", tenantID], queryFn: ({ signal }) => fetchPlanUsage(signal), retry: false, refetchOnWindowFocus: false });
  if (query.isPending) return <p role="status">{t("Loading plan usage")}</p>;
  if (query.error || !query.data) return <div className="space-y-3">
    <p role="alert">{t("Plan usage could not be loaded. Try again later.")}</p>
    <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("Try again")}</Button>
  </div>;
  const { plan, usage, monthlyResetAt } = query.data;
  const reset = new Date(monthlyResetAt).toLocaleDateString(i18n?.language, { day: "numeric", month: "long", timeZone: "UTC" });
  return <Section className="max-w-3xl space-y-5 p-5 sm:p-6">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold">{t("Current plan")}</h2><Badge size="md">{plan.name}</Badge>
    </div>
    <p className="text-sm text-ui-muted">{t("Going over a limit does not block anything right now, and your data is never removed.")}</p>
    <ul className="space-y-5">{usage.filter(item => labels[item.key]).map(item => <UsageRow key={item.key} item={item} />)}</ul>
    <p className="text-xs text-ui-muted">{t("Monthly counts start again on")} {reset} (UTC).</p>
  </Section>;
}

function UsageRow({ item }: { item: UsageItem }) {
  const { t, i18n } = useTranslation();
  const { name, help } = labels[item.key];
  const format = (value: number) => value.toLocaleString(i18n?.language);
  const unlimited = item.limit === UNLIMITED;
  const over = !unlimited && item.used > item.limit;
  const full = !unlimited && item.used === item.limit;
  const near = !unlimited && !over && !full && item.used >= item.limit * 0.8;
  const color = over ? "bg-ui-danger" : full || near ? "bg-[hsl(var(--ui-warning))]" : "bg-ui-primary";
  return <li className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="font-medium">{t(name)}</span>
      <span className="flex items-center gap-2">
        {over && <Badge variant="danger">{t("Over limit")}</Badge>}
        {full && <Badge variant="warning">{t("Limit reached")}</Badge>}
        {near && <Badge variant="warning">{t("Almost full")}</Badge>}
        <span className="tabular-nums">{format(item.used)} / {unlimited ? t("Unlimited") : format(item.limit)}</span>
      </span>
    </div>
    {!unlimited && <div role="progressbar" aria-label={t(name)} aria-valuemin={0} aria-valuemax={item.limit} aria-valuenow={Math.min(item.used, item.limit)}
      aria-valuetext={`${format(item.used)} / ${format(item.limit)}`} className="h-2 overflow-hidden rounded-full bg-ui-border">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, item.limit > 0 ? (item.used / item.limit) * 100 : 100)}%` }} />
    </div>}
    <p className="text-xs text-ui-muted">{t(help)}</p>
  </li>;
}
