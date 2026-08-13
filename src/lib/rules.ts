import { normalizeFrontmatterMode, resolveViewModeDecision, VALID_MODES } from "./view-mode";
import type { ViewMode, ModeSource } from "./view-mode";
import type { CurrentViewSettings, PathRule } from "../config/settings";
import { normalizePath, isPathWithin } from "../config/settings";
import { TFile, TFolder, TAbstractFile, App } from "obsidian";

export type FileLockState =
  | { kind: "none" }
  | { kind: "explicit"; mode: ViewMode }
  | { kind: "inherited"; mode: ViewMode }
  | { kind: "overriding-readonly"; mode: ViewMode };

export type FolderLockState =
  | { kind: "none" }
  | { kind: "explicit"; mode: ViewMode }
  | { kind: "inherited"; mode: ViewMode }
  | { kind: "unlocked-from-parent" };

const parseMode = (mode: string): ViewMode | null =>
  (VALID_MODES as string[]).includes(mode) ? (mode as ViewMode) : null;

export const findMatchingFolderRules = (
  settings: CurrentViewSettings,
  normalizedPath: string
): PathRule[] =>
  settings.folderRules
    .filter((r) => r.path && r.mode && isPathWithin(normalizedPath, normalizePath(r.path)))
    .sort((a, b) => a.path.length - b.path.length);

export const findDeepestFolderRule = (
  settings: CurrentViewSettings,
  normalizedPath: string
): PathRule | null =>
  findMatchingFolderRules(settings, normalizedPath).pop() ?? null;

export const resolveFileLockState = (
  settings: CurrentViewSettings,
  path: string
): FileLockState => {
  const normalizedPath = normalizePath(path);
  const fileRule = settings.filePatterns.find(
    (r) => normalizePath(r.pattern) === normalizedPath && r.mode
  );
  const folderRule = findDeepestFolderRule(settings, normalizedPath);

  if (fileRule) {
    const mode = parseMode(fileRule.mode);
    if (!mode) return { kind: "none" };
    if (folderRule && parseMode(folderRule.mode) === "readonly") {
      return { kind: "overriding-readonly", mode };
    }
    return { kind: "explicit", mode };
  }

  if (folderRule) {
    const mode = parseMode(folderRule.mode);
    if (!mode) return { kind: "none" };
    return { kind: "inherited", mode };
  }

  return { kind: "none" };
};

export type HeaderActionDecision =
  | { kind: "hidden" }
  | { kind: "unlock"; reason: "explicit-readonly" | "inherited-readonly" }
  | { kind: "revert" };

/**
 * Decides the note view header's lock toggle:
 *  - `unlock`  — the note is read-only via a rule; offer to unlock it.
 *  - `revert`  — a file rule is overriding a read-only folder (i.e. the note was
 *                unlocked); offer to revert to the folder rule and re-lock.
 *  - `hidden`  — nothing rule-based to toggle.
 *
 * Only rule-based read-only states are surfaced — the ones `removeLock` can undo.
 * A note that is read-only purely via frontmatter is left alone (the user owns
 * that value directly in the file).
 */
export const resolveHeaderAction = (
  settings: CurrentViewSettings,
  path: string
): HeaderActionDecision => {
  const state = resolveFileLockState(settings, path);
  if (state.kind === "explicit" && state.mode === "readonly") {
    return { kind: "unlock", reason: "explicit-readonly" };
  }
  if (state.kind === "inherited" && state.mode === "readonly") {
    return { kind: "unlock", reason: "inherited-readonly" };
  }
  if (state.kind === "overriding-readonly") {
    return { kind: "revert" };
  }
  return { kind: "hidden" };
};

export const resolveFolderLockState = (
  settings: CurrentViewSettings,
  path: string
): FolderLockState => {
  const normalizedPath = normalizePath(path);

  const ownRule = settings.folderRules.find(
    (r) => r.path && r.mode && normalizePath(r.path) === normalizedPath
  );

  const parentRule = settings.folderRules
    .filter(
      (r) =>
        r.path &&
        r.mode &&
        normalizePath(r.path) !== normalizedPath &&
        isPathWithin(normalizedPath, normalizePath(r.path))
    )
    .sort((a, b) => a.path.length - b.path.length)
    .pop() ?? null;

  if (ownRule) {
    if (ownRule.mode === "default" && parentRule) {
      return { kind: "unlocked-from-parent" };
    }
    const mode = parseMode(ownRule.mode);
    if (!mode) return { kind: "none" };
    return { kind: "explicit", mode };
  }

  if (parentRule) {
    const mode = parseMode(parentRule.mode);
    if (!mode) return { kind: "none" };
    return { kind: "inherited", mode };
  }

  return { kind: "none" };
};

