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

/**
 * Place a Notebook Navigator folder badge. A read-only lock sits on the folder
 * icon, when the row has one; any other badge, and every badge while folder
 * icons are off, sits at the right edge before the note count.
 *
 * On the icon means right after the icon box, pulled over it by styles.css.
 * Inside the box it would be wiped each time the folder opens or closes, and
 * flash until the next decoration run. A badge already in place is left alone:
 * an insertion is a DOM change, which triggers the next run.
 */
export const placeFolderBadge = (rowEl: HTMLElement, badge: HTMLElement, icon: string) => {
  const iconEl = icon === "lock" ? rowEl.querySelector(":scope > .nn-navitem-icon") : null;
  const wasOnIcon = badge.classList.contains("is-on-icon");
  badge.classList.toggle("is-on-icon", iconEl !== null);
  if (iconEl) {
    if (iconEl.nextElementSibling !== badge) rowEl.insertBefore(badge, iconEl.nextElementSibling);
  } else if (wasOnIcon || badge.parentElement !== rowEl) {
    placeLockBadge(rowEl, badge, rowEl.querySelector(":scope > .nn-navitem-count"));
  }
};

/**
 * The element of a Notebook Navigator file row that holds its badge: the
 * thumbnail when the row has one (the badge sits on its corner, at the row's
 * right edge, in line with the other rows), else the name box.
 */
export const fileBadgeHost = (row: Element): HTMLElement | null =>
  (row.querySelector(".nn-file-thumbnail") ?? row.querySelector(".nn-file-name")) as HTMLElement | null;

export type LockBadgeTarget = "file" | "folder";

export type LockBadge = { icon: string; label: string; inherited: boolean };

/**
 * Decide which badge, if any, a file or folder row shows.
 *
 * A locked folder locks everything in it, and the same badge on every row
 * below it hides the rows that matter. The badge is strong where a lock is set
 * (a folder rule, a file rule, a note's own frontmatter) and where an item
 * differs from its folder (unlocked); `inherited` marks an item that only
 * takes its folder's lock, which the row shows dimmed.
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
      return { icon: "unlock", label: "Unlocked from parent", inherited: false };
    }
    if (state.kind === "explicit" && mode) {
      return { icon: modeIcon(state.mode), label: `Locked ${state.mode}`, inherited: false };
    }
    if (state.kind === "inherited") {
      return { icon: modeIcon(state.mode), label: `Locked ${state.mode} by its folder`, inherited: true };
    }
    return null;
  }

  const state = resolveFileLockState(settings, path);
  if (state.kind === "overriding-readonly") {
    return { icon: "unlock", label: "Unlocked for editing", inherited: false };
  }
  if (state.kind === "inherited") {
    return { icon: modeIcon(state.mode), label: `Locked ${state.mode} by its folder`, inherited: true };
  }
  if (!mode) return null;
  return { icon: modeIcon(mode as ViewMode), label: `Locked ${mode}`, inherited: false };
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

  // Redraw only on a change: the decorators run on every DOM change of the
  // app, and replacing the icon is itself such a change.
  if (badge.getAttribute("aria-label") !== decision.label) {
    badge.setAttribute("aria-label", decision.label);
  }
  badge.classList.toggle("is-inherited", decision.inherited);
  if (badge.getAttribute("data-icon") !== decision.icon) {
    badge.innerHTML = "";
    setIcon(badge, decision.icon);
    badge.setAttribute("data-icon", decision.icon);
  }
  return true;
};
