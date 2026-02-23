## Context

When no folder rule, file pattern, or frontmatter matches an opened note, the plugin currently reads Obsidian's built-in `defaultViewMode` and `livePreview` config values and applies them. This couples the plugin's fallback behavior to Obsidian's global settings, which users may have configured for non-plugin purposes.

The relevant code path is in `main.ts` lines 109-131: the final `else` branch after `resolveForView()` returns no mode.

## Goals / Non-Goals

**Goals:**
- Let users choose a plugin-specific fallback mode (`reading`, `source`, `live`, or defer to Obsidian)
- Zero behavioral change for existing users (default = `obsidian-default`)
- Simple, single-setting addition — no new subsystems

**Non-Goals:**
- Per-folder or per-file default overrides (already handled by rules)
- Changing the "recently created file → Live Preview" behavior (separate concern)
- Changing the `ignoreForceViewAll` toggle behavior

## Decisions

### 1. Setting value type: union of modes + `"obsidian-default"`

The setting accepts `"reading" | "source" | "live" | "obsidian-default"`. Using `"obsidian-default"` rather than `""` or `null` makes the intent explicit in serialized settings. `"readonly"` is excluded — locking every unmatched file as readonly is a rule concern, not a default.

**Alternative considered**: Reuse the `ViewMode` type directly. Rejected because `"readonly"` doesn't make sense as a global default, and we need the "defer" option.

### 2. Apply point: replace the Obsidian fallback branch

The new default slots into the existing fallback at `main.ts:109-131`. When `defaultMode` is not `"obsidian-default"`, call `applyViewMode()` with the configured mode instead of reading `getConfig("defaultViewMode")`. When it is `"obsidian-default"`, the existing Obsidian-fallback code runs unchanged.

### 3. `ignoreForceViewAll` interaction

When `ignoreForceViewAll` is true, the plugin already skips the fallback entirely (does nothing for unmatched notes). The new `defaultMode` lives inside the same `!ignoreForceViewAll` guard, so `ignoreForceViewAll = true` still means "hands off." No interaction change.

## Risks / Trade-offs

- **[Minimal scope risk]** → Setting is purely additive; no existing code paths change when value is `"obsidian-default"`.
- **[User confusion: "why isn't my default applying?"]** → A matching rule or frontmatter always takes priority. Settings tab description should clarify this.
