## Why

Opening a note via a link, file explorer, or search often opens a duplicate tab even when the note is already open in the current pane. This clutters the tab bar and forces manual cleanup. The Mononote plugin solves this but is a separate install; integrating the behavior here lets users get single-tab-per-note alongside view mode rules in one plugin.

## What Changes

- Add a **per-pane tab deduplication** check that runs on `active-leaf-change`, **before** the existing debounced view mode handler
- When a note is already open in the same pane, focus the existing tab and close/navigate-back the duplicate
- Preserve ephemeral state (cursor position, scroll) when focusing the existing tab
- Prefer pinned tabs when choosing which duplicate to keep
- Use `history.back()` when history exists, `leaf.detach()` when it doesn't
- Add a re-entrancy guard to prevent cascading handler invocations
- Add a new toggle setting (default off) to enable/disable the behavior

## Capabilities

### New Capabilities
- `tab-deduplication`: Per-pane tab deduplication — detect and collapse duplicate tabs for the same note, focusing the existing tab instead

### Modified Capabilities

## Impact

- `src/main.ts` — restructure `active-leaf-change` registration: immediate dedup wrapper → debounced view mode handler
- `src/config/settings.ts` — new boolean setting
- `src/ui/settings-tab.ts` — new toggle in settings UI
