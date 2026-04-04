import { findDuplicateLeaf, closeDuplicateLeaf, handleTabDedup } from "../src/lib/tab-dedup";
import { MarkdownView, TFile, WorkspaceLeaf } from "obsidian";

function makeLeaf(
  filePath: string,
  opts: { id?: string; parentId?: string; pinned?: boolean; backHistory?: unknown[] } = {}
) {
  const file = new TFile(filePath);
  const view = new MarkdownView(file);
  const leaf = new WorkspaceLeaf(view) as any;
  leaf.id = opts.id || Math.random().toString(36).slice(2);
  leaf.parent = { id: opts.parentId || "pane-1" };
  leaf.pinned = opts.pinned || false;
  leaf.history = { backHistory: opts.backHistory || [], back: vi.fn() };
  leaf.detach = vi.fn();
  leaf.getEphemeralState = vi.fn().mockReturnValue({ cursor: { line: 5, ch: 10 }, scroll: 100 });
  leaf.setEphemeralState = vi.fn();
  return leaf;
}

function makeNonMarkdownLeaf(opts: { id?: string; parentId?: string } = {}) {
  const leaf = new WorkspaceLeaf(null) as any;
  leaf.id = opts.id || Math.random().toString(36).slice(2);
  leaf.parent = { id: opts.parentId || "pane-1" };
  leaf.pinned = false;
  return leaf;
}

describe("findDuplicateLeaf", () => {
  test("returns existing leaf when same file is open in same pane", () => {
    const existing = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1" });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1" });
    const getLeavesOfType = () => [existing, active];

    const result = findDuplicateLeaf(active, getLeavesOfType);
    expect(result).toBe(existing);
  });

  test("returns null when same file is in different pane", () => {
    const existing = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1" });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-2" });
    const getLeavesOfType = () => [existing, active];

    const result = findDuplicateLeaf(active, getLeavesOfType);
    expect(result).toBeNull();
  });

  test("returns null when no duplicate exists", () => {
    const existing = makeLeaf("notes/other.md", { id: "leaf-1", parentId: "pane-1" });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1" });
    const getLeavesOfType = () => [existing, active];

    const result = findDuplicateLeaf(active, getLeavesOfType);
    expect(result).toBeNull();
  });

  test("returns duplicate even when active leaf is pinned", () => {
    const existing = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1" });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1", pinned: true });
    const getLeavesOfType = () => [existing, active];

    const result = findDuplicateLeaf(active, getLeavesOfType);
    expect(result).toBe(existing);
  });

  test("prefers pinned existing leaf over unpinned", () => {
    const unpinned = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1", pinned: false });
    const pinned = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1", pinned: true });
    const active = makeLeaf("notes/test.md", { id: "leaf-3", parentId: "pane-1" });
    const getLeavesOfType = () => [unpinned, pinned, active];

    const result = findDuplicateLeaf(active, getLeavesOfType);
    expect(result).toBe(pinned);
  });

  test("returns null for non-markdown view", () => {
    const active = makeNonMarkdownLeaf({ id: "leaf-1", parentId: "pane-1" });
    const getLeavesOfType = () => [active];

    const result = findDuplicateLeaf(active, getLeavesOfType);
    expect(result).toBeNull();
  });
});

