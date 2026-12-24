import { Menu, Notice, TFolder } from "obsidian";
import type { App } from "obsidian";
import { queryAll, workspaceDocuments } from "../lib/documents";
import type CurrentViewSettingsPlugin from "../main";
import type { ViewMode } from "../lib/view-mode";
import { VALID_MODES } from "../lib/view-mode";
import { switchLeavesToMode } from "../lib/leaf-handler";
import { normalizePath } from "../config/settings";
import { resolveLockModeForPath, resolveFileLockState, resolveFolderLockState } from "../lib/rules";
import { placeLockBadge, renderLockBadge } from "./lock-badge";

export type LockTarget = "file" | "folder";

const removeFilePattern = (plugin: CurrentViewSettingsPlugin, normalizedPath: string) => {
  plugin.settings.filePatterns = plugin.settings.filePatterns.filter(
    (r) => normalizePath(r.pattern) !== normalizedPath
  );
};

const removeFolderRule = (plugin: CurrentViewSettingsPlugin, normalizedPath: string) => {
  plugin.settings.folderRules = plugin.settings.folderRules.filter(
    (r) => normalizePath(r.path) !== normalizedPath
  );
};

export const addLockMenuItems = (
  menu: Menu,
  path: string,
  target: LockTarget,
  plugin: CurrentViewSettingsPlugin
) => {
  const state = target === "file"
    ? resolveFileLockState(plugin.settings, path)
    : resolveFolderLockState(plugin.settings, path);
  const existing = resolveLockModeForPath(plugin.app, plugin.settings, path);

  const addLockOptions = (hiddenModes: ViewMode[] = []) => {
    VALID_MODES
      .filter((mode) => existing !== mode)
      .filter((mode) => !hiddenModes.includes(mode))
      .filter((mode) => mode !== "source")
      .forEach((mode) => {
        menu.addItem((item) => {
          item
            .setTitle(`Lock ${mode.charAt(0).toUpperCase() + mode.slice(1)}`)
            .setIcon("lock")
            .onClick(async () => {
              await setLock(plugin, target, path, mode);
            });
        });
      });
  };

  const addUnlockOption = (title: string, icon: string) => {
    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle(title)
        .setIcon(icon)
        .onClick(async () => {
          await removeLock(plugin, target, path);
        })
    );
  };

  switch (state.kind) {
    case "none":
      addLockOptions();
      break;
    case "inherited":
      if (state.mode === "readonly" && target === "file") {
        addLockOptions(["live"]);
        addUnlockOption("Unlock for Editing", "unlock");
      } else if (target === "folder") {
        addLockOptions();
        addUnlockOption("Unlock", "unlock");
      } else {
        addLockOptions();
      }
      break;
    case "overriding-readonly":
      addLockOptions();
      addUnlockOption("Revert to Folder", "lock");
      break;
    case "explicit":
      addLockOptions();
      addUnlockOption("Unlock", "unlock");
      break;
    case "unlocked-from-parent":
      addLockOptions();
      addUnlockOption("Revert to Parent", "lock");
      break;
  }
};

export const setLock = async (
  plugin: CurrentViewSettingsPlugin,
  target: LockTarget,
  path: string,
  mode: ViewMode
) => {
  const normalizedPath = normalizePath(path);
  if (target === "file") {
    removeFilePattern(plugin, normalizedPath);
    plugin.settings.filePatterns.push({ pattern: normalizedPath, mode });
  } else {
    removeFolderRule(plugin, normalizedPath);
    plugin.settings.folderRules.push({ path: normalizedPath, mode });
  }
  await plugin.saveSettings();
  plugin.refreshAllDecorations();
  if (plugin.settings.showLockNotifications) {
    new Notice(`${target === "file" ? "File" : "Folder"} locked to ${mode}`);
  }
};

