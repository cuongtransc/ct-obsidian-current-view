## 1. Settings Default & Migration

- [x] 1.1 Change `DEFAULT_SETTINGS.customFrontmatterKey` from `"current view"` to `"current_view"` in `src/config/settings.ts`
- [x] 1.2 Add `migrateFrontmatterKey(settings, save)` function in `src/config/settings.ts` that rewrites `"current view"` → `"current_view"`
- [x] 1.3 Call `migrateFrontmatterKey` from `onload()` in `src/main.ts` alongside existing migrations

## 2. Settings UI

- [x] 2.1 Update placeholder text in `src/ui/settings-tab.ts` from `"current view"` to `"current_view"`
- [x] 2.2 Update fallback value in the `onChange` handler from `"current view"` to `"current_view"`

## 3. Tests

- [x] 3.1 Update test key constant in `__tests__/view-mode.spec.ts` from `"current view"` to `"current_view"`
- [x] 3.2 Add test for `migrateFrontmatterKey` — verifies `"current view"` is migrated and other values are left alone
- [x] 3.3 Run `npm run test && npm run build` to verify everything passes
