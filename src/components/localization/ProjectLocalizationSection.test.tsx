// @vitest-environment jsdom

import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectLocalizationSection } from "./ProjectLocalizationSection";

const state = vi.hoisted(() => ({
  translations: [] as Array<Record<string, any>>,
  loading: false,
  error: false,
  savePending: false,
  save: vi.fn(),
  edit: vi.fn(),
	generate: vi.fn(),
	refetch: vi.fn(),
	job: undefined as undefined | Record<string, any>,
}));

vi.mock("react-toastify", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("../../utils/api/localization", () => ({
  useSaveLocaleSettings: () => ({ mutateAsync: state.save, isPending: state.savePending }),
  useTranslations: () => ({ data: state.translations, isLoading: state.loading, isError: state.error, refetch: state.refetch }),
  useEditTranslation: () => ({ mutateAsync: state.edit }),
	useGenerateTranslations: () => ({ mutateAsync: state.generate, isPending: false }),
	useTranslationJob: () => ({ data: state.job }),
}));

const project = {
  id: "project-1",
  name: "Retail",
  sourceLocale: "en",
  defaultLocale: "tr",
  enabledLocales: ["en", "tr"],
} as any;

describe("ProjectLocalizationSection", () => {
  beforeEach(() => {
    state.translations = [];
    state.loading = false;
    state.error = false;
    state.savePending = false;
	state.job = undefined;
	state.save.mockResolvedValue({ translationJobId: "" });
	state.generate.mockResolvedValue({ translationJobId: "job-generate" });
    state.edit.mockResolvedValue({});
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("saves the existing locale settings payload", async () => {
    const user = userEvent.setup();
    const dispatch = vi.spyOn(window, "dispatchEvent");
    render(<ProjectLocalizationSection project={project} />);
    await user.click(screen.getByRole("tab", { name: "Languages" }));
    await user.click(screen.getByRole("button", { name: "Save language settings" }));
    expect(state.save).toHaveBeenCalledWith({
      sourceLocale: "en",
      defaultLocale: "tr",
      enabledLocales: ["en", "tr"],
      generateWithAI: true,
    });
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "storage" }));
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: "currentProjectChange" }));
    dispatch.mockRestore();
  });

  it("opens on translations and separates language configuration into a keyboard-accessible tab", async () => {
    const user = userEvent.setup();
    state.translations = [{
      translationKey: "product.title",
      resourceType: "field",
      status: "translated",
      sourceText: "Product",
      translatedText: "Ürün",
      origin: "manual",
    }];
    render(<ProjectLocalizationSection project={project} />);

    const translationsTab = screen.getByRole("tab", { name: "Translations" });
    expect(translationsTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("table", { name: "Translations" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Source language")).not.toBeInTheDocument();

    translationsTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Languages" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Source language")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Translations" })).not.toBeInTheDocument();
  });

  it("shows a semantic empty translation state", () => {
    render(<ProjectLocalizationSection project={project} />);
    expect(screen.getByRole("status", { name: "No translations yet" })).toBeInTheDocument();
  });

  it("preserves origin badges and saves changed translations on blur", async () => {
    const user = userEvent.setup();
    state.translations = [{
      translationKey: "product.title",
      resourceType: "field",
      status: "translated",
      sourceText: "A very long source value that must wrap safely in a narrow editor row",
      translatedText: "Ürün",
      origin: "manual",
    }];
    render(<ProjectLocalizationSection project={project} />);
    expect(screen.getByText("manual")).toHaveAttribute("data-variant", "success");
    const input = screen.getByRole("textbox", { name: "Translation for A very long source value that must wrap safely in a narrow editor row" });
    await user.clear(input);
    await user.type(input, "Yeni ürün");
    await user.tab();
    expect(state.edit).toHaveBeenCalledWith({ key: "product.title", translatedText: "Yeni ürün" });
    expect(screen.getByText(/A very long source/)).toHaveClass("break-words");
    expect(input.closest("[data-layout]")).toHaveAttribute("data-layout", "stacked-until-medium");
  });

  it("disables duplicate settings submissions while saving", async () => {
    const user = userEvent.setup();
    state.savePending = true;
    render(<ProjectLocalizationSection project={project} />);
    await user.click(screen.getByRole("tab", { name: "Languages" }));
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(screen.queryByRole("combobox", { name: "Source language" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Default language" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Deutsch/ })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Generate missing translations with AI" })).toBeDisabled();
  });

	it("shows progress after saving a language with AI generation", async () => {
		const user = userEvent.setup();
		state.save.mockResolvedValue({ translationJobId: "job-save" });
		state.job = { status: "running", total: 10, completed: 4, skippedManual: 1, failed: 0, errorSummary: [] };
		render(<ProjectLocalizationSection project={project} />);
		await user.click(screen.getByRole("tab", { name: "Languages" }));
		await user.click(screen.getByRole("button", { name: "Save language settings" }));
		expect(await screen.findByRole("status", { name: "Translation generation progress" })).toHaveTextContent("4 of 10");
	});

	it("refreshes translations when generation completes", () => {
		state.job = { status: "completed", total: 2, completed: 2, skippedManual: 0, failed: 0, errorSummary: [] };
		render(<ProjectLocalizationSection project={project} />);
		expect(state.refetch).toHaveBeenCalled();
	});

	it("starts project-wide regeneration and supports retry after failure", async () => {
		const user = userEvent.setup();
		state.job = { status: "failed", total: 2, completed: 1, skippedManual: 0, failed: 1, errorSummary: ["tr: provider unavailable"] };
		render(<ProjectLocalizationSection project={project} />);
		expect(screen.getByText("tr: provider unavailable")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Retry translation generation" }));
		expect(state.generate).toHaveBeenCalledWith({ targetLocales: ["tr"] });
	});

	it("shows missing and outdated states while keeping untranslated fields editable", () => {
		state.translations = [
			{ translationKey: "missing-key", resourceType: "field", status: "missing", sourceText: "Missing", translatedText: "", origin: "untranslated" },
			{ translationKey: "outdated-key", resourceType: "field", status: "outdated", sourceText: "Outdated", translatedText: "Eski", origin: "ai" },
		];
		render(<ProjectLocalizationSection project={project} />);
		expect(screen.getByText("missing")).toBeInTheDocument();
		expect(screen.getByText("outdated")).toBeInTheDocument();
		expect(screen.getByRole("textbox", { name: "Translation for Missing" })).toBeEnabled();
	});

  it("combines translation discovery filters and clears an empty result", async () => {
    const user = userEvent.setup();
    state.translations = [
      { translationKey: "product.title", resourceType: "field", status: "missing", sourceText: "Product", translatedText: "", origin: "untranslated" },
      { translationKey: "page.title", resourceType: "page", status: "current", sourceText: "Catalog", translatedText: "Katalog", origin: "manual" },
    ];
    render(<ProjectLocalizationSection project={project} />);
    await user.click(screen.getByRole("combobox", { name: "Translation status" }));
    await user.click(screen.getByRole("option", { name: "Missing" }));
    expect(screen.getByLabelText("Translation for Product")).toBeInTheDocument();
    expect(screen.queryByLabelText("Translation for Catalog")).not.toBeInTheDocument();
    await user.type(screen.getByRole("searchbox", { name: "Search translations" }), "catalog");
    expect(screen.getByRole("status", { name: "No matching translations" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await user.click(screen.getByRole("combobox", { name: "Resource type" }));
    await user.click(screen.getByRole("option", { name: "page" }));
    expect(screen.getByLabelText("Translation for Catalog")).toBeInTheDocument();
    expect(screen.queryByLabelText("Translation for Product")).not.toBeInTheDocument();
  });

  it("offers recovery for failed translation reads", async () => {
    const user = userEvent.setup();
    state.error = true;
    render(<ProjectLocalizationSection project={project} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Translations could not be loaded");
    await user.click(screen.getByRole("button", { name: "Retry loading translations" }));
    expect(state.refetch).toHaveBeenCalled();
  });

  it("keeps a failed manual edit visible and retries the same value", async () => {
    const user = userEvent.setup();
    state.translations = [{ translationKey: "product.title", resourceType: "field", status: "current", sourceText: "Product", translatedText: "Ürün", origin: "manual" }];
    state.edit.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({});
    render(<ProjectLocalizationSection project={project} />);
    const input = screen.getByLabelText("Translation for Product");
    await user.clear(input);
    await user.type(input, "New value");
    await user.tab();

    expect(screen.getByRole("alert")).toHaveTextContent("Could not save this translation");
    expect(input).toHaveValue("New value");
    await user.click(screen.getByRole("button", { name: "Retry save for Product" }));
    expect(state.edit.mock.calls[1][0]).toEqual({ key: "product.title", translatedText: "New value" });
  });

  it("enables a newly selected source language and keeps it required", async () => {
    const user = userEvent.setup();
    render(<ProjectLocalizationSection project={project} />);
    await user.click(screen.getByRole("tab", { name: "Languages" }));
    await user.click(screen.getByRole("combobox", { name: "Source language" }));
    await user.click(screen.getByRole("option", { name: "Deutsch" }));
    const sourceCheckbox = screen.getByRole("checkbox", { name: /Deutsch/ });
    expect(sourceCheckbox).toBeChecked();
    expect(sourceCheckbox).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Save language settings" }));
    expect(state.save).toHaveBeenCalledWith(expect.objectContaining({ sourceLocale: "de", enabledLocales: ["en", "tr", "de"] }));
  });

  it("shows a recoverable settings error without discarding choices", async () => {
    const user = userEvent.setup();
    state.save.mockRejectedValueOnce(new Error("offline"));
    render(<ProjectLocalizationSection project={project} />);
    await user.click(screen.getByRole("tab", { name: "Languages" }));
    await user.click(screen.getByRole("checkbox", { name: /Deutsch/ }));
    await user.click(screen.getByRole("button", { name: "Save language settings" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save language settings");
    expect(screen.getByRole("checkbox", { name: /Deutsch/ })).toBeChecked();
  });

  it("keeps viewer localization access read-only", async () => {
    const user = userEvent.setup();
    state.translations = [{
      translationKey: "product.title",
      resourceType: "field",
      status: "translated",
      sourceText: "Product",
      translatedText: "Ürün",
      origin: "manual",
    }];
    render(<ProjectLocalizationSection project={project} readOnly />);
    expect(screen.getByRole("textbox", { name: "Translation for Product" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Regenerate missing / outdated" })).toBeDisabled();
    await user.click(screen.getByRole("tab", { name: "Languages" }));
    expect(screen.getByLabelText("Source language")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save language settings" })).not.toBeInTheDocument();
  });
});

it('retires translation drafts when the selected project changes',()=>{
 state.translations=[{translationKey:'title',resourceType:'field',status:'translated',sourceText:'Title',translatedText:'First project',origin:'manual'}];
 const mounted=render(<ProjectLocalizationSection project={project} />);
 fireEvent.change(screen.getByLabelText('Translation for Title'),{target:{value:'Old project draft'}});
 state.translations=[{...state.translations[0],translatedText:'Second project'}];
 mounted.rerender(<ProjectLocalizationSection project={{...project,id:'second-project'}} />);
 expect(screen.getByLabelText('Translation for Title')).toHaveValue('Second project');
});

it('does not restore an old project context when a delayed settings save resolves after switching',async()=>{
 let finish!:(value:unknown)=>void;state.save.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const mounted=render(<ProjectLocalizationSection project={project} />);
 await userEvent.click(screen.getByRole('tab',{name:'Languages'}));await userEvent.click(screen.getByRole('button',{name:'Save language settings'}));
 const next={...project,id:'new-project'};localStorage.setItem('currentProject',JSON.stringify(next));mounted.rerender(<ProjectLocalizationSection project={next} />);
 await act(async()=>{finish({});});
 expect(JSON.parse(localStorage.getItem('currentProject') || '{}').id).toBe('new-project');
});
