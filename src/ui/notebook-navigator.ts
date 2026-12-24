/**
 * Notebook Navigator Integration
 *
 * This module provides compatibility with the Notebook Navigator plugin:
 * - Uses the official Notebook Navigator API (v1.2.0+) for context menu items
 * - Uses MutationObserver for file icon decorations (since no API exists for that yet)
 *
 * The menu API provides a clean, reliable way to add lock/unlock menu items
 * without DOM hacking.
 */

import type CurrentViewSettingsPlugin from "../main";
import { VALID_MODES } from "../lib/view-mode";
import { resolveLockModeForPath, resolveFolderLockState } from "../lib/rules";
import { setLock, removeLock, LockTarget } from "./context-menu";
import { placeLockBadge, renderLockBadge } from "./lock-badge";
import type { LockBadgeTarget } from "./lock-badge";
import type { NotebookNavigatorAPI, MenuExtensionDispose } from "../types/notebook-navigator";

let fileListObserver: MutationObserver | null = null;
let fileMenuDispose: MenuExtensionDispose | null = null;
let folderMenuDispose: MenuExtensionDispose | null = null;
let decorateTimeout: ReturnType<typeof setTimeout> | null = null;

/** What the decorator did, for the diagnostics command. Holds no vault data. */
export const decorationStats = {
  runs: 0,
  mutations: 0,
  lastRunAt: 0,
  lastError: null as string | null,
};

const getNotebookNavigatorAPI = (plugin: CurrentViewSettingsPlugin): NotebookNavigatorAPI | null => {
  // @ts-ignore - accessing plugin registry
  const api = plugin.app.plugins?.plugins?.['notebook-navigator']?.api as NotebookNavigatorAPI | undefined;
  return api ?? null;
};

export const initNotebookNavigatorIntegration = (plugin: CurrentViewSettingsPlugin) => {
  tryRegisterMenus(plugin);

  // Retry after delay in case Notebook Navigator loads after us
  setTimeout(() => {
    if (!fileMenuDispose && !folderMenuDispose) {
      tryRegisterMenus(plugin);
    }
  }, 1000);

  setupFileListObserver(plugin);
};

const tryRegisterMenus = (plugin: CurrentViewSettingsPlugin) => {
  const api = getNotebookNavigatorAPI(plugin);

  if (api?.menus) {
    fileMenuDispose = api.menus.registerFileMenu(({ addItem, file, selection }) => {
      if (selection.mode !== 'single') return;
      addLockMenuItemsToNotebookNavigator(addItem, file.path, "file", plugin);
    });

    folderMenuDispose = api.menus.registerFolderMenu(({ addItem, folder }) => {
      addLockMenuItemsToNotebookNavigator(addItem, folder.path, "folder", plugin);
    });
  }
};

export const destroyNotebookNavigatorIntegration = () => {
  fileMenuDispose?.();
  fileMenuDispose = null;
  folderMenuDispose?.();
  folderMenuDispose = null;

  if (decorateTimeout) {
    clearTimeout(decorateTimeout);
    decorateTimeout = null;
  }

  fileListObserver?.disconnect();
  fileListObserver = null;

  clearNotebookNavigatorDecorations();
};

const addLockMenuItemsToNotebookNavigator = (
  addItem: (cb: (item: import("obsidian").MenuItem) => void) => void,
  path: string,
  type: LockTarget,
  plugin: CurrentViewSettingsPlugin
) => {
  const existing = resolveLockModeForPath(plugin.app, plugin.settings, path);

  VALID_MODES.filter((mode) => existing !== mode)
    .filter((mode) => mode !== "source")
    .forEach((mode) => {
    addItem((item) => {
      item
        .setTitle(`Lock ${mode.charAt(0).toUpperCase() + mode.slice(1)}`)
        .setIcon("lock")
        .onClick(async () => {
          await setLock(plugin, type, path, mode);
          decorateNotebookNavigator(plugin);
        });
    });
  });

  if (type === "folder") {
    const folderState = resolveFolderLockState(plugin.settings, path);
    if (folderState.kind === "explicit" || folderState.kind === "inherited") {
      addItem((item) => {
        item
          .setTitle("Unlock")
          .setIcon("unlock")
          .onClick(async () => {
            await removeLock(plugin, type, path);
            decorateNotebookNavigator(plugin);
          });
      });
    } else if (folderState.kind === "unlocked-from-parent") {
      addItem((item) => {
        item
          .setTitle("Revert to Parent")
          .setIcon("lock")
          .onClick(async () => {
            await removeLock(plugin, type, path);
            decorateNotebookNavigator(plugin);
          });
      });
    }
  } else if (existing) {
    addItem((item) => {
      item
        .setTitle("Unlock")
        .setIcon("unlock")
        .onClick(async () => {
          await removeLock(plugin, type, path);
          decorateNotebookNavigator(plugin);
        });
    });
  }
};

