## 1. Extract shared helpers

- [x] 1.1 Extract `getObsidianDefaultMode(app)` into `view-mode.ts` — returns `{ mode, source }` from vault config; replace the duplicated block in `readViewModeFromFrontmatterAndToggle` and `resetViewsToDefault`
- [x] 1.2 Verify `resetViewsToDefault` uses the new helper and `applyViewMode` instead of inline state manipulation

## 2. Extract decision function

- [x] 2.1 Create `resolveLeafMode()` as a module-level function in `main.ts` — takes leaf, settings, app, recentlyCreatedFiles, openedFiles; returns `{ action: "apply", mode, source } | { action: "skip" }` implementing the full priority chain
- [x] 2.2 Consolidate `openedFiles` reset: the caller (`handleActiveLeafChange`) resets once at the end, not in each branch

## 3. Refactor active-leaf-change handler

- [x] 3.1 Replace the `readViewModeFromFrontmatterAndToggle` closure with `handleActiveLeafChange` that calls `resolveLeafMode()`, applies the result via `applyViewMode()`, tracks `readonlyApplied`, and resets `openedFiles` once
- [x] 3.2 Update the debounce wrapper to use the new function name

## 4. Clean up readonly guard

- [x] 4.1 Extract the layout-change readonly guard into a named `enforceReadonlyGuard()` function
- [x] 4.2 Have `enforceReadonlyGuard` use `applyViewMode()` instead of inline state manipulation

## 5. Verify

- [x] 5.1 Run `npm run test` — all existing tests pass
- [x] 5.2 Run `npm run build` — clean build with no type errors
