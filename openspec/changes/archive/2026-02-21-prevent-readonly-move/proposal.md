## Why

When a folder is locked to readonly, files and child folders inside it can still be freely moved out via drag-and-drop or rename — silently bypassing the protection. This makes readonly folders feel incomplete: the deletion guard exists, but the move guard doesn't.

## What Changes

- **BREAKING**: Rename setting `preventReadonlyDeletion` → `preventReadonlyModification` with automatic migration
- Extend the guard to also block moves (renames) where the source is inside a readonly-locked folder
- Update the settings UI label and description to reflect the broader scope
- Update Notice messages to be move-aware

## Capabilities

### New Capabilities

- `prevent-readonly-move`: Block moves (via `FileManager.renameFile` patch) where the source path is inside a readonly-locked folder, mirroring the existing deletion guard pattern

### Modified Capabilities

- (none — no existing spec-level behavior changes; this is a new capability alongside the deletion guard)

## Impact

- `src/config/settings.ts`: Remove `preventReadonlyDeletion`, add `preventReadonlyModification`, add migration
- `src/main.ts`: Update deletion guard to read new setting; add move guard that patches `FileManager.renameFile`
- `src/ui/settings-tab.ts`: Update toggle label/description
- `src/lib/rules.ts`: Possibly expose a helper to check if a path is escaping its readonly folder (reusable by move guard)
- `__tests__/`: New tests for the move guard logic