const extractPathFromElement = (el: HTMLElement): string | null => {
  let dataPath = el.getAttribute("data-path");
  if (dataPath) return dataPath;

  const childWithPath = el.querySelector("[data-path]");
  if (childWithPath) {
    dataPath = childWithPath.getAttribute("data-path");
    if (dataPath) return dataPath;
  }

  const ariaLabel = el.getAttribute("aria-label");
  if (ariaLabel) return ariaLabel;

  return null;
};

const resolvePathInVault = (
  plugin: CurrentViewSettingsPlugin,
  path: string,
  type: LockTarget
): string | null => {
  const abstractFile = plugin.app.vault.getAbstractFileByPath(path);
  if (abstractFile) return abstractFile.path;

  if (type === "file") {
    const files = plugin.app.vault.getFiles();
    const match = files.find(
      (f) => f.basename === path || f.name === path || f.path === path
    );
    if (match) return match.path;
  }

  if (type === "folder") {
    const folders = plugin.app.vault.getAllFolders();
    const match = folders.find((f) => f.name === path || f.path === path);
    if (match) return match.path;
  }

  return null;
};

const setupFileListObserver = (plugin: CurrentViewSettingsPlugin) => {
  fileListObserver = new MutationObserver(() => {
    decorationStats.mutations += 1;
    if (decorateTimeout) clearTimeout(decorateTimeout);
    decorateTimeout = setTimeout(() => {
      decorateTimeout = null;
      decorateNotebookNavigator(plugin);
    }, 150);
  });

  fileListObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });

  decorateNotebookNavigator(plugin);
};

export const decorateNotebookNavigator = (plugin: CurrentViewSettingsPlugin) => {
  decorationStats.runs += 1;
  decorationStats.lastRunAt = Date.now();
  try {
    if (!plugin.settings.showExplorerIcons) {
      clearNotebookNavigatorDecorations();
      return;
    }

    const fileItems = document.querySelectorAll(".nn-file");
    fileItems.forEach((fileEl) => {
      const path = extractPathFromElement(fileEl as HTMLElement);
      if (!path) return;
      const resolvedPath = resolvePathInVault(plugin, path, "file");
      if (!resolvedPath) return;
      const mode = resolveLockModeForPath(plugin.app, plugin.settings, resolvedPath);
      // The badge stays inside the name box; styles.css pins it to the box's
      // right edge, in padding the name cannot flow into.
      const titleEl = fileEl.querySelector(".nn-file-name") as HTMLElement;
      if (!titleEl) return;
      applyBadge(plugin, titleEl, resolvedPath, mode, "file", "current-view-lock-nn");
    });

    const folderItems = document.querySelectorAll(".nn-folder");
    folderItems.forEach((folderEl) => {
      const path = extractPathFromElement(folderEl as HTMLElement);
      if (!path) return;
      const resolvedPath = resolvePathInVault(plugin, path, "folder");
      if (!resolvedPath) return;
      const mode = resolveLockModeForPath(plugin.app, plugin.settings, resolvedPath);
      const rowEl = folderEl.querySelector(".nn-navitem-content") as HTMLElement;
      if (!rowEl) return;
      applyBadge(
        plugin,
        rowEl,
        resolvedPath,
        mode,
        "folder",
        "current-view-lock-nn",
        rowEl.querySelector(":scope > .nn-navitem-count")
      );
    });
    decorationStats.lastError = null;
  } catch (error) {
    // DOM structure may have changed; skip decoration, keep the reason
    decorationStats.lastError = String((error as Error)?.message ?? error).slice(0, 300);
  }
};

const applyBadge = (
  plugin: CurrentViewSettingsPlugin,
  hostEl: HTMLElement,
  path: string,
  mode: string | null,
  target: LockBadgeTarget,
  className: string,
  before?: Element | null
) => {
  const existing = hostEl.querySelector(`:scope > .${className}`) as HTMLElement | null;
  const badge: HTMLElement = existing || document.createElement("span");
  badge.className = className;

  if (renderLockBadge(plugin.settings, badge, path, mode, target)) {
    if (!existing) {
      placeLockBadge(hostEl, badge, before);
    }
  } else if (existing) {
    existing.remove();
  }
};

export const clearNotebookNavigatorDecorations = () => {
  document.querySelectorAll(".current-view-lock-nn").forEach((el) => el.remove());
};
