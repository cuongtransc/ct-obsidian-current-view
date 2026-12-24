import { setIcon } from "obsidian";
import type { ViewMode } from "../lib/view-mode";
import { modeIcon } from "../lib/view-mode";
import type { CurrentViewSettings } from "../config/settings";
import { resolveFileLockState, resolveFolderLockState } from "../lib/rules";

/**
 * Insert a lock badge into a file/folder row, after the name box.
 *
 * The name boxes of File Explorer and Notebook Navigator clip their overflow
 * (one line with an ellipsis). A badge placed after the text inside that box
 * is pushed out by a long name and is never seen, which is the usual case at
 * phone width. In the row itself the badge sits at the right edge, the names
 * of locked and unlocked items keep one left edge, and the name is what
 * truncates. `before` is an element of the row that must stay last (the note
 * count of Notebook Navigator); without it the badge goes to the end.
 */
export const placeLockBadge = (
  rowEl: HTMLElement,
  badge: HTMLElement,
  before?: Element | null
) => {
  if (before) {
    rowEl.insertBefore(badge, before);
  } else {
    rowEl.appendChild(badge);
  }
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
