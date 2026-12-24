import { setIcon } from "obsidian";
import type { ViewMode } from "../lib/view-mode";
import { modeIcon } from "../lib/view-mode";
import type { CurrentViewSettings } from "../config/settings";
import { resolveFileLockState, resolveFolderLockState } from "../lib/rules";

/**
 * Insert a lock badge into a file/folder title element, before the name.
 *
 * The title boxes of File Explorer and Notebook Navigator clip their overflow
 * (one line with an ellipsis). A badge placed after the text is pushed out of
 * the box by a long name and is never seen, which is the usual case at phone
 * width; in front of the name it stays visible and the name is what truncates.
 */
export const placeLockBadge = (titleEl: HTMLElement, badge: HTMLElement) => {
  titleEl.prepend(badge);
};

export const renderLockBadge = (
  settings: CurrentViewSettings,
  badge: HTMLElement,
  path: string,
  mode: string | null
): boolean => {
  const fileState = resolveFileLockState(settings, path);
  const folderState = resolveFolderLockState(settings, path);
  const showBadge = mode || folderState.kind === "unlocked-from-parent";

  if (!showBadge) return false;

  if (fileState.kind === "overriding-readonly") {
    badge.setAttribute("aria-label", "Unlocked for editing");
    badge.innerHTML = "";
    setIcon(badge, "unlock");
  } else if (folderState.kind === "unlocked-from-parent") {
    badge.setAttribute("aria-label", "Unlocked from parent");
    badge.innerHTML = "";
    setIcon(badge, "unlock");
  } else {
    badge.setAttribute("aria-label", `Locked ${mode}`);
    badge.innerHTML = "";
    setIcon(badge, modeIcon(mode as ViewMode));
  }

  return true;
};
