## Why

When no rule or frontmatter matches an opened note, the plugin falls through to Obsidian's built-in `defaultViewMode` setting. Users who want "reading mode by default" for unmatched notes must either set a root folder rule (`""` → `reading`) as a workaround or change Obsidian's global default—which also affects behavior outside this plugin. A first-class plugin-level default mode gives users direct control over the fallback without side effects.

## What Changes

- Add a `defaultMode` setting to the plugin (`"reading"`, `"source"`, `"live"`, or `"obsidian-default"`)
- When no rule or frontmatter matches, apply `defaultMode` instead of Obsidian's `defaultViewMode`—unless set to `"obsidian-default"`, which preserves current behavior
- Surface the new setting in the settings tab UI
- Default value: `"obsidian-default"` (non-breaking—existing users see no change)

## Capabilities

### New Capabilities
- `plugin-default-mode`: Plugin-level fallback view mode applied when no rules or frontmatter match an opened note

### Modified Capabilities

_(none — existing rule resolution and frontmatter logic are unchanged; this only replaces the final Obsidian-default fallback)_

## Impact

- `src/config/settings.ts` — new `defaultMode` field on `CurrentViewSettings`, default value
- `src/main.ts` — replace Obsidian `getConfig("defaultViewMode")` fallback with `settings.defaultMode` branch
- `src/ui/settings-tab.ts` — new dropdown in settings UI
- No breaking changes; no migration needed (absent field defaults to `"obsidian-default"`)
