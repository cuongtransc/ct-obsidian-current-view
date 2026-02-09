import {
  WorkspaceLeaf,
  Plugin,
  MarkdownView,
  App,
  TAbstractFile,
  TFile,
  TFolder,
  debounce,
  ViewState,
  Menu,
  Notice,
} from "obsidian";
import { resolveViewModeDecision } from "./lib/view-mode";
import {
  CurrentViewSettings,
  DEFAULT_SETTINGS,
  migrateFolderRules,
  migrateFileLocks,
} from "./config/settings";
import { collectMatchedRules, isPathReadonly, isTreeReadonly } from "./lib/rules";
import { addLockMenuItems, decorateFileExplorer, clearDecorations, LockTarget } from "./ui/context-menu";
import { initNotebookNavigatorIntegration, destroyNotebookNavigatorIntegration, decorateNotebookNavigator } from "./ui/notebook-navigator";
import { normalizePath, isPathWithin } from "./config/settings";
import { CurrentViewSettingsTab } from "./ui/settings-tab";

type MarkdownViewState = {
  mode: "preview" | "source";
  source: boolean;
};

export default class CurrentViewSettingsPlugin extends Plugin {
  settings: CurrentViewSettings;
  openedFiles: Set<string>;
  recentlyCreatedFiles: Set<string>;
  private _originalTrash!: (file: TAbstractFile, system: boolean) => Promise<void>;
  private _originalDelete!: (file: TAbstractFile, force?: boolean) => Promise<void>;
  private _originalPromptForDeletion: ((file: TAbstractFile) => Promise<void>) | null = null;
  private _originalTrashFile: ((file: TAbstractFile) => Promise<void>) | null = null;

