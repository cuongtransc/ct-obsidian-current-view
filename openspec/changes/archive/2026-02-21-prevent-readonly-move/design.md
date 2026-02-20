## Context

The plugin already has a `preventReadonlyDeletion` setting that monkey-patches three Obsidian deletion APIs (`FileManager.promptForDeletion`, `FileManager.trashFile`, `Vault.trash`/`Vault.delete`) to block deletion of files/folders inside readonly-locked folders. This pattern is proven and stable.

File moves in Obsidian go through `FileManager.renameFile(file, newPath)` — both drag-and-drop in the file explorer and explicit rename dialog. The `vault.on("rename")` event fires *after* the move, so it cannot block; interception must happen at the API level.

The existing `isPathReadonly()` and `findDeepestFolderRule()` helpers in `rules.ts` provide everything needed to determine if a path is under a readonly folder.

## Goals / Non-Goals

**Goals:**
- Block moves where the source is inside a readonly-locked folder (folder has `mode: "readonly"` rule)
- Rename `preventReadonlyDeletion` → `preventReadonlyModification` to reflect broader scope
- Auto-migrate existing settings on plugin load (no user action required)
- Show a clear Notice when a move is blocked

**Non-Goals:**
- Block moves *into* readonly folders (destination protection — out of scope)
- Block renames-in-place within a readonly folder (same parent directory → allow)
- Protect files with explicit file-level rules (only folder-inherited readonly is in scope)

## Decisions

### D1: Patch `FileManager.renameFile`, not `vault.rename`

**Decision**: Patch `app.fileManager.renameFile` in `onload`.

**Rationale**: User-initiated moves (drag-and-drop, rename dialog) always go through `FileManager.renameFile`. Patching at this level is consistent with how deletion is guarded, intercepts before the move happens, and avoids any after-the-fact reversal complexity. `vault.on("rename")` fires post-move and would require moving files back — error-prone and jarring.

**Alternative considered**: Listen to `vault.on("rename")` and undo the move. Rejected — undo is fragile, has race conditions, and creates confusing UX (file appears to move then snaps back).

### D2: "Escape" check — new path must still be inside the readonly folder root

**Decision**: Block the move if `findDeepestFolderRule(oldPath).mode === "readonly"` AND the new path does not start with that folder's root path.

```
isEscaping(oldPath, newPath):
  folder = findDeepestFolderRule(settings, oldPath)
  if !folder || folder.mode !== "readonly" → false
  folderRoot = normalizePath(folder.path)
  return !normalizePath(newPath).startsWith(folderRoot + "/")
      && normalizePath(newPath) !== folderRoot
```

This allows renames-in-place (same folder) but blocks moves to any other location.

**Alternative considered**: Use `isPathReadonly()` directly. Works but doesn't distinguish "escaping readonly folder" from "moving within readonly folder" — would block in-place renames unnecessarily.

### D3: Rename setting with auto-migration

**Decision**: Remove `preventReadonlyDeletion`, add `preventReadonlyModification` (same default: `false`). Migrate in `loadSettings()` — copy old value, delete old key, save.

**Rationale**: Clean API over backward-compat shim. The migration runs once on first load after upgrade; no user action needed. Existing behavior is preserved (if deletion guard was on, move guard is also on).

### D4: Keep guards co-located in `main.ts`

**Decision**: Both the deletion guard and new move guard live in `main.ts` inside `onload`.

**Rationale**: Deletion guard is already there. Both guards need access to `this.settings` and share the same activation condition. No new file needed.

## Risks / Trade-offs

- **Obsidian API instability**: Monkey-patching `FileManager.renameFile` could break if Obsidian renames or restructures the method. → Same risk as deletion guard; accepted as necessary given Obsidian's plugin API doesn't expose pre-move hooks. Graceful failure: if patching fails (method missing), log a warning and skip.

- **Setting rename is a breaking change**: Users who configured `preventReadonlyDeletion` via manual JSON editing will see it ignored if migration doesn't run. → Migration runs automatically on every load; edge case only if someone edits `data.json` directly after upgrading.

- **Move guard doesn't cover programmatic moves**: If another plugin calls `vault.rename()` directly (bypassing `FileManager`), the guard won't fire. → Acceptable — same limitation as deletion guard for low-level API calls.

## Migration Plan

1. In `settings.ts`: Add `preventReadonlyModification` field, remove `preventReadonlyDeletion`
2. In `loadSettings()` in `main.ts`: After `Object.assign`, check for `preventReadonlyDeletion` on the raw data object; copy value to `preventReadonlyModification` and delete old key; call `saveSettings()`
3. Deploy as minor version bump (non-breaking for users; setting migrates automatically)

## Open Questions

- (none — scope and approach are settled from explore session)
