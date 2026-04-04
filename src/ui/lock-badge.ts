import { setIcon } from "obsidian";
import type { ViewMode } from "../lib/view-mode";
import { modeIcon } from "../lib/view-mode";
import type { CurrentViewSettings } from "../config/settings";
import { resolveFileLockState, resolveFolderLockState } from "../lib/rules";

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
