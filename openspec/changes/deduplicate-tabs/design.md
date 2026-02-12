## Context

The plugin's `active-leaf-change` handler currently resolves and applies view modes. When a user opens a note that's already open in the same pane, Obsidian creates a duplicate tab. The Mononote plugin (czottmann/obsidian-mononote) solves this but is a separate install. Integrating the behavior here lets users get tab dedup alongside view mode rules.

The existing handler is registered as either raw or debounced (configurable timeout, default 300ms). The dedup check must run immediately — before debounce — so users never see a flash of a duplicate tab.

## Goals / Non-Goals

**Goals:**
- Collapse duplicate tabs within the same pane when opening an already-open note
- Preserve cursor position and scroll state when focusing the existing tab
- Avoid interfering with intentional split-view setups (same file in different panes)
- Run dedup check before the debounced view mode handler
- Provide a toggle setting (default off) so users opt in

**Non-Goals:**
- Global (cross-pane) deduplication — intentional splits should be preserved
- Deduplicating non-markdown views (canvas, PDF, etc.)
- Replacing the existing `ignoreAlreadyOpen` setting — it serves a different purpose (skip view mode reapplication)

## Decisions

### 1. Handler restructuring: immediate wrapper + debounced inner

**Choice:** Register a single wrapper function on `active-leaf-change` that runs dedup synchronously, then delegates to the existing (possibly debounced) view mode handler.

**Why:** The dedup check must be instant to avoid visual flicker. The view mode logic benefits from debounce to avoid rapid-fire state changes. Separating them preserves existing debounce behavior while adding the immediate layer.

**Alternative:** Two separate event registrations. Rejected because event ordering between two `active-leaf-change` listeners isn't guaranteed by Obsidian.

### 2. Closing strategy: `history.back()` with `detach()` fallback

**Choice:** When closing the duplicate (active) leaf, call `leaf.history.back()` if history exists, otherwise `leaf.detach()`.

**Why:** `history.back()` preserves navigation flow — the tab shows whatever was there before, and the browser-style back button still works. `detach()` removes the tab entirely, which is correct for fresh tabs with no history.

**Alternative:** Always `detach()`. Simpler but loses navigation history, which feels broken when following links.

### 3. Re-entrancy guard

**Choice:** Use a `Set<string>` of leaf IDs currently being processed. Skip processing if the leaf is already in the set.

**Why:** Focusing the existing tab and closing/navigating-back the duplicate each fire additional `active-leaf-change` events. Without a guard, the handler recurses. A Set is simpler than Mononote's `Map<string, Promise>` approach since we don't need to await prior processing — just skip.

### 4. Duplicate selection: keep existing, close active

**Choice:** The leaf that triggered `active-leaf-change` (the newly active one) is the duplicate to close. The already-existing leaf (found via search) is the one to focus.

**Why:** The existing tab has the user's cursor position, scroll state, and undo history. The new tab is the interloper.

**Exception:** If the new (active) leaf is pinned, leave it alone — the user intentionally pinned it.

### 5. Ephemeral state

**Choice:** Capture `getEphemeralState()` from the existing leaf before focusing it, then restore via `setEphemeralState()` after focusing.

**Why:** `setActiveLeaf()` can reset scroll position. Capturing and restoring preserves the user's place.

## Risks / Trade-offs

- **Re-fire cascade** → Mitigated by the re-entrancy guard (Set of processing leaf IDs)
- **Race with debounced handler** → The dedup check runs synchronously and returns early before the debounced handler fires, so no race
- **Plugin compatibility** → If Mononote is also installed, both would try to dedup. Harmless (second pass finds no duplicates) but wasteful. Not worth guarding against — unlikely scenario.
- **Pinned tab edge cases** → If both the existing and new tabs are pinned for the same file, we leave the new one alone. This could result in duplicates for double-pinned scenarios, which is acceptable.
