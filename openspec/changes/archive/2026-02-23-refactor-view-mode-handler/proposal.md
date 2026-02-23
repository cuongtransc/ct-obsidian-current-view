## Why

The `readViewModeFromFrontmatterAndToggle` closure in `main.ts` is a 75-line monolith that mixes decision logic, side-effects, and bookkeeping. It's hard to follow, hard to test, and has accumulated ad-hoc patterns (5 separate `openedFiles` reset points, two different view-state-application patterns, duplicated obsidian-default resolution). The function name itself is misleading — it does far more than "read frontmatter and toggle." The readonly guard on `layout-change` duplicates resolution logic inline. A refactor will make the view mode pipeline clear, consistent, and more testable.

## What Changes

- Rename `readViewModeFromFrontmatterAndToggle` → extract into clearly-named functions
- Extract the view mode decision pipeline into a pure function that returns "what to do" without performing side-effects
- Consolidate `openedFiles` bookkeeping to a single point after the decision, not scattered across every branch
- Unify view state application to always use `applyViewMode()` — eliminate inline `state.state.mode = ...` manipulation in the obsidian-default fallback and readonly guard
- Extract `getObsidianDefaultMode()` helper shared between the active-leaf-change handler and `resetViewsToDefault`
- Extract the readonly guard into a named function for clarity

## Capabilities

### New Capabilities

(none — this is a pure refactor, no new user-facing behavior)

### Modified Capabilities

(none — no requirement-level changes, only internal restructuring)

## Impact

- `src/main.ts` — primary target; restructure the `onload` handler internals
- `src/lib/view-mode.ts` — may gain the extracted obsidian-default resolution helper
- `__tests__/` — opportunity to add tests for the extracted decision function, but not required for this change