  async onload() {
    await this.loadSettings();
    await migrateFolderRules(this.app, this.settings, () => this.saveSettings());
    await migrateFileLocks(this.settings, () => this.saveSettings());

    this.addSettingTab(new CurrentViewSettingsTab(this.app, this));

    this.openedFiles = resetOpenedNotes(this.app);
    this.recentlyCreatedFiles = new Set();

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        if (file instanceof TFile) {
          this.recentlyCreatedFiles.add(file.path);
        }
      })
    );

    const readViewModeFromFrontmatterAndToggle = async (leaf: WorkspaceLeaf) => {
      let view = leaf.view instanceof MarkdownView ? leaf.view : null;

      if (null === view) {
        if (true == this.settings.ignoreAlreadyOpen) {
          this.openedFiles = resetOpenedNotes(this.app);
        }
        return;
      }

      if (
        true == this.settings.ignoreAlreadyOpen &&
        view.file !== null &&
        alreadyOpen(view.file, this.openedFiles)
      ) {
        this.openedFiles = resetOpenedNotes(this.app);
        return;
      }

      const matchedRuleModes = collectMatchedRules(
        this.app,
        this.settings,
        view.file,
        (pattern) => {
          if (!view.file) return false;
          try {
            return view.file.basename.match(pattern) !== null;
          } catch {
            return false;
          }
        }
      );

      const rawState = leaf.getViewState();
      const typedState = rawState as ViewState & { state: MarkdownViewState };
      if (!typedState.state) {
        typedState.state = {
          mode: view.getMode() === "preview" ? "preview" : "source",
          source: view.getMode() !== "preview",
        };
      }

      if (view.file && this.recentlyCreatedFiles.delete(view.file.path)) {
        await applyViewMode(typedState, "live", view, leaf);
        if (true == this.settings.ignoreAlreadyOpen) {
          this.openedFiles = resetOpenedNotes(this.app);
        }
        return;
      }

      const fileCache = view.file ? this.app.metadataCache.getFileCache(view.file) : null;
      const rawFrontmatterValue = fileCache?.frontmatter?.[this.settings.customFrontmatterKey] ?? null;

      const { mode: resolvedMode, source } = resolveViewModeDecision({
        matchedRuleModes,
        frontmatterValue: rawFrontmatterValue,
        customFrontmatterKey: this.settings.customFrontmatterKey,
      });

      if (resolvedMode) {
        await applyViewMode(typedState, resolvedMode, view, leaf);
        if (source === "frontmatter" && true == this.settings.ignoreAlreadyOpen) {
          this.openedFiles = resetOpenedNotes(this.app);
        }
        return;
      }

      // @ts-ignore
      const defaultViewMode = this.app.vault.getConfig("defaultViewMode") || "source";
      // @ts-ignore
      const livePreviewConfig = this.app.vault.getConfig("livePreview");
      const defaultEditingModeIsLivePreview = livePreviewConfig === undefined ? true : livePreviewConfig;

      if (!this.settings.ignoreForceViewAll) {
        if (typedState.state) {
          if (view.getMode() !== defaultViewMode) {
            typedState.state.mode = defaultViewMode;
          }

          typedState.state.source = defaultEditingModeIsLivePreview ? false : true;
        }

        try {
          await leaf.setViewState(typedState);
        } catch {
          // Leaf may have been closed during async operation
        }

        this.openedFiles = resetOpenedNotes(this.app);
      }
    };

    const applyViewMode = async (
      viewState: ViewState & { state: MarkdownViewState },
      value: string,
      view: MarkdownView,
      leaf: WorkspaceLeaf
    ) => {
      if (value === "reading" || value === "readonly") {
        viewState.state.mode = "preview";
        viewState.state.source = false;
      } else if (value === "source") {
        viewState.state.mode = "source";
        viewState.state.source = true;
      } else if (value === "live") {
        viewState.state.mode = "source";
        viewState.state.source = false;
      }
      try {
        await leaf.setViewState(viewState);
      } catch {
        // Leaf may have been closed during async operation
      }
    };

    this.registerEvent(
      this.app.workspace.on(
        "active-leaf-change",
        this.settings.debounceTimeout === 0
          ? readViewModeFromFrontmatterAndToggle
          : debounce(readViewModeFromFrontmatterAndToggle, this.settings.debounceTimeout)
      )
    );

    this.registerEvent(
      this.app.workspace.on("file-menu" as any, (menu: Menu, file: TFile | TFolder) => {
        const target: LockTarget = file instanceof TFolder ? "folder" : "file";
        addLockMenuItems(menu, file.path, target, this);
      })
    );

    this.registerEvent(
      this.app.workspace.on("folder-menu" as any, (menu: Menu, folder: TFolder) => {
        addLockMenuItems(menu, folder.path, "folder", this);
      })
    );

    const refreshDecorations = () => {
      decorateFileExplorer(this);
      decorateNotebookNavigator(this);
    };
    this.registerEvent(this.app.workspace.on("layout-change", refreshDecorations));

    // Guard: revert to reading mode if a readonly-locked file is switched to an editable mode
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        const leaf = this.app.workspace.activeLeaf;
        if (!leaf) return;
        const view = leaf.view instanceof MarkdownView ? leaf.view : null;
        if (!view || !view.file) return;
        if (view.getMode() === "preview") return;

        const matchedRuleModes = collectMatchedRules(
          this.app,
          this.settings,
          view.file,
          (pattern) => {
            if (!view.file) return false;
            try {
              return view.file.basename.match(pattern) !== null;
            } catch {
              return false;
            }
          }
        );

        const fileCache = view.file ? this.app.metadataCache.getFileCache(view.file) : null;
        const rawFrontmatterValue = fileCache?.frontmatter?.[this.settings.customFrontmatterKey] ?? null;

        const { mode: resolvedMode } = resolveViewModeDecision({
          matchedRuleModes,
          frontmatterValue: rawFrontmatterValue,
          customFrontmatterKey: this.settings.customFrontmatterKey,
        });

        if (resolvedMode === "readonly") {
          const state = leaf.getViewState();
          if (state.state) {
            state.state.mode = "preview";
            state.state.source = false;
          }
          try {
            leaf.setViewState(state);
          } catch {
            // Leaf may have been closed
          }
          new Notice("This file is locked as read-only");
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", async (file, oldPath) => {
        const normalizedOld = normalizePath(oldPath);
        const normalizedNew = normalizePath(file.path);
        let changed = false;
        this.settings.folderRules = this.settings.folderRules.map((r) => {
          if (normalizePath(r.path) === normalizedOld) {
            changed = true;
            return { ...r, path: normalizedNew };
          }
          return r;
        });
        this.settings.filePatterns = this.settings.filePatterns.map((r) => {
          if (normalizePath(r.pattern) === normalizedOld) {
            changed = true;
            return { ...r, pattern: normalizedNew };
          }
          return r;
        });
        if (changed) {
          await this.saveSettings();
          refreshDecorations();
        }
      })
    );

    refreshDecorations();

    // Guard: prevent deletion of readonly-locked files/folders
    // Patch at multiple levels to cover all deletion code paths:
    // 1. FileManager.promptForDeletion — UI-initiated delete (shows confirmation dialog)
    // 2. FileManager.trashFile — silent trash (available since Obsidian 1.6.6)
    // 3. Vault.trash / Vault.delete — low-level API calls
    const readonlyDeleteGuard = (file: TAbstractFile): boolean => {
      if (!this.settings.preventReadonlyDeletion) return false;
      if (!isTreeReadonly(this.app, this.settings, file)) return false;
      const msg = file instanceof TFolder && !isPathReadonly(this.app, this.settings, file.path)
        ? "Cannot delete: folder contains read-only locked items"
        : "Cannot delete: item is read-only locked";
      new Notice(msg);
      return true;
    };

    // @ts-ignore — promptForDeletion is an internal Obsidian API (since 0.15.0)
    const fm = this.app.fileManager;
    if (typeof fm.promptForDeletion === "function") {
      this._originalPromptForDeletion = fm.promptForDeletion.bind(fm);
      const origPrompt = this._originalPromptForDeletion!;
      fm.promptForDeletion = async (file: TAbstractFile) => {
        if (readonlyDeleteGuard(file)) return;
        return origPrompt(file);
      };
    }

    if (typeof fm.trashFile === "function") {
      this._originalTrashFile = fm.trashFile.bind(fm);
      const origTrashFile = this._originalTrashFile!;
      fm.trashFile = async (file: TAbstractFile) => {
        if (readonlyDeleteGuard(file)) return;
        return origTrashFile(file);
      };
    }

    this._originalTrash = this.app.vault.trash.bind(this.app.vault);
    this._originalDelete = this.app.vault.delete.bind(this.app.vault);
    const originalTrash = this._originalTrash;
    const originalDelete = this._originalDelete;

    this.app.vault.trash = async (file: TAbstractFile, system: boolean) => {
      if (readonlyDeleteGuard(file)) return;
      return originalTrash(file, system);
    };

    this.app.vault.delete = async (file: TAbstractFile, force?: boolean) => {
      if (readonlyDeleteGuard(file)) return;
      return originalDelete(file, force);
    };

    // Initialize Notebook Navigator integration (if installed)
    initNotebookNavigatorIntegration(this);
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  async onunload() {
    // @ts-ignore — restore internal FileManager methods
    const fm: any = this.app.fileManager;
    if (this._originalPromptForDeletion) fm.promptForDeletion = this._originalPromptForDeletion;
    if (this._originalTrashFile) fm.trashFile = this._originalTrashFile;
    this.app.vault.trash = this._originalTrash;
    this.app.vault.delete = this._originalDelete;
    clearDecorations();
    destroyNotebookNavigatorIntegration();
    resetViewsToDefault(this);
    this.openedFiles = new Set();
  }
}

