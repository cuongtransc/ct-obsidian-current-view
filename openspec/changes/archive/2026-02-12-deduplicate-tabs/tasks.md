## 1. Settings

- [x] 1.1 Add `deduplicateTabs: boolean` to `CurrentViewSettings` interface and `DEFAULT_SETTINGS` (default `false`) in `src/config/settings.ts`
- [x] 1.2 Add toggle to settings UI in `src/ui/settings-tab.ts` under the Behavior section

## 2. Core dedup logic

- [x] 2.1 Create `findDuplicateLeaf()` function: given the active leaf, find another leaf in the same pane with the same file path (skip pinned active leaves, prefer pinned existing leaves)
- [x] 2.2 Create `closeDuplicateLeaf()` function: close the active (duplicate) leaf via `history.back()` if history exists, otherwise `leaf.detach()`; capture and restore ephemeral state on the target leaf
- [x] 2.3 Add re-entrancy guard (`Set<string>` of processing leaf IDs) to prevent cascading handler calls

## 3. Handler restructuring

- [x] 3.1 Restructure `active-leaf-change` registration in `main.ts`: wrap in an immediate function that runs dedup check first, then delegates to the (possibly debounced) view mode handler
- [x] 3.2 Wire dedup check to the `deduplicateTabs` setting — skip entirely when disabled

## 4. Tests

- [x] 4.1 Unit tests for `findDuplicateLeaf()`: same file same pane, same file different pane, no duplicate, pinned tab cases
- [x] 4.2 Unit tests for `closeDuplicateLeaf()`: history.back() path, detach() path, ephemeral state preservation
- [x] 4.3 Integration test: dedup runs before debounced view mode handler (verifies ordering)
