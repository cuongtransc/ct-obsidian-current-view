import { Menu, Notice, TFolder, TFile, MarkdownView, setIcon } from "obsidian";
import type CurrentViewSettingsPlugin from "../main";
import type { ViewLockMode } from "../lib/rules";
import { normalizePath } from "../config/settings";
import { resolveLockModeForPath, isFileOverridingReadonlyFolder } from "../lib/rules";

export type LockTarget = "file" | "folder";

const VIEW_LOCKS: ViewLockMode[] = ["reading", "source", "live", "readonly"];

export const addLockMenuItems = (
  menu: Menu,
  path: string,
  target: LockTarget,
  plugin: CurrentViewSettingsPlugin
) => {
  const existing = resolveLockModeForPath(plugin.app, plugin.settings, path);
  const normalizedPath = normalizePath(path);
  const hasExplicitFileRule = target === "file" && plugin.settings.filePatterns.some(
    (r) => normalizePath(r.pattern) === normalizedPath
  );
  const inheritsReadonly = target === "file" && !hasExplicitFileRule
    && existing && existing.includes("readonly");

  // When inheriting readonly from folder, hide "Lock Live" (absorbed into "Unlock for Editing")
  const hiddenModes: string[] = [];
  if (inheritsReadonly) hiddenModes.push("live");

  VIEW_LOCKS
    .filter((mode) => !existing || !existing.includes(mode))
    .filter((mode) => !hiddenModes.includes(mode))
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

  if (existing) {
    menu.addSeparator();
    if (inheritsReadonly) {
      // File inherits readonly from folder — offer to unlock for editing
      menu.addItem((item) =>
        item
          .setTitle("Unlock for Editing")
          .setIcon("unlock")
          .onClick(async () => {
            await removeLock(plugin, target, path);
          })
      );
    } else if (target === "file" && hasExplicitFileRule
      && isFileOverridingReadonlyFolder(plugin.settings, path, plugin.settings.customFrontmatterKey)) {
      // File has an override inside a readonly folder — offer to revert
      menu.addItem((item) =>
        item
          .setTitle("Revert to Folder")
          .setIcon("lock")
          .onClick(async () => {
            await removeLock(plugin, target, path);
          })
      );
    } else {
      menu.addItem((item) =>
        item
          .setTitle("Unlock")
          .setIcon("unlock")
          .onClick(async () => {
            await removeLock(plugin, target, path);
          })
      );
    }
  }
};

export const setLock = async (
  plugin: CurrentViewSettingsPlugin,
  target: LockTarget,
  path: string,
  mode: ViewLockMode
) => {
  const normalizedPath = normalizePath(path);
  const modeValue = `${plugin.settings.customFrontmatterKey}: ${mode}`;
  if (target === "file") {
    plugin.settings.filePatterns = [
      ...plugin.settings.filePatterns.filter((r) => normalizePath(r.pattern) !== normalizedPath),
      { pattern: normalizedPath, mode: modeValue },
    ];
  } else {
    plugin.settings.folderRules = [
      ...plugin.settings.folderRules.filter((r) => normalizePath(r.path) !== normalizedPath),
      { path: normalizedPath, mode: modeValue },
    ];
  }
  await plugin.saveSettings();
  decorateFileExplorer(plugin);
  if (plugin.settings.showLockNotifications) {
    new Notice(`${target === "file" ? "File" : "Folder"} locked to ${mode}`);
  }
};

export const removeLock = async (
  plugin: CurrentViewSettingsPlugin,
  target: LockTarget,
  path: string
) => {
  const normalizedPath = normalizePath(path);
  let noticeMsg = `${target === "file" ? "File" : "Folder"} unlocked`;

  if (target === "file") {
    const hasExplicitFileRule = plugin.settings.filePatterns.some(
      (r) => normalizePath(r.pattern) === normalizedPath
    );
    if (hasExplicitFileRule) {
      const wasOverridingReadonly = isFileOverridingReadonlyFolder(
        plugin.settings, path, plugin.settings.customFrontmatterKey
      );
      // Remove file-level override (reverts to folder rule)
      plugin.settings.filePatterns = plugin.settings.filePatterns.filter(
        (r) => normalizePath(r.pattern) !== normalizedPath
      );
      if (wasOverridingReadonly) {
        noticeMsg = "Reverted to folder rule";
      }
    } else {
      // No file override — inherits from folder. If folder is readonly, unlock to live.
      const effectiveMode = resolveLockModeForPath(plugin.app, plugin.settings, path);
      if (effectiveMode && effectiveMode.includes("readonly")) {
        const modeValue = `${plugin.settings.customFrontmatterKey}: live`;
        plugin.settings.filePatterns.push({ pattern: normalizedPath, mode: modeValue });
        noticeMsg = "Unlocked for editing";
        switchActiveLeafToLive(plugin, normalizedPath);
      }
    }
  } else {
    plugin.settings.folderRules = plugin.settings.folderRules.filter(
      (r) => normalizePath(r.path) !== normalizedPath
    );
  }
  await plugin.saveSettings();
  decorateFileExplorer(plugin);
  if (plugin.settings.showLockNotifications) {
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
        const targetEl = getTitleElement(item);
        if (!targetEl) return;
        const existing = targetEl.querySelector(".current-view-lock") as HTMLElement | null;
        const mode = resolveLockModeForPath(plugin.app, plugin.settings, path);

        if (!plugin.settings.showExplorerIcons) {
          if (existing) existing.remove();
          return;
        }

        if (mode) {
          const badge: HTMLElement = existing || document.createElement("span");
          badge.className = "current-view-lock";
          const overridesReadonly = isFileOverridingReadonlyFolder(
            plugin.settings,
            path,
            plugin.settings.customFrontmatterKey
          );
          if (overridesReadonly) {
            badge.setAttribute("aria-label", "Unlocked for editing");
            badge.innerHTML = "";
            setIcon(badge, "unlock");
          } else {
            badge.setAttribute("aria-label", `Locked ${mode}`);
            badge.innerHTML = "";
            setIcon(badge, renderModeIcon(mode));
          }
          if (!existing) {
            targetEl.appendChild(badge);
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

const renderModeBadge = (mode: string): string => {
  if (mode.includes("readonly")) return "readonly";
  if (mode.includes("reading")) return "reading";
  if (mode.includes("live")) return "live";
  if (mode.includes("source")) return "source";
  return "unknown";
};

const renderModeIcon = (mode: string): string => {
  const normalized = renderModeBadge(mode);
  if (normalized === "readonly") return "lock";
  if (normalized === "reading") return "book-open";
  if (normalized === "live") return "pen-tool";
  if (normalized === "source") return "code";
  return "lock";
};

const switchActiveLeafToLive = (plugin: CurrentViewSettingsPlugin, normalizedPath: string) => {
  const leaves = plugin.app.workspace.getLeavesOfType("markdown");
  for (const leaf of leaves) {
    const view = leaf.view instanceof MarkdownView ? leaf.view : null;
    if (!view?.file) continue;
    if (normalizePath(view.file.path) !== normalizedPath) continue;
    const state = leaf.getViewState();
    if (state.state) {
      state.state.mode = "source";
      state.state.source = false;
    }
    try {
      leaf.setViewState(state);
    } catch {
      // Leaf may have been closed
    }
  }
};

export const clearDecorations = () => {
  document.querySelectorAll(".current-view-lock").forEach((el) => el.remove());
};
