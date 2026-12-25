import { useEffect, useRef, useState } from "react";
import { FiGlobe, FiSliders } from "react-icons/fi";
import { toast } from "react-toastify";
import type { Project } from "../../types";
import {
  useEditTranslation,
  type TranslationRow,
  useGenerateTranslations,
  useSaveLocaleSettings,
  useTranslationJob,
  useTranslations,
} from "../../utils/api/localization";
import { GenericButton } from "../panelComponents/FormElements/GenericButton";
import { Badge, EmptyState, Input, Section, Select, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "../ui";
import { validateLocaleSettings } from "./localeSettings";

const LANGUAGES = [
  ["en", "English"], ["tr", "Türkçe"], ["de", "Deutsch"], ["es", "Español"],
  ["fr", "Français"], ["ar", "العربية"], ["pt-BR", "Português (Brasil)"],
] as const;

const selectClassName = "h-9 w-full rounded-ui-md border border-ui-border bg-ui-surface px-3 text-sm text-ui-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus";

export function ProjectLocalizationSection(props: { project: Project; readOnly?: boolean }) {
  return <LocalizationWorkspace key={`${props.project.id}/${props.readOnly || false}`} {...props} />;
}
function LocalizationWorkspace({
  project,
  readOnly = false,
}: {
  project: Project;
  readOnly?: boolean;
}) {
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const [activeTab, setActiveTab] = useState("translations");
  const [sourceLocale, setSourceLocale] = useState(project.sourceLocale || "en");
  const [defaultLocale, setDefaultLocale] = useState(project.defaultLocale || "en");
  const [enabledLocales, setEnabledLocales] = useState<string[]>(project.enabledLocales || ["en"]);
  const [selectedLocale, setSelectedLocale] = useState(
    defaultLocale !== sourceLocale ? defaultLocale : (project.enabledLocales || []).find((locale) => locale !== sourceLocale) || "",
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [resourceFilter, setResourceFilter] = useState("all");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [settingsError, setSettingsError] = useState("");
  const [generationError, setGenerationError] = useState("");
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [generateWithAI, setGenerateWithAI] = useState(true);
  const [activeJobId, setActiveJobId] = useState("");
  const saveSettings = useSaveLocaleSettings(project.id);
  const translations = useTranslations(project.id, selectedLocale);
  const generateTranslations = useGenerateTranslations(project.id);
  const translationJob = useTranslationJob(project.id, activeJobId);

  useEffect(() => {
    if (translationJob.data?.status === "completed" || translationJob.data?.status === "failed") {
      void translations.refetch();
    }
  }, [translationJob.data?.status, translations.refetch]);

  useEffect(() => {
    if (!selectedLocale || selectedLocale === sourceLocale || !enabledLocales.includes(selectedLocale)) {
      setSelectedLocale(enabledLocales.find((locale) => locale !== sourceLocale) || "");
    }
  }, [enabledLocales, selectedLocale, sourceLocale]);

  const toggleLocale = (locale: string) => {
    setSettingsSaved(false);
    setEnabledLocales((current) => current.includes(locale) ? current.filter((item) => item !== locale) : [...current, locale]);
  };

  const save = async () => {
    const error = validateLocaleSettings(sourceLocale, defaultLocale, enabledLocales);
    setSettingsError(error || "");
    if (error) return;
    setSettingsSaved(false);
    try {
      const result = await saveSettings.mutateAsync({ sourceLocale, defaultLocale, enabledLocales, generateWithAI });
      if (!active.current) return;
      if (result.translationJobId) setActiveJobId(result.translationJobId);
      localStorage.setItem("currentProject", JSON.stringify({ ...project, sourceLocale, defaultLocale, enabledLocales }));
      // Refresh project metadata without initiating a workspace switch/session check.
      window.dispatchEvent(new Event("storage"));
      setSettingsSaved(true);
      toast.success("Language settings saved");
    } catch (error: any) {
      setSettingsError(error?.response?.data?.message || "Could not save language settings. Your choices are preserved; try saving again.");
    }
  };

  const startGeneration = async () => {
    if (!selectedLocale || readOnly) return;
    setGenerationError("");
    try {
      const result = await generateTranslations.mutateAsync({ targetLocales: [selectedLocale] });
      setActiveJobId(result.translationJobId);
    } catch (error: any) {
      setGenerationError(error?.response?.data?.message || "Could not start translation generation. Try again.");
    }
  };

  const job = translationJob.data;
  const rows = translations.data || [];
  const filteredRows = rows.filter((row) => {
    const text = `${row.sourceText} ${row.translatedText} ${row.translationKey}`.toLocaleLowerCase();
    return text.includes(search.trim().toLocaleLowerCase())
      && (statusFilter === "all" || row.status === statusFilter)
      && (resourceFilter === "all" || row.resourceType === resourceFilter);
  });
  const needsAttention = rows.filter((row) => ["missing", "outdated", "failed"].includes(row.status)).length;
  const settingsDirty = sourceLocale !== (project.sourceLocale || "en")
    || defaultLocale !== (project.defaultLocale || "en")
    || [...enabledLocales].sort().join(",") !== [...(project.enabledLocales || ["en"])].sort().join(",");
  const clearFilters = () => { setSearch(""); setStatusFilter("all"); setResourceFilter("all"); };


  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList aria-label="Localization sections" className="ui-tabs-line">
          <TabsTrigger value="translations" className="inline-flex items-center gap-2">
            <FiGlobe aria-hidden="true" /> Translations
          </TabsTrigger>
          <TabsTrigger value="languages" className="inline-flex items-center gap-2">
            <FiSliders aria-hidden="true" /> Languages
          </TabsTrigger>
        </TabsList>


        {job ? (
          <div
            role="status"
            aria-label="Translation generation progress"
            className={`rounded-ui-md border px-4 py-3 text-sm ${job.status === "failed" ? "border-ui-danger/30 bg-ui-danger-subtle text-ui-danger" : "border-ui-border bg-ui-surface-subtle text-ui-foreground"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {job.status === "pending" ? "Translation generation is queued" : job.status === "running" ? `Generating translations: ${job.completed} of ${job.total}` : job.status === "completed" ? `Translation generation completed: ${job.completed} of ${job.total}` : "Translation generation failed"}
              </span>
              {job.status === "failed" ? (
                <GenericButton variant="secondary" onClick={startGeneration} disabled={readOnly || !selectedLocale || generateTranslations.isPending}>
                  Retry translation generation
                </GenericButton>
              ) : null}
            </div>
            {job.skippedManual > 0 ? <p className="mt-1 text-xs">Preserved {job.skippedManual} manual translation{job.skippedManual === 1 ? "" : "s"}.</p> : null}
            {job.errorSummary?.slice(0, 3).map((message) => <p key={message} className="mt-1 text-xs">{message}</p>)}
          </div>
        ) : null}

        {generationError ? <div role="alert" className="rounded-ui-md border border-ui-danger/30 bg-ui-danger-subtle px-4 py-3 text-sm text-ui-danger">{generationError}</div> : null}
        {activeJobId && translationJob.isError ? <div role="alert" className="rounded-ui-md border border-ui-danger/30 bg-ui-danger-subtle p-4 text-sm text-ui-danger">Generation progress could not be loaded. <GenericButton variant="secondary" onClick={() => void translationJob.refetch()}>Retry loading progress</GenericButton>
        </div> : null}
        <TabsContent value="translations" className="py-0">
          <Section surface="outlined" className="p-0 sm:p-0">
            <div className="flex flex-col gap-3 border-b border-ui-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-ui-foreground">Translation editor</h2>
                  <Badge variant="neutral">{translations.data?.length || 0}</Badge>
                </div>
                <p className="mt-0.5 text-xs text-ui-muted">{readOnly ? "Your current role has read-only access." : "Changes save automatically when a field loses focus."}</p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <GenericButton variant="secondary" onClick={startGeneration} disabled={readOnly || !selectedLocale || generateTranslations.isPending || job?.status === "pending" || job?.status === "running"}>
                  {generateTranslations.isPending ? "Starting…" : "Regenerate missing / outdated"}
                </GenericButton>
                <label className="flex items-center gap-2 text-xs font-medium text-ui-muted">
                  Target language
                  <Select aria-label="Target language" className="h-9 rounded-ui-md border border-ui-border bg-ui-surface px-3 text-sm text-ui-foreground" value={selectedLocale} onChange={(event) => setSelectedLocale(event.target.value)}>
                    {enabledLocales.filter((locale) => locale !== sourceLocale).map((locale) => <option key={locale} value={locale}>{LANGUAGES.find(([code]) => code === locale)?.[1] || locale}</option>)}
                  </Select>
                </label>
              </div>
            </div>

            <div className="grid gap-3 border-b border-ui-border bg-ui-surface-subtle/40 px-4 py-3 md:grid-cols-[minmax(180px,1fr)_180px_180px] sm:px-5">
              <label className="space-y-1 text-xs font-medium text-ui-muted">Search translations
                <Input type="search" aria-label="Search translations" placeholder="Search source, translation, or key…" value={search} onChange={(event) => setSearch(event.target.value)} className="w-full" />
              </label>
              <label className="space-y-1 text-xs font-medium text-ui-muted">Status
                <Select aria-label="Translation status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="missing">Missing</option>
                  <option value="outdated">Outdated</option>
                  <option value="failed">Failed</option>
                  <option value="current">Current</option>
                </Select>
              </label>
              <label className="space-y-1 text-xs font-medium text-ui-muted">Resource
                <Select aria-label="Resource type" value={resourceFilter} onChange={(event) => setResourceFilter(event.target.value)}>
                  <option value="all">All resources</option>{[...new Set(rows.map((row) => row.resourceType))].sort().map((type) => <option key={type} value={type}>{type}</option>)}
                </Select>
              </label>
              {rows.length > 0 ? <p className="text-xs text-ui-muted md:col-span-3">{filteredRows.length} of {rows.length} entries · {needsAttention} need attention{search || statusFilter !== "all" || resourceFilter !== "all" ? <button type="button" className="ml-3 font-medium text-ui-primary hover:underline" onClick={clearFilters}>Clear filters</button> : null}</p> : null}
            </div>
            {!selectedLocale ? <EmptyState title="No target language enabled" description="Enable another language to begin translating project content." action={<GenericButton variant="secondary" onClick={() => setActiveTab("languages")}>Configure languages</GenericButton>} /> : translations.isLoading ? (
              <div role="status" className="py-10 text-center text-sm text-ui-muted">Loading translations…</div>
            ) : translations.isError ? (
              <div role="alert" className="space-y-3 p-5 text-sm text-ui-danger">
                <p>Translations could not be loaded. Your language settings have not changed.</p>
                <GenericButton variant="secondary" onClick={() => void translations.refetch()}>Retry loading translations</GenericButton>
              </div>
            ) : rows.length && !filteredRows.length ? (
              <EmptyState title="No matching translations" description="Try another search or clear the filters to see all entries." />
            ) : filteredRows.length ? (
              <div role="table" aria-label="Translations" className="min-w-0">
                <div role="row" className="hidden grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_80px] gap-4 border-b border-ui-border bg-ui-surface-subtle px-5 py-2 text-[11px] font-semibold uppercase tracking-wide text-ui-muted md:grid">
                  <span role="columnheader">Source</span>
                  <span role="columnheader">Translation</span>
                  <span role="columnheader">Origin</span>
                </div>
                <div className="divide-y divide-ui-border">
                  {filteredRows.map((row) => {
                    const draftKey = `${selectedLocale}:${row.translationKey}`;
                    return <TranslationEditorRow key={draftKey} row={row} projectId={project.id} locale={selectedLocale} readOnly={readOnly} draft={drafts[draftKey]} onDraft={(value) => setDrafts((current) => ({ ...current, [draftKey]: value }))} />;
                  })}
                </div>
              </div>
            ) : (
              <EmptyState
                title={selectedLocale ? "No translations yet" : "No target language enabled"}
                description={selectedLocale ? "Synchronize source content or generate translations to populate this language." : "Enable another language in Language settings to begin translating project content."}
              />
            )}
          </Section>
        </TabsContent>
        <TabsContent value="languages" className="py-0">
          <Section surface="outlined" className="max-w-5xl">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-ui-foreground">Language settings</h2>
              <p className="mt-1 text-sm text-ui-muted">Source content is authored in the source language. Visitors start in the default language and can switch between enabled languages.</p>
            </div>
            {settingsError ? <div role="alert" className="mb-4 rounded-ui-md border border-ui-danger/30 bg-ui-danger-subtle p-3 text-sm text-ui-danger">{settingsError}</div> : null}
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-ui-foreground">
                Source language
                <Select aria-label="Source language" disabled={readOnly || saveSettings.isPending} className={`${selectClassName} mt-1.5`} value={sourceLocale} onChange={(event) => { const locale = event.target.value; setSourceLocale(locale); setEnabledLocales((current) => current.includes(locale) ? current : [...current, locale]); setSettingsSaved(false); }}>
                  {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </Select>
              </label>
              <label className="text-sm font-medium text-ui-foreground">
                Default language
                <Select aria-label="Default language" disabled={readOnly || saveSettings.isPending} className={`${selectClassName} mt-1.5`} value={defaultLocale} onChange={(event) => { setDefaultLocale(event.target.value); setSettingsSaved(false); }}>
                  {enabledLocales.map((code) => <option key={code} value={code}>{LANGUAGES.find(([id]) => id === code)?.[1] || code}</option>)}
                </Select>
              </label>
            </div>

            <fieldset className="mt-5">
              <legend className="text-xs font-semibold uppercase tracking-wide text-ui-muted">Enabled languages</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {LANGUAGES.map(([code, name]) => {
                  const enabled = enabledLocales.includes(code);
                  return (
                    <label key={code} className={`flex cursor-pointer items-center gap-3 rounded-ui-md border px-3 py-2.5 text-sm transition-colors ${enabled ? "border-ui-primary bg-ui-active-subtle text-ui-foreground" : "border-ui-border text-ui-muted hover:bg-ui-surface-subtle"}`}>
                      <Input type="checkbox" disabled={readOnly || saveSettings.isPending || code === sourceLocale} checked={enabled} onChange={() => toggleLocale(code)} className="h-4 w-4 accent-[hsl(var(--ui-primary))]" />
                      <span className="font-medium">{name}</span>
                      <Badge variant="mono" className="ml-auto text-[10px] uppercase">{code}</Badge>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-5 flex flex-col gap-4 border-t border-ui-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <Switch checked={generateWithAI} disabled={readOnly || saveSettings.isPending} onCheckedChange={setGenerateWithAI} label="Generate missing translations with AI" description="Runs after saving newly enabled languages." />
              {!readOnly && (
                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  <span role="status" className="text-xs text-ui-muted">{settingsSaved ? "Language settings saved" : settingsDirty ? "Unsaved language settings" : "Settings up to date"}</span>
                  <GenericButton variant="primary" onClick={save} disabled={saveSettings.isPending}>
                    {saveSettings.isPending ? "Saving…" : "Save language settings"}
                  </GenericButton>
                </div>
              )}
            </div>
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TranslationEditorRow({ row, projectId, locale, readOnly, draft, onDraft }: {
  row: TranslationRow; projectId: string; locale: string; readOnly: boolean; draft?: string; onDraft: (value: string) => void;
}) {
  const edit = useEditTranslation(projectId, locale);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const value = draft ?? row.translatedText;
  const saveTranslation = async () => {
    if (readOnly || saveStatus === "saving" || (value === row.translatedText && saveStatus !== "failed")) return;
    setSaveStatus("saving");
    try {
      await edit.mutateAsync({ key: row.translationKey, translatedText: value });
      setSaveStatus("saved");
    } catch {
      setSaveStatus("failed");
    }
  };
  return (
    <div role="row" data-layout="stacked-until-medium" className="grid gap-3 px-4 py-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_80px] md:items-start md:gap-4 md:px-5">
      <div role="cell" className="min-w-0">
        <div className="break-words text-sm font-medium text-ui-foreground">{row.sourceText}</div>
        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-ui-muted">
          <span>{row.resourceType}</span>
          <span aria-hidden="true">·</span>
          <span>{row.status}</span>
        </div>
        <div className="mt-1 break-all font-mono text-[11px] text-ui-muted">{row.translationKey}</div>
      </div>
      <div role="cell" className="min-w-0">
        <Input aria-label={`Translation for ${row.sourceText}`} disabled={readOnly || saveStatus === "saving"} aria-invalid={saveStatus === "failed"} value={value} onChange={(event) => { onDraft(event.target.value); setSaveStatus("idle"); }} onBlur={() => { if (saveStatus !== "failed") void saveTranslation(); }} className="w-full min-w-0" />
        {saveStatus === "failed" ? <div role="alert" className="mt-1 text-xs text-ui-danger">Could not save this translation. <button type="button" aria-label={`Retry save for ${row.sourceText}`} className="font-medium underline" onClick={() => void saveTranslation()}>Retry save</button>
        </div> : saveStatus !== "idle" ? <p role="status" className="mt-1 text-xs text-ui-muted">{saveStatus === "saving" ? "Saving translation…" : "Translation saved"}</p> : null}
      </div>
      <div role="cell">
        <Badge variant={row.origin === "manual" ? "success" : row.origin === "ai" ? "info" : "neutral"}>{row.origin}</Badge>
      </div>
    </div>
  );
}
