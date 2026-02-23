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
import { viewModeToState } from "./lib/view-mode";
import {
  CurrentViewSettings,
  DEFAULT_SETTINGS,
  migrateFolderRules,
  migrateFileLocks,
  migrateEncodedModes,
  migrateFrontmatterKey,
} from "./config/settings";
import { resolveForView, isPathReadonly, isTreeReadonly, isEscapingReadonlyFolder } from "./lib/rules";
import { addLockMenuItems, decorateFileExplorer, clearDecorations, LockTarget } from "./ui/context-menu";
import { initNotebookNavigatorIntegration, destroyNotebookNavigatorIntegration, decorateNotebookNavigator } from "./ui/notebook-navigator";
import { normalizePath } from "./config/settings";
import { CurrentViewSettingsTab } from "./ui/settings-tab";
import { handleTabDedup } from "./lib/tab-dedup";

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
  private _originalRenameFile: ((file: TAbstractFile, newPath: string) => Promise<void>) | null = null;
  private readonlyApplied = new WeakMap<WorkspaceLeaf, string>();

  async onload() {
    await this.loadSettings();
    await migrateFolderRules(this.app, this.settings, () => this.saveSettings());
    await migrateFileLocks(this.settings, () => this.saveSettings());
    await migrateEncodedModes(this.settings, () => this.saveSettings());
    await migrateFrontmatterKey(this.settings, () => this.saveSettings());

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

      const rawState = leaf.getViewState();
      const typedState = rawState as ViewState & { state: MarkdownViewState };
      if (!typedState.state) {
        typedState.state = {
          mode: view.getMode() === "preview" ? "preview" : "source",
          source: view.getMode() !== "preview",
        };
      }

      if (view.file && this.recentlyCreatedFiles.delete(view.file.path)) {
        await applyViewMode(typedState, "live", leaf);
        if (true == this.settings.ignoreAlreadyOpen) {
          this.openedFiles = resetOpenedNotes(this.app);
        }
        return;
      }

      const { mode: resolvedMode, source } = resolveForView(this.app, this.settings, view.file);

      if (resolvedMode) {
        await applyViewMode(typedState, resolvedMode, leaf);
        if (resolvedMode === "readonly" && view.file) {
          this.readonlyApplied.set(leaf, view.file.path);
        }
        if (source === "frontmatter" && true == this.settings.ignoreAlreadyOpen) {
          this.openedFiles = resetOpenedNotes(this.app);
        }
        return;
      }

      if (!this.settings.ignoreForceViewAll) {
        if (this.settings.defaultMode !== "obsidian-default") {
          await applyViewMode(typedState, this.settings.defaultMode, leaf);
        } else {
          // @ts-ignore
          const defaultViewMode = this.app.vault.getConfig("defaultViewMode") || "source";
          // @ts-ignore
          const livePreviewConfig = this.app.vault.getConfig("livePreview");
          const defaultEditingModeIsLivePreview = livePreviewConfig === undefined ? true : livePreviewConfig;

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
        }

        this.openedFiles = resetOpenedNotes(this.app);
      }
    };

    const viewModeHandler = this.settings.debounceTimeout === 0
      ? readViewModeFromFrontmatterAndToggle
      : debounce(readViewModeFromFrontmatterAndToggle, this.settings.debounceTimeout);

    this.registerEvent(
      this.app.workspace.on(
        "active-leaf-change",
        (leaf: WorkspaceLeaf) => {
          if (this.settings.deduplicateTabs && leaf) {
            const deduped = handleTabDedup(
              leaf,
              (type) => this.app.workspace.getLeavesOfType(type),
              (l, opts) => this.app.workspace.setActiveLeaf(l, opts)
            );
            if (deduped) return;
          }
          viewModeHandler(leaf);
        }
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

        // Skip guard for recently created files so they stay in Live Preview
        if (this.recentlyCreatedFiles.has(view.file.path)) return;

        const { mode: resolvedMode } = resolveForView(this.app, this.settings, view.file);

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
          const filePath = view.file.path;
          if (this.readonlyApplied.get(leaf) === filePath) {
            new Notice("This file is locked as read-only");
          }
          this.readonlyApplied.set(leaf, filePath);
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
      if (!this.settings.preventReadonlyModification) return false;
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

    // Guard: prevent moving files/folders out of readonly-locked folders
    // Patch FileManager.renameFile — handles drag-and-drop and rename dialog moves
    if (typeof fm.renameFile === "function") {
      this._originalRenameFile = fm.renameFile.bind(fm);
      const origRenameFile = this._originalRenameFile!;
      fm.renameFile = async (file: TAbstractFile, newPath: string) => {
        if (
          this.settings.preventReadonlyModification &&
          isEscapingReadonlyFolder(this.settings, file.path, newPath)
        ) {
          new Notice("Cannot move: item is inside a read-only folder");
          return;
        }
        return origRenameFile(file, newPath);
      };
    }

    // Initialize Notebook Navigator integration (if installed)
    initNotebookNavigatorIntegration(this);
  }

  async loadSettings() {
    const raw = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, raw);
    // Migrate preventReadonlyDeletion → preventReadonlyModification
    if (raw && "preventReadonlyDeletion" in raw) {
      this.settings.preventReadonlyModification = raw.preventReadonlyDeletion;
      delete (this.settings as any).preventReadonlyDeletion;
      await this.saveSettings();
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  async onunload() {
    // @ts-ignore — restore internal FileManager methods
    const fm: any = this.app.fileManager;
    if (this._originalPromptForDeletion) fm.promptForDeletion = this._originalPromptForDeletion;
    if (this._originalTrashFile) fm.trashFile = this._originalTrashFile;
    if (this._originalRenameFile) fm.renameFile = this._originalRenameFile;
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

const applyViewMode = async (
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