function alreadyOpen(currFile: TFile, openedFiles: Set<string>): boolean {
  return currFile != null && openedFiles.has(currFile.basename);
}

function resetOpenedNotes(app: App): Set<string> {
  const openedFiles = new Set<string>();
  app.workspace.iterateAllLeaves((leaf) => {
    if (leaf.view instanceof MarkdownView && leaf.view.file?.basename !== undefined) {
      openedFiles.add(leaf.view.file.basename);
    }
  });
  return openedFiles;
}

const resetViewsToDefault = (plugin: CurrentViewSettingsPlugin) => {
  const leaves = plugin.app.workspace.getLeavesOfType("markdown");
  leaves.forEach((leaf) => {
    const view = leaf.view instanceof MarkdownView ? (leaf.view as MarkdownView) : null;
    if (!view) return;
    const state = leaf.getViewState();
    if (!state.state) return;
    // @ts-ignore
    const defaultViewMode = plugin.app.vault.getConfig("defaultViewMode") || "source";
    // @ts-ignore
    const livePreviewConfig = plugin.app.vault.getConfig("livePreview");
    const defaultEditingModeIsLivePreview = livePreviewConfig === undefined ? true : livePreviewConfig;
    state.state.mode = defaultViewMode;
    state.state.source = defaultEditingModeIsLivePreview ? false : true;
    try {
      leaf.setViewState(state);
    } catch {
      // Leaf may have been closed during unload
    }
  });
};