export const removeLock = async (
  plugin: CurrentViewSettingsPlugin,
  target: LockTarget,
  path: string,
  opts: { silent?: boolean } = {}
) => {
  const normalizedPath = normalizePath(path);
  let noticeMsg = `${target === "file" ? "File" : "Folder"} unlocked`;
  // Mode the open note(s) should land in after the settings change, or null to
  // leave the current view mode untouched. Applied uniformly below.
  let leafMode: ViewMode | null = null;

  if (target === "file") {
    const state = resolveFileLockState(plugin.settings, path);
    switch (state.kind) {
      case "overriding-readonly":
        removeFilePattern(plugin, normalizedPath);
        noticeMsg = "Reverted to folder rule";
        leafMode = "readonly";
        break;
      case "explicit":
        removeFilePattern(plugin, normalizedPath);
        if (state.mode === "readonly") leafMode = "live";
        break;
      case "inherited":
        if (state.mode === "readonly") {
          plugin.settings.filePatterns.push({ pattern: normalizedPath, mode: "live" });
          noticeMsg = "Unlocked for editing";
          leafMode = "live";
        }
        break;
      default:
        break;
    }
  } else {
    const folderState = resolveFolderLockState(plugin.settings, path);
    switch (folderState.kind) {
      case "inherited":
        removeFolderRule(plugin, normalizedPath);
        plugin.settings.folderRules.push({ path: normalizedPath, mode: "default" });
        noticeMsg = "Folder unlocked from parent rule";
        break;
      case "unlocked-from-parent":
        removeFolderRule(plugin, normalizedPath);
        noticeMsg = "Reverted to parent folder rule";
        break;
      default:
        removeFolderRule(plugin, normalizedPath);
        break;
    }
  }
  await plugin.saveSettings();
  if (leafMode) await switchLeavesToMode(plugin.app, normalizedPath, leafMode);
  plugin.refreshAllDecorations();
  if (!opts.silent && plugin.settings.showLockNotifications) {
    new Notice(noticeMsg);
  }
};

export const decorateFileExplorer = (plugin: CurrentViewSettingsPlugin) => {
  try {
    const leaves = plugin.app.workspace.getLeavesOfType("file-explorer");
    leaves.forEach((leaf) => {
      const view: any = leaf.view;
      const items: Record<string, any> | undefined = view?.fileItems;
      if (!items) return;

      Object.entries(items).forEach(([path, item]) => {
        const targetEl = getRowElement(item);
        if (!targetEl) return;
        const existing = targetEl.querySelector(":scope > .current-view-lock") as HTMLElement | null;
        const mode = resolveLockModeForPath(plugin.app, plugin.settings, path);

        if (!plugin.settings.showExplorerIcons) {
          if (existing) existing.remove();
          return;
        }

        const badge: HTMLElement = existing || targetEl.ownerDocument.createElement("span");
        badge.className = "current-view-lock";

        const target = plugin.app.vault.getAbstractFileByPath(path) instanceof TFolder ? "folder" : "file";
        if (renderLockBadge(plugin.settings, badge, path, mode, target)) {
          if (!existing) {
            placeLockBadge(targetEl, badge);
          }
        } else if (existing) {
          existing.remove();
        }
      });
    });
  } catch {
    // DOM structure may have changed; silently skip decoration
  }
};

// The row (`.tree-item-self`) that holds the name box; the badge goes after
// that box, where Obsidian itself puts the file extension tag.
const getRowElement = (item: any): HTMLElement | null => {
  if (item?.selfEl) return item.selfEl;
  const titleEl = getTitleElement(item);
  return titleEl?.closest?.(".tree-item-self") || titleEl;
};

const getTitleElement = (item: any): HTMLElement | null => {
  if (item?.titleInnerEl) return item.titleInnerEl;
  if (item?.titleEl) return item.titleEl;
  const selfEl = item?.selfEl;
  if (!selfEl?.querySelector) return null;
  return selfEl.querySelector(".nav-file-title-content")
    || selfEl.querySelector(".nav-folder-title-content")
    || selfEl.querySelector(".nav-file-title")
    || selfEl.querySelector(".nav-folder-title")
    || null;
};

export const clearDecorations = (app: App) => {
  queryAll(workspaceDocuments(app), ".current-view-lock").forEach((el) => el.remove());
};
