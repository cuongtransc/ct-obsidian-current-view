import {
  WorkspaceLeaf,
  Plugin,
  MarkdownView,
  TFile,
  TFolder,
  debounce,
  ViewState,
  Menu,
  Notice,
} from "obsidian";
import {
  CurrentViewSettings,
  DEFAULT_SETTINGS,
  migrateFolderRules,
  migrateFileLocks,
  migrateEncodedModes,
  migrateFrontmatterKey,
  normalizePath,
} from "./config/settings";
import { resolveForView } from "./lib/rules";
import { applyViewMode, resolveLeafMode, resetOpenedNotes, resetViewsToDefault } from "./lib/leaf-handler";
import { installReadonlyGuards, uninstallReadonlyGuards } from "./lib/readonly-guard";
import { addLockMenuItems, decorateFileExplorer, clearDecorations, LockTarget } from "./ui/context-menu";
import { initNotebookNavigatorIntegration, destroyNotebookNavigatorIntegration, decorateNotebookNavigator } from "./ui/notebook-navigator";
import { refreshHeaderActions, clearHeaderActions } from "./ui/view-header-action";
import { CurrentViewSettingsTab } from "./ui/settings-tab";
import { handleTabDedup } from "./lib/tab-dedup";
import { registerBadgeDiagnostics } from "./ui/diagnostics";

type MarkdownViewState = {
  mode: "preview" | "source";
  source: boolean;
};

export default class CurrentViewSettingsPlugin extends Plugin {
  settings: CurrentViewSettings;
  openedFiles: Set<string>;
  recentlyCreatedFiles: Set<string>;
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

    this.registerActiveLeafHandler();
    this.registerContextMenus();
    this.registerDecorationRefresh();
    this.registerReadonlyGuard();
    this.registerRenameTracking();

    installReadonlyGuards(this);
    initNotebookNavigatorIntegration(this);
    registerBadgeDiagnostics(this);
  }

  async loadSettings() {
    const raw = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, raw);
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
    uninstallReadonlyGuards(this);
    clearDecorations(this.app);
    clearHeaderActions(this.app);
    destroyNotebookNavigatorIntegration();
    resetViewsToDefault(this);
    this.openedFiles = new Set();
  }

  refreshAllDecorations() {
    decorateFileExplorer(this);
    decorateNotebookNavigator(this);
    refreshHeaderActions(this);
  }

  private registerActiveLeafHandler() {
    const handleActiveLeafChange = async (leaf: WorkspaceLeaf) => {
      const view = leaf.view instanceof MarkdownView ? leaf.view : null;

      if (!view) {
        if (this.settings.ignoreAlreadyOpen) {
          this.openedFiles = resetOpenedNotes(this.app);
        }
        return;
      }

      const result = resolveLeafMode(
        this.app,
        this.settings,
        view,
        this.recentlyCreatedFiles,
        this.openedFiles
      );

      if (result.action === "apply") {
        if (view.file) this.recentlyCreatedFiles.delete(view.file.path);

        const rawState = leaf.getViewState();
        const typedState = rawState as ViewState & { state: MarkdownViewState };
        if (!typedState.state) {
          typedState.state = {
            mode: view.getMode() === "preview" ? "preview" : "source",
            source: view.getMode() !== "preview",
          };
        }

        await applyViewMode(typedState, result.mode, leaf);

        if (result.mode === "readonly" && view.file) {
          this.readonlyApplied.set(leaf, view.file.path);
        }
      }

      if (result.resetOpenedFiles) {
        this.openedFiles = resetOpenedNotes(this.app);
      }

      refreshHeaderActions(this);
    };

    const viewModeHandler = this.settings.debounceTimeout === 0
      ? handleActiveLeafChange
      : debounce(handleActiveLeafChange, this.settings.debounceTimeout);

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
  }

  private registerContextMenus() {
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
  }

  private registerDecorationRefresh() {
    const refreshDecorations = () => this.refreshAllDecorations();
    this.registerEvent(this.app.workspace.on("layout-change", refreshDecorations));
    refreshDecorations();
  }

  private registerReadonlyGuard() {
    const enforceReadonlyGuard = () => {
      const leaf = this.app.workspace.activeLeaf;
      if (!leaf) return;
      const view = leaf.view instanceof MarkdownView ? leaf.view : null;
      if (!view || !view.file) return;
      if (view.getMode() === "preview") return;
      if (this.recentlyCreatedFiles.has(view.file.path)) return;

      const { mode: resolvedMode } = resolveForView(this.app, this.settings, view.file);
      if (resolvedMode !== "readonly") return;

      const filePath = view.file.path;
      if (this.readonlyApplied.get(leaf) !== filePath) {
        this.readonlyApplied.set(leaf, filePath);
        return;
      }

      const rawState = leaf.getViewState();
      const typedState = rawState as ViewState & { state: MarkdownViewState };
      if (!typedState.state) {
        typedState.state = { mode: "preview", source: false };
      }
      applyViewMode(typedState, "readonly", leaf);
      new Notice("This file is locked as read-only");
    };
    this.registerEvent(this.app.workspace.on("layout-change", enforceReadonlyGuard));
  }

  private registerRenameTracking() {
    const refreshDecorations = () => this.refreshAllDecorations();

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
  }
}