describe("closeDuplicateLeaf", () => {
  test("uses history.back() when history exists", () => {
    const duplicate = makeLeaf("notes/test.md", { backHistory: [{ some: "entry" }] });
    const target = makeLeaf("notes/test.md");
    const setActiveLeaf = vi.fn();

    closeDuplicateLeaf(duplicate, target, setActiveLeaf);

    expect(setActiveLeaf).toHaveBeenCalledWith(target, { focus: true });
    expect(duplicate.history.back).toHaveBeenCalled();
    expect(duplicate.detach).not.toHaveBeenCalled();
  });

  test("uses detach() when no history exists", () => {
    const duplicate = makeLeaf("notes/test.md", { backHistory: [] });
    const target = makeLeaf("notes/test.md");
    const setActiveLeaf = vi.fn();

    closeDuplicateLeaf(duplicate, target, setActiveLeaf);

    expect(setActiveLeaf).toHaveBeenCalledWith(target, { focus: true });
    expect(duplicate.detach).toHaveBeenCalled();
    expect(duplicate.history.back).not.toHaveBeenCalled();
  });

  test("preserves ephemeral state on target leaf", () => {
    const duplicate = makeLeaf("notes/test.md", { backHistory: [] });
    const target = makeLeaf("notes/test.md");
    const setActiveLeaf = vi.fn();

    closeDuplicateLeaf(duplicate, target, setActiveLeaf);

    expect(target.getEphemeralState).toHaveBeenCalled();
    expect(target.setEphemeralState).toHaveBeenCalledWith({ cursor: { line: 5, ch: 10 }, scroll: 100 });
  });
});

describe("handleTabDedup", () => {
  test("returns true and deduplicates when duplicate found", () => {
    const existing = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1" });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1" });
    const getLeavesOfType = () => [existing, active];
    const setActiveLeaf = vi.fn();

    const result = handleTabDedup(active, getLeavesOfType, setActiveLeaf);

    expect(result).toBe(true);
    expect(setActiveLeaf).toHaveBeenCalledWith(existing, { focus: true });
  });

  test("returns false when no duplicate found", () => {
    const active = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1" });
    const getLeavesOfType = () => [active];
    const setActiveLeaf = vi.fn();

    const result = handleTabDedup(active, getLeavesOfType, setActiveLeaf);

    expect(result).toBe(false);
    expect(setActiveLeaf).not.toHaveBeenCalled();
  });

  test("when active is pinned, closes unpinned duplicate without changing focus", () => {
    const other = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1", pinned: false });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1", pinned: true });
    const getLeavesOfType = () => [other, active];
    const setActiveLeaf = vi.fn();

    const result = handleTabDedup(active, getLeavesOfType, setActiveLeaf);

    expect(result).toBe(true);
    expect(setActiveLeaf).not.toHaveBeenCalled();
    expect(other.detach).toHaveBeenCalled();
  });

  test("when both are pinned, leaves both open", () => {
    const other = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1", pinned: true });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1", pinned: true });
    const getLeavesOfType = () => [other, active];
    const setActiveLeaf = vi.fn();

    const result = handleTabDedup(active, getLeavesOfType, setActiveLeaf);

    expect(result).toBe(false);
    expect(setActiveLeaf).not.toHaveBeenCalled();
    expect(other.detach).not.toHaveBeenCalled();
    expect(active.detach).not.toHaveBeenCalled();
  });

  test("when active is not pinned and other is pinned, focuses pinned and closes active", () => {
    const pinned = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1", pinned: true });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1", pinned: false });
    const getLeavesOfType = () => [pinned, active];
    const setActiveLeaf = vi.fn();

    const result = handleTabDedup(active, getLeavesOfType, setActiveLeaf);

    expect(result).toBe(true);
    expect(setActiveLeaf).toHaveBeenCalledWith(pinned, { focus: true });
    expect(active.detach).toHaveBeenCalled();
  });

  test("skips processing when leaf is already being processed (re-entrancy guard)", () => {
    const existing = makeLeaf("notes/test.md", { id: "leaf-1", parentId: "pane-1" });
    const active = makeLeaf("notes/test.md", { id: "leaf-2", parentId: "pane-1" });

    // Simulate re-entrancy: the setActiveLeaf callback calls handleTabDedup again
    let reentrantResult: boolean | undefined;
    const getLeavesOfType = () => [existing, active];
    const setActiveLeaf = vi.fn().mockImplementation(() => {
      // This simulates the secondary active-leaf-change firing for the same leaf
      reentrantResult = handleTabDedup(active, getLeavesOfType, setActiveLeaf);
    });

    const result = handleTabDedup(active, getLeavesOfType, setActiveLeaf);

    expect(result).toBe(true);
    expect(reentrantResult).toBe(false); // Re-entrant call skipped
  });
});
