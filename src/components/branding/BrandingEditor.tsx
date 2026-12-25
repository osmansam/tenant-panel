import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import type { BrandingAssetSlot, BrandingManagementResponse } from "../../types/branding";
import {
  usePatchBranding,
  useProjectBranding,
  useResetBrandingAsset,
  useTenantBranding,
  useUploadBrandingAsset,
  type BrandingScope,
} from "../../utils/api/branding";
import { BrandingAssetField } from "./BrandingAssetField";
import { BrandingPreview } from "./BrandingPreview";
import { GenericButton } from "../panelComponents/FormElements/GenericButton";
import { Badge, EmptyState, Input, Section, SectionHeader, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "../ui";
import {
  buildBrandingPatch,
  validateBrandingDraft,
  type BrandingDraft,
  type BrandingResetState,
} from "./brandingState";

interface BrandingEditorProps {
  scope: BrandingScope;
  tenantId: string;
  projectId?: string;
  readOnly?: boolean;
}

export function BrandingEditor(props: BrandingEditorProps) {
  return <BrandingWorkspace key={`${props.scope}/${props.tenantId}/${props.projectId || ""}/${props.readOnly || false}`} {...props} />;
}
function BrandingWorkspace({ scope, tenantId, projectId, readOnly = false }: BrandingEditorProps) {
  const id = scope === "tenant" ? tenantId : projectId || "";
  const tenantQuery = useTenantBranding(scope === "tenant" ? tenantId : "");
  const projectQuery = useProjectBranding(scope === "project" ? projectId || "" : "");
  const query = scope === "tenant" ? tenantQuery : projectQuery;
  const patchMutation = usePatchBranding(scope, id, projectId);
  const uploadMutation = useUploadBrandingAsset(scope, id, projectId);
  const resetAssetMutation = useResetBrandingAsset(scope, id, projectId);
  const [activeTab, setActiveTab] = useState("identity");
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const dirtyRef = useRef(false);
  const [draft, setDraft] = useState<BrandingDraft | null>(null);
  const [changed, setChanged] = useState<BrandingResetState>({});
  const [reset, setReset] = useState<BrandingResetState>({});
  const [errors, setErrors] = useState<Partial<Record<keyof BrandingDraft, string>>>({});

  const data = query.data;
  useEffect(() => {
    if (!data || dirtyRef.current) return;
    setDraft({
      displayName: data.overrides?.displayName ?? data.effective.displayName,
      logoAlt: data.overrides?.logoAlt ?? data.effective.logoAlt,
      primaryColor: data.overrides?.primaryColor ?? data.effective.primaryColor,
      loginBrandingEnabled:
        data.overrides?.loginBrandingEnabled ?? data.effective.loginBrandingEnabled,
    });
    setChanged({});
    setReset({});
  }, [data]);

  useEffect(() => {
    const dirty = Object.values(changed).some(Boolean) || Object.values(reset).some(Boolean);
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed, reset]);

  const preview = useMemo(() => {
    if (!data || !draft) return null;
    return {
      ...data.effective,
      displayName: reset.displayName ? data.effective.displayName : draft.displayName,
      logoAlt: reset.logoAlt ? data.effective.logoAlt : draft.logoAlt,
      primaryColor: reset.primaryColor ? data.effective.primaryColor : draft.primaryColor,
      loginBrandingEnabled: reset.loginBrandingEnabled
        ? data.effective.loginBrandingEnabled
        : draft.loginBrandingEnabled,
    };
  }, [data, draft, reset]);

  if (query.isError && !data) {
    return <div role="alert" className="space-y-3 rounded-ui-lg border border-ui-danger/30 bg-ui-danger-subtle p-5 text-sm text-ui-danger">
      <p>Branding settings could not be loaded.</p>
      <GenericButton variant="secondary" onClick={() => void query.refetch()}>Retry loading branding</GenericButton>
    </div>;
  }
  if (query.isLoading || !draft || !data || !preview) {
    return <EmptyState title="Loading branding…" />;
  }

  const dirty = Object.values(changed).some(Boolean) || Object.values(reset).some(Boolean);
  const locked = readOnly || patchMutation.isPending;
  const discard = () => {
    dirtyRef.current = false;
    setDraft({
      displayName: data.overrides?.displayName ?? data.effective.displayName,
      logoAlt: data.overrides?.logoAlt ?? data.effective.logoAlt,
      primaryColor: data.overrides?.primaryColor ?? data.effective.primaryColor,
      loginBrandingEnabled: data.overrides?.loginBrandingEnabled ?? data.effective.loginBrandingEnabled,
    });
    setChanged({}); setReset({}); setErrors({}); setSaveError(""); setSaved(false);
  };
  const updateField = <K extends keyof BrandingDraft>(field: K, value: BrandingDraft[K]) => {
    dirtyRef.current = true;
    setSaved(false);
    setSaveError("");
    setErrors((current) => ({ ...current, [field]: undefined }));
    setDraft((current) => (current ? { ...current, [field]: value } : current));
    setChanged((current) => ({ ...current, [field]: true }));
    setReset((current) => ({ ...current, [field]: false }));
  };

  const inheritField = (field: keyof BrandingDraft) => {
    if (scope !== "project" || locked) return;
    dirtyRef.current = true;
    setSaved(false);
    setErrors((current) => ({ ...current, [field]: undefined }));
    setReset((current) => ({ ...current, [field]: true }));
    setChanged((current) => ({ ...current, [field]: false }));
  };

  const save = async () => {
    if (locked) return;
    setSaveError("");
    const nextErrors = validateBrandingDraft(draft);
    (Object.keys(reset) as Array<keyof BrandingDraft>).forEach((field) => { if (reset[field]) delete nextErrors[field]; });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) { setActiveTab("identity"); return; }
    const patch = buildBrandingPatch(data.overrides || {}, draft, reset, changed);
    if (!Object.keys(patch).length) {
      toast.info("No branding changes to save");
      return;
    }
    try {
      const result = await patchMutation.mutateAsync(patch);
      dirtyRef.current = false;
      setChanged({}); setReset({}); setSaved(true);
      if (result) setDraft(toDraft(result));
      toast.success("Branding saved");
    } catch (error: any) {
      setSaveError(error?.response?.data?.message || "Branding could not be saved. Your changes are preserved. Try saving again.");
    }
  };

  const upload = async (slot: BrandingAssetSlot, file: File) => {
    await uploadMutation.mutateAsync({ slot, file });
    toast.success("Brand image updated");
  };
  const resetAsset = async (slot: BrandingAssetSlot) => {
    await resetAssetMutation.mutateAsync(slot);
    toast.success(scope === "project" ? "Tenant image restored" : "Default image restored");
  };

  const scalarFields: Array<{ key: "displayName" | "logoAlt"; label: string; hint: string }> = [
    { key: "displayName", label: "Display name", hint: "Shown beside your logo and in the browser title." },
    { key: "logoAlt", label: "Logo description", hint: "Accessible text used when the logo cannot be seen." },
  ];

  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-ui-md border border-ui-border bg-ui-surface-subtle px-4 py-3">
        <div>
          <p className="text-sm font-medium text-ui-foreground">{scope === "tenant" ? "Tenant defaults" : "Project identity"}</p>
          <p className="mt-1 text-xs text-ui-muted">{scope === "tenant" ? "Projects inherit these settings until they add an override." : "Inherited values follow your tenant. Save overrides only where this project differs."}</p>
        </div>
        <Badge variant="neutral">{readOnly ? "Read-only access" : scope === "tenant" ? "Tenant scope" : "Project scope"}</Badge>
      </div>
      {query.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-ui-md border border-ui-danger/30 bg-ui-danger-subtle p-3 text-sm text-ui-danger">Branding settings could not be loaded. Current edits are preserved.<GenericButton variant="secondary" onClick={() => void query.refetch()}>Retry loading branding</GenericButton>
      </div> : null}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList aria-label="Branding sections" className="ui-tabs-line">
          <TabsTrigger value="identity">Identity</TabsTrigger>
          <TabsTrigger value="assets">Brand assets</TabsTrigger>
        </TabsList>
        <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <TabsContent value="identity" className="py-0">
              <Section surface="outlined" className="space-y-6">
                <SectionHeader
                  title={scope === "tenant" ? "Tenant branding" : "Project branding"}
                  description={readOnly ? "You can view these settings, but your current role cannot change them." : scope === "tenant" ? "Defaults used by every project in this tenant." : "Override tenant defaults only where this project needs a different identity."}
                />
                <div className="grid gap-5 sm:grid-cols-2">
                  {scalarFields.map((field) => {
                    const inputId = `branding-${field.key}`;
                    const descriptionId = `${inputId}-description`;
                    return (
                      <div key={field.key} className="min-w-0">
                        <span className="flex items-center justify-between gap-2 text-sm font-medium text-ui-foreground">
                          <label htmlFor={inputId}>{field.label}</label>
                          {!readOnly && scope === "project" && data.overrides?.[field.key] !== undefined && !reset[field.key] && (
                            <button type="button" disabled={locked} onClick={() => inheritField(field.key)} className="text-xs font-medium text-ui-primary hover:underline">Use tenant default</button>
                          )}
                        </span>
                        <Input
                          id={inputId}
                          aria-invalid={Boolean(errors[field.key])}
                          aria-describedby={`${descriptionId}${errors[field.key] ? ` ${inputId}-error` : ""}`}
                          value={draft[field.key]}
                          disabled={locked || reset[field.key]}
                          onChange={(event) => updateField(field.key, event.target.value)}
                          className="ui-control mt-2 min-w-0 w-full"
                        />
                        {scope === "project" ? <p className="mt-1 text-[11px] text-ui-muted">{reset[field.key] ? "Tenant default will apply after saving" : data.overrides?.[field.key] !== undefined || changed[field.key] ? "Project override" : "Inherited from tenant"}</p> : null}
                        <span id={descriptionId} className="mt-1.5 block text-xs text-ui-muted">{field.hint}</span>
                        {errors[field.key] && <span id={`${inputId}-error`} className="mt-1 block text-xs text-ui-danger">{errors[field.key]}</span>}
                      </div>
                    )
})}
                  <div className="block min-w-0">
                    <span className="flex items-center justify-between gap-2 text-sm font-medium text-ui-foreground">
                      <label htmlFor="branding-primary-color">Primary color</label>
                      {!readOnly && scope === "project" && data.overrides?.primaryColor !== undefined && !reset.primaryColor && (
                        <button type="button" disabled={locked} onClick={() => inheritField("primaryColor")} className="text-xs font-medium text-ui-primary hover:underline">Use tenant default</button>
                      )}
                    </span>
                    <div className="mt-2 flex items-center gap-2.5">
                      <label className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-ui-md border border-ui-border shadow-ui-sm overflow-hidden transition-all hover:scale-105" title="Pick color">
                        <span className="sr-only">Pick primary color</span>
                        <span className="absolute inset-0" style={{ backgroundColor: draft.primaryColor }} />
                        <Input
                          type="color"
                          value={draft.primaryColor}
                          disabled={locked || reset.primaryColor}
                          onChange={(event) => updateField("primaryColor", event.target.value.toUpperCase())}
                          className="absolute inset-0 opacity-0 cursor-pointer h-full w-full"
                        />
                      </label>
                      <Input
                        id="branding-primary-color"
                        aria-invalid={Boolean(errors.primaryColor)}
                        aria-describedby={errors.primaryColor ? "branding-primary-color-error" : undefined}
                        value={draft.primaryColor}
                        disabled={locked || reset.primaryColor}
                        onChange={(event) => updateField("primaryColor", event.target.value)}
                        className="ui-control min-w-0 flex-1 font-mono text-sm uppercase"
                        placeholder="#000000"
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-ui-muted mr-1">Presets:</span>
                      {["#2563EB", "#7C3AED", "#059669", "#D97706", "#DC2626", "#0F172A"].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={locked || reset.primaryColor}
                          onClick={() => updateField("primaryColor", preset)}
                          title={preset}
                          aria-label={`Select ${preset}`}
                          className="h-4 w-4 rounded-full border border-ui-border/60 transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus"
                          style={{ backgroundColor: preset }}
                        />
                      ))}
                    </div>
                    {errors.primaryColor && <span id="branding-primary-color-error" className="mt-1 block text-xs text-ui-danger">{errors.primaryColor}</span>}
                  </div>
                  <div className="pt-1">
                    {!readOnly && scope === "project" && data.overrides?.loginBrandingEnabled !== undefined && !reset.loginBrandingEnabled ? <button type="button" disabled={locked} onClick={() => inheritField("loginBrandingEnabled")} className="mb-2 text-xs font-medium text-ui-primary hover:underline">Use tenant default for login branding</button> : null}
                    <Switch checked={draft.loginBrandingEnabled} disabled={locked || reset.loginBrandingEnabled} onCheckedChange={(checked) => updateField("loginBrandingEnabled", checked)} label="Brand the login page" description="Show this identity before users sign in." />
                  </div>
                </div>

              </Section>
            </TabsContent>
            <TabsContent value="assets" className="py-0">
              <div>
                <div className="mb-4">
                  <h3 className="text-base font-semibold text-ui-foreground">Brand assets</h3>
                  <p className="text-xs text-ui-muted">Images save immediately after upload or reset. Identity changes use Save branding.</p>
                </div>
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-2">
                  <BrandingAssetField readOnly={readOnly} label="Primary logo" hint="Header, login, and expanded navigation. PNG, JPEG, or WebP up to 2 MB." slot="logo" stored={data.overrides?.logo} effectiveUrl={data.effective.logoUrl} inherited={scope === "project" && !data.overrides?.logo} busy={uploadMutation.isPending || resetAssetMutation.isPending || patchMutation.isPending} onUpload={upload} onReset={resetAsset} />
                  <BrandingAssetField readOnly={readOnly} label="Compact logo" hint="Collapsed sidebar and compact navigation." slot="compactLogo" stored={data.overrides?.compactLogo} effectiveUrl={data.effective.compactLogoUrl} inherited={scope === "project" && !data.overrides?.compactLogo} busy={uploadMutation.isPending || resetAssetMutation.isPending || patchMutation.isPending} onUpload={upload} onReset={resetAsset} />
                  <BrandingAssetField readOnly={readOnly} label="Favicon" hint="Browser tab icon; a square image works best." slot="favicon" stored={data.overrides?.favicon} effectiveUrl={data.effective.faviconUrl} inherited={scope === "project" && !data.overrides?.favicon} busy={uploadMutation.isPending || resetAssetMutation.isPending || patchMutation.isPending} onUpload={upload} onReset={resetAsset} />
                </div>
              </div>
            </TabsContent>
          </div>
          <div className="min-w-0 xl:sticky xl:top-4">
            <BrandingPreview branding={preview} />
            <p className="mt-2 text-xs text-ui-muted">Preview reflects your identity edits. Uploaded images are already saved.</p>{Object.values(reset).some(Boolean) ? <p className="mt-2 text-xs text-ui-muted">Tenant defaults will refresh in the preview after saving.</p> : null}</div>
        </div>
      </Tabs>
      {!readOnly ? <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-ui-md border border-ui-border bg-ui-surface px-4 py-3 shadow-ui-sm">
        <div className="min-w-0">
          <p role="status" aria-label="Branding save status" className="text-sm font-medium text-ui-foreground">{patchMutation.isPending ? "Saving identity…" : dirty ? "Unsaved identity changes" : saved ? "Identity changes saved" : "Identity up to date"}</p>
          <p className="mt-0.5 text-xs text-ui-muted">{scope === "tenant" ? "Changes apply to projects using tenant defaults." : "Changes apply to this project."}</p>
        </div>
        <div className="flex items-center gap-2">
          <GenericButton variant="secondary" disabled={!dirty || patchMutation.isPending} onClick={discard}>Discard changes</GenericButton>
          <GenericButton variant="primary" disabled={patchMutation.isPending || uploadMutation.isPending || resetAssetMutation.isPending} onClick={() => void save()}>{patchMutation.isPending ? "Saving…" : "Save branding"}</GenericButton>
        </div>
        {Object.keys(errors).some((key) => errors[key as keyof BrandingDraft]) ? <p role="alert" className="w-full text-xs text-ui-danger">Review the highlighted identity fields before saving.</p> : null}
        {saveError ? <p role="alert" className="w-full text-sm text-ui-danger">{saveError}</p> : null}
      </div> : null}
    </section>
  );
}

function toDraft(data: BrandingManagementResponse): BrandingDraft {
  return {
    displayName: data.overrides?.displayName ?? data.effective.displayName,
    logoAlt: data.overrides?.logoAlt ?? data.effective.logoAlt,
    primaryColor: data.overrides?.primaryColor ?? data.effective.primaryColor,
    loginBrandingEnabled: data.overrides?.loginBrandingEnabled ?? data.effective.loginBrandingEnabled,
  };
}
