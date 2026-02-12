import { Menu, Notice, TFolder, TFile, MarkdownView, setIcon } from "obsidian";
import type CurrentViewSettingsPlugin from "../main";
import type { ViewMode } from "../lib/view-mode";
import { viewModeToState, modeIcon, VALID_MODES } from "../lib/view-mode";
import { normalizePath } from "../config/settings";
import { resolveLockModeForPath, resolveFileLockState } from "../lib/rules";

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
    : { kind: "none" as const };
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
      if (target === "folder" && existing) {
        addUnlockOption("Unlock", "unlock");
      }
      break;
    case "inherited":
      if (state.mode === "readonly") {
        addLockOptions(["live"]);
        addUnlockOption("Unlock for Editing", "unlock");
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
    const state = resolveFileLockState(plugin.settings, path);
    switch (state.kind) {
      case "overriding-readonly":
        removeFilePattern(plugin, normalizedPath);
        noticeMsg = "Reverted to folder rule";
        break;
      case "explicit":
        removeFilePattern(plugin, normalizedPath);
        break;
      case "inherited":
        if (state.mode === "readonly") {
          plugin.settings.filePatterns.push({ pattern: normalizedPath, mode: "live" });
          noticeMsg = "Unlocked for editing";
          switchActiveLeafToLive(plugin, normalizedPath);
        }
        break;
      default:
        break;
    }
  } else {
    removeFolderRule(plugin, normalizedPath);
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
          const state = resolveFileLockState(plugin.settings, path);
          if (state.kind === "overriding-readonly") {
            badge.setAttribute("aria-label", "Unlocked for editing");
            badge.innerHTML = "";
            setIcon(badge, "unlock");
          } else {
            badge.setAttribute("aria-label", `Locked ${mode}`);
            badge.innerHTML = "";
            setIcon(badge, modeIcon(mode as ViewMode));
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


const switchActiveLeafToLive = (plugin: CurrentViewSettingsPlugin, normalizedPath: string) => {
  const leaves = plugin.app.workspace.getLeavesOfType("markdown");
  const mapped = viewModeToState("live");
  for (const leaf of leaves) {
    const view = leaf.view instanceof MarkdownView ? leaf.view : null;
    if (!view?.file) continue;
    if (normalizePath(view.file.path) !== normalizedPath) continue;
    const state = leaf.getViewState();
    if (state.state) {
      state.state.mode = mapped.mode;
      state.state.source = mapped.source;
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
