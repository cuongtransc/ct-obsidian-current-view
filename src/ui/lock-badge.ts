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

export type LockBadgeTarget = "file" | "folder";

export type LockBadge = { icon: string; label: string };

/**
 * Decide which badge, if any, a file or folder row shows.
 *
 * A locked folder locks everything in it, so a badge on every row below it
 * carries no information. The badge marks where a lock is set (a folder rule,
 * a file rule, a note's own frontmatter) and where an item differs from its
 * folder (unlocked); an item that only inherits its folder's lock has none.
 */
export const resolveLockBadge = (
  settings: CurrentViewSettings,
  path: string,
  mode: string | null,
  target: LockBadgeTarget
): LockBadge | null => {
  if (target === "folder") {
    const state = resolveFolderLockState(settings, path);
    if (state.kind === "unlocked-from-parent") {
      return { icon: "unlock", label: "Unlocked from parent" };
    }
    if (state.kind === "explicit" && mode) {
      return { icon: modeIcon(state.mode), label: `Locked ${state.mode}` };
    }
    return null;
  }

  const state = resolveFileLockState(settings, path);
  if (state.kind === "overriding-readonly") {
    return { icon: "unlock", label: "Unlocked for editing" };
  }
  if (state.kind === "inherited") return null;
  if (!mode) return null;
  return { icon: modeIcon(mode as ViewMode), label: `Locked ${mode}` };
};

export const renderLockBadge = (
  settings: CurrentViewSettings,
  badge: HTMLElement,
  path: string,
  mode: string | null,
  target: LockBadgeTarget
): boolean => {
  const decision = resolveLockBadge(settings, path, mode, target);
  if (!decision) return false;

  badge.setAttribute("aria-label", decision.label);
  badge.innerHTML = "";
  setIcon(badge, decision.icon);
  return true;
};