export const collectMatchedRules = (
  app: App,
  settings: CurrentViewSettings,
  file: TFile | null,
  filenameMatch: (pattern: string) => boolean
): string[] => {
  const matchedRuleModes: string[] = [];

  const normalizedFilePath = file ? normalizePath(file.path) : null;

  // Folder rules (deepest wins because later entries override earlier ones)
  if (normalizedFilePath) {
    for (const { mode } of findMatchingFolderRules(settings, normalizedFilePath)) {
      matchedRuleModes.push(mode);
    }
  }

  // File patterns (exact path or basename regex)
  for (const { pattern, mode } of settings.filePatterns) {
    if (!pattern || !mode || !normalizedFilePath) continue;
    const directMatch = normalizePath(pattern) === normalizedFilePath || filenameMatch(pattern);
    if (!directMatch) continue;
    matchedRuleModes.push(mode);
  }

  return matchedRuleModes;
};

export const resolveForView = (
  app: App,
  settings: CurrentViewSettings,
  file: TFile | null
): { mode: ViewMode | null; source: ModeSource | null } => {
  const matchedRuleModes = collectMatchedRules(app, settings, file, (pattern) => {
    if (!file) return false;
    try {
      return file.basename.match(pattern) !== null;
    } catch {
      return false;
    }
  });
  const fileCache = file ? app.metadataCache.getFileCache(file) : null;
  const rawFrontmatterValue = fileCache?.frontmatter?.[settings.customFrontmatterKey] ?? null;
  return resolveViewModeDecision({ matchedRuleModes, frontmatterValue: rawFrontmatterValue });
};

export const resolveLockModeForPath = (
  app: App,
  settings: CurrentViewSettings,
  path: string
): string | null => {
  const normalizedPath = normalizePath(path);
  const fileRule = settings.filePatterns.find(
    (r) => normalizePath(r.pattern) === normalizedPath && r.mode
  );
  if (fileRule) return fileRule.mode;

  const folderRule = findDeepestFolderRule(settings, normalizedPath);
  if (folderRule) return folderRule.mode === "default" ? null : folderRule.mode;

  const file = app.vault.getAbstractFileByPath(path);
  if (file instanceof TFile) {
    const cache = app.metadataCache.getFileCache(file);
    const fmMode = normalizeFrontmatterMode(cache?.frontmatter?.[settings.customFrontmatterKey]);
    if (fmMode) return fmMode;
  }

  return null;
};

export const isPathReadonly = (
  app: App,
  settings: CurrentViewSettings,
  path: string
): boolean => {
  return resolveLockModeForPath(app, settings, path) === "readonly";
};

export const isFileOverridingReadonlyFolder = (
  settings: CurrentViewSettings,
  path: string
): boolean => {
  const normalizedPath = normalizePath(path);
  const hasFileRule = settings.filePatterns.some(
    (r) => normalizePath(r.pattern) === normalizedPath && r.mode
  );
  if (!hasFileRule) return false;

  const folderRule = findDeepestFolderRule(settings, normalizedPath);
  if (!folderRule) return false;

  return folderRule.mode === "readonly";
};

export const isEscapingReadonlyFolder = (
  settings: CurrentViewSettings,
  oldPath: string,
  newPath: string
): boolean => {
  const folderRule = findDeepestFolderRule(settings, normalizePath(oldPath));
  if (!folderRule || folderRule.mode !== "readonly") return false;
  const folderRoot = normalizePath(folderRule.path);
  const normalizedNew = normalizePath(newPath);
  return !normalizedNew.startsWith(folderRoot + "/") && normalizedNew !== folderRoot;
};

export const isTreeReadonly = (
  app: App,
  settings: CurrentViewSettings,
  file: TAbstractFile
): boolean => {
  if (file instanceof TFile) {
    return isPathReadonly(app, settings, file.path);
  }
  if (file instanceof TFolder) {
    if (isPathReadonly(app, settings, file.path)) return true;
    return file.children.some((child) => isTreeReadonly(app, settings, child));
  }
  return false;
};
