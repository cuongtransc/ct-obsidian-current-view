## 1. Settings

- [x] 1.1 Add `defaultMode` field to `CurrentViewSettings` interface and `DEFAULT_SETTINGS` in `src/config/settings.ts` (default: `"obsidian-default"`)

## 2. Core Logic

- [x] 2.1 Replace the Obsidian fallback branch in `main.ts` (lines ~109-131): when `defaultMode` is not `"obsidian-default"`, call `applyViewMode()` with the configured mode; otherwise preserve existing Obsidian-default behavior

## 3. Settings UI

- [x] 3.1 Add "Default view mode" dropdown to `src/ui/settings-tab.ts` with options: Obsidian Default, Reading, Source, Live Preview

## 4. Tests

- [x] 4.1 Add unit tests for the default mode fallback: verify each `defaultMode` value produces the correct view state when no rules/frontmatter match
- [x] 4.2 Add test: rules and frontmatter still take priority over `defaultMode`
- [x] 4.3 Add test: `ignoreForceViewAll = true` skips default mode application
