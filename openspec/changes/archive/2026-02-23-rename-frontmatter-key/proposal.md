## Why

The default frontmatter key `current view` contains a space, which is awkward in YAML frontmatter — it requires quoting in some contexts and doesn't follow the snake_case convention used by most Obsidian plugins and YAML schemas. Changing the default to `current_view` improves ergonomics and consistency.

## What Changes

- **BREAKING**: Default `customFrontmatterKey` changes from `"current view"` to `"current_view"`
- Existing users who rely on the old default will need to either:
  - Update their notes' frontmatter keys from `current view` to `current_view`, or
  - Manually set the custom key back to `"current view"` in plugin settings
- Migration: on plugin load, if the user's saved `customFrontmatterKey` is `"current view"` (the old default), auto-migrate it to `"current_view"`
- Settings UI placeholder updated to reflect the new default

## Capabilities

### New Capabilities

_(none)_

### Modified Capabilities

_(no existing specs affected — this change is scoped to settings defaults and migration)_

## Impact

- `src/config/settings.ts` — default value change + migration function
- `src/ui/settings-tab.ts` — placeholder text update
- `__tests__/view-mode.spec.ts` — update test key constant
- **User-facing**: users on the old default who upgrade will have their setting auto-migrated; notes with `current view:` frontmatter will need manual updating (or users can revert the setting)
