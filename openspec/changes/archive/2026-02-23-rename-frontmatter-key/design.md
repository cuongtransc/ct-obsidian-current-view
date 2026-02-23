## Context

The plugin uses `customFrontmatterKey` (default `"current view"`) to read view mode from note frontmatter. The space in the default is a YAML ergonomic issue — it requires quoting in some tooling and breaks convention. The setting is user-configurable, so the default only affects users who haven't changed it.

Existing migration functions in `settings.ts` handle folder rules, file locks, and encoded modes. This change adds one more migration in the same pattern.

## Goals / Non-Goals

**Goals:**
- Change the default frontmatter key to `"current_view"`
- Auto-migrate users who are still on the old default
- Keep the setting fully configurable (users can set any key they want)

**Non-Goals:**
- Migrating frontmatter inside users' notes (that's vault content, not plugin config)
- Deprecating or removing the `customFrontmatterKey` setting
- Changing how frontmatter is read or resolved

## Decisions

### 1. Migration strategy: silent auto-migrate on load

Migrate the setting value from `"current view"` → `"current_view"` during plugin startup, alongside the existing migration functions in `settings.ts`.

**Why not prompt the user?** The existing migrations (`migrateFolderRules`, `migrateFileLocks`, `migrateEncodedModes`) all run silently on load. This keeps the pattern consistent. Users who explicitly set a custom key won't be affected — only those still on the old default.

**Alternative considered**: Add a notice/banner on first load after upgrade. Rejected — adds UI complexity for a one-time config rename that the migration handles automatically.

### 2. Migration scope: settings only, not note content

The migration changes the plugin's `customFrontmatterKey` setting. It does **not** rewrite frontmatter inside vault notes. Users who had `current view: reading` in their notes will need to update those to `current_view: reading` manually.

**Why not migrate note content?** Writing to user vault files is destructive and outside the plugin's normal write scope. The risk of corrupting notes outweighs the convenience.

### 3. Migration placement: new `migrateFrontmatterKey` function

Add a new exported async function in `settings.ts` following the same signature as existing migrations: `(settings, save) => Promise<void>`. Call it from `onload()` alongside the others.

## Risks / Trade-offs

- **[Notes stop matching after upgrade]** → Users must manually update frontmatter in their notes from `current view` to `current_view`, or revert the setting. The settings UI makes this discoverable.
- **[User had explicitly set "current view"]** → The migration can't distinguish "explicitly chose the old default" from "never changed it". Both get migrated. Mitigation: this is a rare edge case, and the user can just set it back.
