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
import { fileBadgeHost, placeFolderBadge, placeLockBadge, renderLockBadge } from "./lock-badge";
import type { LockBadgeTarget } from "./lock-badge";
import { queryAll, workspaceDocuments } from "../lib/documents";
import type { NotebookNavigatorAPI, MenuExtensionDispose } from "../types/notebook-navigator";

// One observer per document that holds a view: the sidebar on iOS and a
// pop-out window on desktop are documents of their own.
const observers = new Map<Document, MutationObserver>();
let fileMenuDispose: MenuExtensionDispose | null = null;
let folderMenuDispose: MenuExtensionDispose | null = null;
let decorateTimeout: ReturnType<typeof setTimeout> | null = null;

/** What the decorator did, for the diagnostics command. Holds no vault data. */
export const decorationStats = {
  runs: 0,
  mutations: 0,
  lastRunAt: 0,
  lastError: null as string | null,
  /** The last runs that saw rows, and what was left of their badges later. */
  history: [] as string[],
};

let surviveTimeout: ReturnType<typeof setTimeout> | null = null;

const describe = (el: Element | null | undefined): string => {
  if (!el) return "none";
  const r = el.getBoundingClientRect();
  const s = (el.ownerDocument.defaultView ?? window).getComputedStyle(el);
  return `${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.left)},${Math.round(r.top)} display=${s.display} visibility=${s.visibility} opacity=${s.opacity}`;
};

const snapshot = (plugin: CurrentViewSettingsPlugin, label: string): string => {
  const documents = workspaceDocuments(plugin.app);
  const folders = queryAll(documents, ".nn-folder");
  let withPath = 0, inVault = 0, locked = 0;
  folders.forEach((row) => {
    const path = row.getAttribute("data-path");
    if (!path) return;
    withPath += 1;
    if (plugin.app.vault.getAbstractFileByPath(path)) inVault += 1;
    if (resolveLockModeForPath(plugin.app, plugin.settings, path)) locked += 1;
  });
  const files = queryAll(documents, ".nn-file");
  const badges = queryAll(documents, ".current-view-lock-nn");
  const host = folders[0]?.querySelector(".nn-navitem-content");
  const children = host
    ? Array.from(host.children).map((c) => c.className.toString().split(" ")[0] || c.tagName).join(" ")
    : "none";
  const badge = badges[0];
  return `${new Date().toISOString().slice(11, 23)} ${label} docs=${documents.length} folders=${folders.length} files=${files.length} badges=${badges.length} `
    + `folderPaths=${withPath} inVault=${inVault} locked=${locked} `
    + `row0=[${children}] badge0=${describe(badge)} svg0=${describe(badge?.querySelector("svg"))} `
    + `parent0=${badge?.parentElement?.className.toString().split(" ")[0] ?? "none"} connected=${badge?.isConnected ?? "none"}`;
};

const record = (line: string) => {
  decorationStats.history.push(line);
  if (decorationStats.history.length > 12) decorationStats.history.shift();
};

/** Note what a run left behind, and again shortly after: do the badges survive? */
const recordRun = (plugin: CurrentViewSettingsPlugin) => {
  if (queryAll(workspaceDocuments(plugin.app), ".nn-folder, .nn-file").length === 0) return;
  record(snapshot(plugin, "run"));
  if (surviveTimeout) return;
  surviveTimeout = setTimeout(() => {
    surviveTimeout = null;
    record(snapshot(plugin, "after-800ms"));
  }, 800);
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

  observers.forEach((observer) => observer.disconnect());
  const documents = [document, ...observers.keys()];
  observers.clear();

  if (surviveTimeout) {
    clearTimeout(surviveTimeout);
    surviveTimeout = null;
  }

  clearNotebookNavigatorDecorations(documents);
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

/** Observe every document that holds a view; drop the ones that are gone. */
const syncObservers = (plugin: CurrentViewSettingsPlugin, documents: Document[]) => {
  for (const [doc, observer] of observers) {
    if (documents.includes(doc)) continue;
    observer.disconnect();
    observers.delete(doc);
  }
  for (const doc of documents) {
    if (observers.has(doc) || !doc.body) continue;
    // The observer must come from the document's own window.
    const Observer = (doc.defaultView as (Window & typeof globalThis) | null)?.MutationObserver ?? MutationObserver;
    const observer = new Observer(() => {
      decorationStats.mutations += 1;
      if (decorateTimeout) clearTimeout(decorateTimeout);
      decorateTimeout = setTimeout(() => {
        decorateTimeout = null;
        decorateNotebookNavigator(plugin);
      }, 150);
    });
    observer.observe(doc.body, { childList: true, subtree: true });
    observers.set(doc, observer);
  }
};

const setupFileListObserver = (plugin: CurrentViewSettingsPlugin) => {
  decorateNotebookNavigator(plugin);
};

export const decorateNotebookNavigator = (plugin: CurrentViewSettingsPlugin) => {
  decorationStats.runs += 1;
  decorationStats.lastRunAt = Date.now();
  try {
    const documents = workspaceDocuments(plugin.app);
    syncObservers(plugin, documents);

    if (!plugin.settings.showExplorerIcons) {
      clearNotebookNavigatorDecorations(documents);
      return;
    }

    const fileItems = queryAll(documents, ".nn-file");
    fileItems.forEach((fileEl) => {
      const path = extractPathFromElement(fileEl as HTMLElement);
      if (!path) return;
      const resolvedPath = resolvePathInVault(plugin, path, "file");
      if (!resolvedPath) return;
      const mode = resolveLockModeForPath(plugin.app, plugin.settings, resolvedPath);
      // styles.css pins the badge to the right edge of the name box, or to
      // the corner of the thumbnail when the row has one.
      const hostEl = fileBadgeHost(fileEl);
      if (!hostEl) return;
      // A thumbnail can appear after the badge was drawn: drop the badge
      // left in the other host.
      fileEl.querySelectorAll(".current-view-lock-nn").forEach((badge) => {
        if (badge.parentElement !== hostEl) badge.remove();
      });
      applyBadge(plugin, hostEl, resolvedPath, mode, "file", "current-view-lock-nn");
    });

    const folderItems = queryAll(documents, ".nn-folder");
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
        "current-view-lock-nn"
      );
    });
    decorationStats.lastError = null;
    recordRun(plugin);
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
  className: string
) => {
  const existing = hostEl.querySelector(`:scope > .${className}`) as HTMLElement | null;
  // Created in the row's own document, which is not always the main one.
  const badge: HTMLElement = existing || hostEl.ownerDocument.createElement("span");
  if (!existing) badge.className = className;

  if (renderLockBadge(plugin.settings, badge, path, mode, target)) {
    if (target === "folder") {
      placeFolderBadge(hostEl, badge, badge.getAttribute("data-icon") ?? "");
    } else if (!existing) {
      placeLockBadge(hostEl, badge);
    }
  } else if (existing) {
    existing.remove();
  }
};

export const clearNotebookNavigatorDecorations = (documents: Document[] = [document]) => {
  queryAll(documents, ".current-view-lock-nn").forEach((el) => el.remove());
};
