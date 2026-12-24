import { TAbstractFile, TFile, TFolder, Notice } from "obsidian";
import type CurrentViewSettingsPlugin from "../main";
import { isPathReadonly, isTreeReadonly, isEscapingReadonlyFolder } from "./rules";

type Originals = {
  trash: (file: TAbstractFile, system: boolean) => Promise<void>;
  delete: (file: TAbstractFile, force?: boolean) => Promise<void>;
  promptForDeletion: ((file: TAbstractFile) => Promise<boolean>) | null;
  trashFile: ((file: TAbstractFile) => Promise<boolean>) | null;
  renameFile: ((file: TAbstractFile, newPath: string) => Promise<void>) | null;
};

let originals: Originals | null = null;

export const installReadonlyGuards = (plugin: CurrentViewSettingsPlugin) => {
  const readonlyDeleteGuard = (file: TAbstractFile): boolean => {
    if (!plugin.settings.preventReadonlyModification) return false;
    if (!isTreeReadonly(plugin.app, plugin.settings, file)) return false;
    const msg = file instanceof TFolder && !isPathReadonly(plugin.app, plugin.settings, file.path)
      ? "Cannot delete: folder contains read-only locked items"
      : "Cannot delete: item is read-only locked";
    new Notice(msg);
    return true;
  };

  // @ts-ignore — promptForDeletion is an internal Obsidian API
  const fm = plugin.app.fileManager;

  originals = {
    trash: plugin.app.vault.trash.bind(plugin.app.vault),
    delete: plugin.app.vault.delete.bind(plugin.app.vault),
    promptForDeletion: typeof fm.promptForDeletion === "function" ? fm.promptForDeletion.bind(fm) : null,
    trashFile: typeof fm.trashFile === "function" ? fm.trashFile.bind(fm) : null,
    renameFile: typeof fm.renameFile === "function" ? fm.renameFile.bind(fm) : null,
  };

  // Patch FileManager.promptForDeletion — UI-initiated delete
  if (originals.promptForDeletion) {
    const orig = originals.promptForDeletion;
    fm.promptForDeletion = async (file: TAbstractFile) => {
      // Resolves to false: nothing was removed.
      if (readonlyDeleteGuard(file)) return false;
      return orig(file);
    };
  }

  // Patch FileManager.trashFile — silent trash (Obsidian 1.6.6+)
  if (originals.trashFile) {
    const orig = originals.trashFile;
    fm.trashFile = async (file: TAbstractFile) => {
      if (readonlyDeleteGuard(file)) return false;
      return orig(file);
    };
  }

  // Patch Vault.trash / Vault.delete — low-level API calls
  const origTrash = originals.trash;
  const origDelete = originals.delete;

  plugin.app.vault.trash = async (file: TAbstractFile, system: boolean) => {
    if (readonlyDeleteGuard(file)) return;
    return origTrash(file, system);
  };

  plugin.app.vault.delete = async (file: TAbstractFile, force?: boolean) => {
    if (readonlyDeleteGuard(file)) return;
    return origDelete(file, force);
  };

  // Patch FileManager.renameFile — prevent moving out of readonly folders
  if (originals.renameFile) {
    const orig = originals.renameFile;
    fm.renameFile = async (file: TAbstractFile, newPath: string) => {
      if (
        plugin.settings.preventReadonlyModification &&
        isEscapingReadonlyFolder(plugin.settings, file.path, newPath)
      ) {
        new Notice("Cannot move: item is inside a read-only folder");
        return;
      }
      return orig(file, newPath);
    };
  }
};

export const uninstallReadonlyGuards = (plugin: CurrentViewSettingsPlugin) => {
  if (!originals) return;

  // @ts-ignore
  const fm: any = plugin.app.fileManager;
  if (originals.promptForDeletion) fm.promptForDeletion = originals.promptForDeletion;
  if (originals.trashFile) fm.trashFile = originals.trashFile;
  if (originals.renameFile) fm.renameFile = originals.renameFile;
  plugin.app.vault.trash = originals.trash;
  plugin.app.vault.delete = originals.delete;

  originals = null;
};
