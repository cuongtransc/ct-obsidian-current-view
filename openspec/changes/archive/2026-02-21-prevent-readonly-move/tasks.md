## 1. Settings Migration

- [x] 1.1 In `settings.ts`: replace `preventReadonlyDeletion: boolean` with `preventReadonlyModification: boolean` (same default: `false`)
- [x] 1.2 In `settings.ts`: update `CurrentViewSettings` interface and `DEFAULT_SETTINGS`
- [x] 1.3 In `main.ts` `loadSettings()`: add migration — copy `preventReadonlyDeletion` value to `preventReadonlyModification`, delete old key, save if changed

## 2. Move Guard Implementation

- [x] 2.1 In `rules.ts`: add `isEscapingReadonlyFolder(settings, oldPath, newPath): boolean` — returns true if `oldPath` is under a readonly folder rule AND `newPath` is outside that folder root
- [x] 2.2 In `main.ts` `onload()`: patch `app.fileManager.renameFile` to call `isEscapingReadonlyFolder` before executing; show Notice and return early if blocked (only when `preventReadonlyModification` is true)
- [x] 2.3 Update existing deletion guard references from `preventReadonlyDeletion` to `preventReadonlyModification`

## 3. Settings UI

- [x] 3.1 In `settings-tab.ts`: update toggle name and description to cover both deletion and moving (e.g. "Prevent deletion and moving of read-only items")

## 4. Tests

- [x] 4.1 Add unit tests for `isEscapingReadonlyFolder` in `__tests__/rules.test.ts`: covers file moved out, folder moved out, rename in-place (allowed), non-readonly source (allowed), guard disabled (allowed)
- [x] 4.2 Add migration test: settings with `preventReadonlyDeletion` migrate correctly to `preventReadonlyModification`
