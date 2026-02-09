import { normalizeFrontmatterMode, parseRuleMode } from "./view-mode";
import type { CurrentViewSettings } from "../config/settings";
import { normalizePath, isPathWithin } from "../config/settings";
import { TFile, TFolder, TAbstractFile, App } from "obsidian";

export type ViewLockMode = "reading" | "source" | "live" | "readonly";

export const collectMatchedRules = (
  app: App,
  settings: CurrentViewSettings,
  file: TFile | null,
  filenameMatch: (pattern: string) => boolean
): string[] => {
  const matchedRuleModes: string[] = [];

  const normalizedFilePath = file ? normalizePath(file.path) : null;

  // Folder rules (deepest wins because later entries override earlier ones)
  const matchedFolders = settings.folderRules
    .filter((folderMode) => folderMode.path !== "" && folderMode.mode)
    .filter((folderMode) =>
      normalizedFilePath ? isPathWithin(normalizedFilePath, normalizePath(folderMode.path)) : false
    )
    .sort((a, b) => a.path.length - b.path.length);

  for (const { mode } of matchedFolders) {
    matchedRuleModes.push(mode);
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

export const resolveFrontmatterMode = (
  app: App,
  file: TFile | null,
  customKey: string
): string | null => {
  const cache = file ? app.metadataCache.getFileCache(file) : null;
  const fmValue = cache?.frontmatter?.[customKey];
  const normalized = normalizeFrontmatterMode(fmValue);
  return normalized ? `${customKey}: ${normalized}` : null;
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

  const folderRule = settings.folderRules
    .filter((r) => r.path && r.mode && isPathWithin(normalizedPath, r.path))
    .sort((a, b) => a.path.length - b.path.length)
    .pop();
  if (folderRule) return folderRule.mode;

  const file = app.vault.getAbstractFileByPath(path);
  if (file instanceof TFile) {
    const fmMode = resolveFrontmatterMode(app, file, settings.customFrontmatterKey);
    if (fmMode) return fmMode;
  }

  return null;
};

export const isPathReadonly = (
  app: App,
  settings: CurrentViewSettings,
  path: string
): boolean => {
  const mode = resolveLockModeForPath(app, settings, path);
  if (!mode) return false;
  const parsed = parseRuleMode(mode, settings.customFrontmatterKey);
  return parsed === "readonly";
};

export const isFileOverridingReadonlyFolder = (
  settings: CurrentViewSettings,
  path: string,
  customFrontmatterKey: string
): boolean => {
  const normalizedPath = normalizePath(path);
  const hasFileRule = settings.filePatterns.some(
    (r) => normalizePath(r.pattern) === normalizedPath && r.mode
  );
  if (!hasFileRule) return false;

  const folderRule = settings.folderRules
    .filter((r) => r.path && r.mode && isPathWithin(normalizedPath, normalizePath(r.path)))
    .sort((a, b) => a.path.length - b.path.length)
    .pop();
  if (!folderRule) return false;

  const parsed = parseRuleMode(folderRule.mode, customFrontmatterKey);
  return parsed === "readonly";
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
