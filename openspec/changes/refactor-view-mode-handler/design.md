## Context

The `onload()` method in `main.ts` contains a 75-line closure (`readViewModeFromFrontmatterAndToggle`) that handles all view mode decisions when the active leaf changes. It mixes decision logic, side-effects, and bookkeeping in a single function with 5 early-return branches, each performing its own `openedFiles` reset. The readonly guard on `layout-change` duplicates resolution and applies view state inline rather than through the shared `applyViewMode()` helper. The obsidian-default mode resolution is copy-pasted between the handler and `resetViewsToDefault`.

## Goals / Non-Goals

**Goals:**
- Separate the "what mode?" decision from the "apply it" side-effects
- Consolidate `openedFiles` bookkeeping to one place
- Unify all view state application through `applyViewMode()`
- Extract `getObsidianDefaultMode()` to eliminate duplication
- Give functions names that describe what they do
- Keep all behavior identical — no observable changes

**Non-Goals:**
- Restructuring the monkey-patched guards (delete/move) — those are isolated and clear
- Moving context menu or decoration logic — already well-separated
- Adding tests for the extracted functions (welcome but not required)
- Changing the `resolveForView` / `resolveViewModeDecision` pipeline in `rules.ts` / `view-mode.ts`

## Decisions

### 1. Extract `resolveLeafMode()` — pure decision function

Returns what mode to apply for a given leaf, without performing any side-effects.

```
resolveLeafMode(leaf, settings, app, recentlyCreatedFiles, openedFiles)
  → { action: "apply", mode: ViewMode, source: ModeSource | null }
  | { action: "skip" }    // non-markdown, already-open, or ignoreForceViewAll
```

Priority chain (same as current, just explicit):
1. Non-markdown view → skip
2. `ignoreAlreadyOpen` and already open → skip
3. Recently created file → apply "live"
4. Rule/frontmatter match → apply resolved mode
5. `ignoreForceViewAll` enabled → skip
6. Plugin default mode set → apply default
7. Obsidian vault default → apply obsidian default

**Why a return value instead of early-return side-effects:** Makes the priority chain testable and readable. The caller does one `switch` on the result and performs the side-effects.

**Alternative considered:** Keep the closure but just rename it. Rejected because the interleaved bookkeeping would remain tangled with the decision logic.

### 2. Inline handler becomes `handleActiveLeafChange()`

Orchestrates: call `resolveLeafMode()`, apply the result, do bookkeeping.

```
handleActiveLeafChange(leaf):
  result = resolveLeafMode(...)
  if result.action === "apply":
    applyViewMode(state, result.mode, leaf)
    if result.mode === "readonly": readonlyApplied.set(leaf, path)
  if ignoreAlreadyOpen: openedFiles = resetOpenedNotes()  // ONCE
```

The `openedFiles` reset moves to a single location at the end. Currently it happens in 5 branches — the only variation is that the "frontmatter source" branch resets conditionally. That condition can be checked once at the end instead.

### 3. Extract `getObsidianDefaultMode()` into `view-mode.ts`

```
getObsidianDefaultMode(app): { mode: "preview" | "source", source: boolean }
```

Shared between `resolveLeafMode()` (fallback case) and `resetViewsToDefault()`. Eliminates the duplicated `getConfig("defaultViewMode")` / `getConfig("livePreview")` block.

Lives in `view-mode.ts` because it's a pure mode resolution utility — consistent with `viewModeToState()` already there.

### 4. Readonly guard uses `applyViewMode()`

Replace the inline `state.state.mode = "preview"; state.state.source = false` in the layout-change guard with a call to `applyViewMode()`. This unifies the single pattern for applying view state.

The guard becomes a named function `enforceReadonlyGuard()` for clarity.

### 5. Keep `resolveLeafMode` in main.ts (not a new file)

It depends on plugin state (`recentlyCreatedFiles`, `openedFiles`, `settings`). Moving it to a separate module would require passing all that context or creating a class. Keeping it as a module-level function in `main.ts` (like `applyViewMode` already is) keeps things simple.

**Alternative considered:** New `src/lib/leaf-mode.ts` module. Rejected — the function is ~30 lines and tightly coupled to plugin state. Extracting it adds a file without meaningful separation.

## Risks / Trade-offs

- **Behavioral drift risk** → Mitigated by running existing tests before and after. The refactor changes structure, not behavior.
- **`openedFiles` consolidation could be subtle** → The current 5-branch reset has one conditional variant (frontmatter source). Need to verify the consolidated version preserves this exactly.
- **`getObsidianDefaultMode` uses `@ts-ignore`** → Already true in current code. Moving it to `view-mode.ts` means the `@ts-ignore` moves too. Acceptable — it's Obsidian's internal API.
