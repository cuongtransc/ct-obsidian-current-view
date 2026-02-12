import { WorkspaceLeaf, MarkdownView } from "obsidian";

const processingLeaves = new Set<string>();

/**
 * Find a duplicate leaf in the same pane showing the same file.
 * Returns the other (non-active) leaf, or null if no duplicate.
 * Prefers a pinned existing leaf over an unpinned one.
 */
export function findDuplicateLeaf(
  activeLeaf: WorkspaceLeaf,
  getLeavesOfType: (type: string) => WorkspaceLeaf[]
): WorkspaceLeaf | null {
  const view = activeLeaf.view;
  if (!(view instanceof MarkdownView) || !view.file) return null;

  const filePath = view.file.path;
  // @ts-ignore — parent is not in public API types
  const parentId = activeLeaf.parent?.id;
  if (!parentId) return null;

  // @ts-ignore — id is not in public API types
  const activeId = activeLeaf.id;

  const candidates = getLeavesOfType("markdown").filter((l) => {
    // @ts-ignore
    if (l.id === activeId) return false;
    // @ts-ignore
    if (l.parent?.id !== parentId) return false;
    const lView = l.view;
    if (!(lView instanceof MarkdownView) || !lView.file) return false;
    return lView.file.path === filePath;
  });

  if (candidates.length === 0) return null;

  // Prefer pinned leaf
  // @ts-ignore
  return candidates.find((l) => l.pinned) || candidates[0];
}

/**
 * Close a leaf via history.back() when available, otherwise detach.
 */
function closeLeaf(leaf: WorkspaceLeaf): void {
  // @ts-ignore — history is not in public API types
  const history = leaf.history;
  if (history && history.backHistory && history.backHistory.length > 0) {
    history.back();
  } else {
    leaf.detach();
  }
}

/**
 * Close the duplicate leaf and focus the target leaf.
 * Preserves ephemeral state (cursor, scroll) on the target.
 */
export function closeDuplicateLeaf(
  duplicateLeaf: WorkspaceLeaf,
  targetLeaf: WorkspaceLeaf,
  setActiveLeaf: (leaf: WorkspaceLeaf, opts?: { focus: boolean }) => void
): void {
  // Capture ephemeral state from target before focusing
  // @ts-ignore — getEphemeralState is not in public API types
  const ephemeral = targetLeaf.getEphemeralState?.();

  // Focus the existing tab
  setActiveLeaf(targetLeaf, { focus: true });

  // Restore ephemeral state
  if (ephemeral) {
    // @ts-ignore
    targetLeaf.setEphemeralState?.(ephemeral);
  }

  closeLeaf(duplicateLeaf);
}

/**
 * Run the dedup check for a leaf change event.
 * Returns true if a dedup occurred (caller should skip further processing).
 */
export function handleTabDedup(
  activeLeaf: WorkspaceLeaf,
  getLeavesOfType: (type: string) => WorkspaceLeaf[],
  setActiveLeaf: (leaf: WorkspaceLeaf, opts?: { focus: boolean }) => void
): boolean {
  // @ts-ignore
  const leafId: string = activeLeaf.id || "";
  if (!leafId) return false;

  // Re-entrancy guard
  if (processingLeaves.has(leafId)) return false;

  processingLeaves.add(leafId);
  try {
    const other = findDuplicateLeaf(activeLeaf, getLeavesOfType);
    if (!other) return false;

    // @ts-ignore — pinned is not in public API types
    const activePinned: boolean = !!activeLeaf.pinned;
    // @ts-ignore
    const otherPinned: boolean = !!other.pinned;

    if (activePinned && otherPinned) {
      // Both pinned — leave both open
      return false;
    }

    if (activePinned) {
      // Active is pinned — close the unpinned duplicate, keep focus on active
      closeLeaf(other);
    } else {
      // Close active, focus the existing tab
      closeDuplicateLeaf(activeLeaf, other, setActiveLeaf);
    }
    return true;
  } finally {
    processingLeaves.delete(leafId);
  }
}
