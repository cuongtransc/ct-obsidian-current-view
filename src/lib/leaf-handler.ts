import { App, WorkspaceLeaf, MarkdownView, ViewState } from "obsidian";
import { viewModeToState, getObsidianDefaultAsViewMode } from "./view-mode";
import type { ModeSource } from "./view-mode";
import type { CurrentViewSettings } from "../config/settings";
import { resolveForView } from "./rules";

type MarkdownViewState = {
  mode: "preview" | "source";
  source: boolean;
};

export type LeafModeResult =
  | { action: "apply"; mode: string; source: ModeSource | null; resetOpenedFiles: boolean }
  | { action: "skip"; resetOpenedFiles: boolean };

export const applyViewMode = async (
  viewState: ViewState & { state: MarkdownViewState },
  value: string,
  leaf: WorkspaceLeaf
) => {
  const mapped = viewModeToState(value as any);
  viewState.state.mode = mapped.mode;
  viewState.state.source = mapped.source;
  try {
    await leaf.setViewState(viewState);
  } catch {
    // Leaf may have been closed during async operation
  }
};

export const resolveLeafMode = (
  app: App,
  settings: CurrentViewSettings,
  view: MarkdownView,
  recentlyCreatedFiles: Set<string>,
  openedFiles: Set<string>
): LeafModeResult => {
  if (
    settings.ignoreAlreadyOpen &&
    view.file !== null &&
    alreadyOpen(view.file, openedFiles)
  ) {
    return { action: "skip", resetOpenedFiles: true };
  }

  if (view.file && recentlyCreatedFiles.has(view.file.path) && view.file.stat.size === 0) {
    return { action: "apply", mode: "live", source: null, resetOpenedFiles: !!settings.ignoreAlreadyOpen };
  }

  const { mode: resolvedMode, source } = resolveForView(app, settings, view.file);
  if (resolvedMode) {
    return {
      action: "apply",
      mode: resolvedMode,
      source,
      resetOpenedFiles: source === "frontmatter" && !!settings.ignoreAlreadyOpen,
    };
  }

  if (settings.ignoreForceViewAll) {
    return { action: "skip", resetOpenedFiles: false };
  }

  const mode = settings.defaultMode !== "obsidian-default"
    ? settings.defaultMode
    : getObsidianDefaultAsViewMode(app);

  return { action: "apply", mode, source: null, resetOpenedFiles: true };
};

export const resetOpenedNotes = (app: App): Set<string> => {
  const openedFiles = new Set<string>();
  app.workspace.iterateAllLeaves((leaf) => {
    if (leaf.view instanceof MarkdownView && leaf.view.file?.basename !== undefined) {
      openedFiles.add(leaf.view.file.basename);
    }
  });
  return openedFiles;
};

export const resetViewsToDefault = (plugin: { app: App }) => {
  const defaultMode = getObsidianDefaultAsViewMode(plugin.app);
  const leaves = plugin.app.workspace.getLeavesOfType("markdown");
  leaves.forEach((leaf) => {
    const view = leaf.view instanceof MarkdownView ? (leaf.view as MarkdownView) : null;
    if (!view) return;
    const state = leaf.getViewState() as ViewState & { state: MarkdownViewState };
    if (!state.state) return;
    applyViewMode(state, defaultMode, leaf);
  });
};

function alreadyOpen(currFile: import("obsidian").TFile, openedFiles: Set<string>): boolean {
  return currFile != null && openedFiles.has(currFile.basename);
}
