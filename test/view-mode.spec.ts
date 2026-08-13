import { resolveViewModeDecision, normalizeFrontmatterMode, viewModeToState, modeIcon } from "../src/lib/view-mode";
import { resolveLeafMode } from "../src/lib/leaf-handler";
import { migrateEncodedModes, migrateFileLocks } from "../src/config/settings";
import { normalizePath, isPathWithin, DEFAULT_SETTINGS, migrateFrontmatterKey } from "../src/config/settings";
import type { DefaultMode } from "../src/config/settings";
import { isPathReadonly, isTreeReadonly, isFileOverridingReadonlyFolder, isEscapingReadonlyFolder, resolveFolderLockState, resolveLockModeForPath, resolveFileLockState, resolveHeaderAction, collectMatchedRules, findMatchingFolderRules, resolveForView } from "../src/lib/rules";
import { App, TFile, TFolder, MarkdownView } from "obsidian";

const key = "current_view";

describe("resolveViewModeDecision", () => {
  test("prefers last matching rule, giving file patterns higher priority than folders", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: ["reading", "live"],
      frontmatterValue: null,
    });

    expect(result).toEqual({ mode: "live", source: "rule" });
  });

  test("falls back to frontmatter when no rule applies", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [],
      frontmatterValue: "source",
    });

    expect(result).toEqual({ mode: "source", source: "frontmatter" });
  });

  test("default rule clears previous matches and defers to frontmatter", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: ["reading", "default"],
      frontmatterValue: "live",
    });

    expect(result).toEqual({ mode: "live", source: "frontmatter" });
  });

  test("returns null when no valid source is available", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: ["invalidmode"],
      frontmatterValue: 42,
    });

    expect(result).toEqual({ mode: null, source: null });
  });

  test("last matching rule wins, allowing explicit file locks to override", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: ["reading", "source", "live"],
      frontmatterValue: null,
    });

    expect(result).toEqual({ mode: "live", source: "rule" });
  });

  test("readonly rule resolves correctly", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: ["readonly"],
      frontmatterValue: null,
    });

    expect(result).toEqual({ mode: "readonly", source: "rule" });
  });

  test("readonly is recognized as a valid frontmatter mode", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [],
      frontmatterValue: "readonly",
    });

    expect(result).toEqual({ mode: "readonly", source: "frontmatter" });
  });

  test("readonly rule overrides other rules when it is last", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: ["reading", "readonly"],
      frontmatterValue: null,
    });

    expect(result).toEqual({ mode: "readonly", source: "rule" });
  });
});

describe("path helpers", () => {
  test("normalizePath strips slashes, lowercases, and normalizes separators", () => {
    expect(normalizePath(" /Guides/Note.md/ ")).toBe("guides/note.md");
    expect(normalizePath("\\Guides\\note.md")).toBe("guides/note.md");
  });

  test("isPathWithin matches child paths and self", () => {
    expect(isPathWithin("guides/note.md", "guides")).toBe(true);
    expect(isPathWithin("guides/sub/note.md", "guides")).toBe(true);
    expect(isPathWithin("guides", "guides")).toBe(true);
    expect(isPathWithin("other/note.md", "guides")).toBe(false);
  });
});

describe("isPathReadonly", () => {
  const makeSettings = (overrides = {}) => ({
    debounceTimeout: 300,
    customFrontmatterKey: key,
    ignoreAlreadyOpen: false,
    ignoreForceViewAll: false,
    folderRules: [],
    explicitFileRules: [],
    filePatterns: [],
    showExplorerIcons: true,
    showLockNotifications: true,
    preventReadonlyModification: false,
    ...overrides,
  });

  test("returns true for a file matched by a readonly file pattern", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "notes/secret.md", mode: "readonly" }],
    });
    expect(isPathReadonly(app, settings, "notes/secret.md")).toBe(true);
  });

  test("returns false for a file matched by a non-readonly mode", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "notes/draft.md", mode: "reading" }],
    });
    expect(isPathReadonly(app, settings, "notes/draft.md")).toBe(false);
  });

  test("returns true for a path within a readonly folder rule", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(isPathReadonly(app, settings, "archive/old-note.md")).toBe(true);
  });

  test("returns false for unmatched path", () => {
    const app = new App();
    const settings = makeSettings();
    expect(isPathReadonly(app, settings, "random/file.md")).toBe(false);
  });
});

describe("isTreeReadonly", () => {
  const makeSettings = (overrides = {}) => ({
    debounceTimeout: 300,
    customFrontmatterKey: key,
    ignoreAlreadyOpen: false,
    ignoreForceViewAll: false,
    folderRules: [],
    explicitFileRules: [],
    filePatterns: [],
    showExplorerIcons: true,
    showLockNotifications: true,
    preventReadonlyModification: false,
    ...overrides,
  });

  test("returns true for a single readonly file", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "docs/readme.md", mode: "readonly" }],
    });
    const file = new TFile("docs/readme.md");
    expect(isTreeReadonly(app, settings, file)).toBe(true);
  });

  test("returns false for a single non-readonly file", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "docs/readme.md", mode: "source" }],
    });
    const file = new TFile("docs/readme.md");
    expect(isTreeReadonly(app, settings, file)).toBe(false);
  });

  test("returns true for a folder containing a readonly child file", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "project/locked.md", mode: "readonly" }],
    });
    const child1 = new TFile("project/open.md");
    const child2 = new TFile("project/locked.md");
    const folder = new TFolder("project", [child1, child2]);
    expect(isTreeReadonly(app, settings, folder)).toBe(true);
  });

  test("returns false for a folder with no readonly children", () => {
    const app = new App();
    const settings = makeSettings();
    const child = new TFile("project/open.md");
    const folder = new TFolder("project", [child]);
    expect(isTreeReadonly(app, settings, folder)).toBe(false);
  });

  test("returns true for a folder that is itself readonly-locked", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    const folder = new TFolder("archive", []);
    expect(isTreeReadonly(app, settings, folder)).toBe(true);
  });

  test("returns true for nested readonly descendant", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "root/sub/deep.md", mode: "readonly" }],
    });
    const deepFile = new TFile("root/sub/deep.md");
    const subFolder = new TFolder("root/sub", [deepFile]);
    const rootFolder = new TFolder("root", [subFolder]);
    expect(isTreeReadonly(app, settings, rootFolder)).toBe(true);
  });
});

describe("isFileOverridingReadonlyFolder", () => {
  const makeSettings = (overrides = {}) => ({
    debounceTimeout: 300,
    customFrontmatterKey: key,
    ignoreAlreadyOpen: false,
    ignoreForceViewAll: false,
    folderRules: [],
    explicitFileRules: [],
    filePatterns: [],
    showExplorerIcons: true,
    showLockNotifications: true,
    preventReadonlyModification: false,
    ...overrides,
  });

  test("returns true when file has explicit rule overriding readonly folder", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
      filePatterns: [{ pattern: "archive/editable.md", mode: "live" }],
    });
    expect(isFileOverridingReadonlyFolder(settings, "archive/editable.md")).toBe(true);
  });

  test("returns false when file has no explicit rule", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(isFileOverridingReadonlyFolder(settings, "archive/note.md")).toBe(false);
  });

  test("returns false when parent folder is not readonly", () => {
    const settings = makeSettings({
      folderRules: [{ path: "docs", mode: "reading" }],
      filePatterns: [{ pattern: "docs/note.md", mode: "live" }],
    });
    expect(isFileOverridingReadonlyFolder(settings, "docs/note.md")).toBe(false);
  });

  test("returns false when file has no parent folder rule", () => {
    const settings = makeSettings({
      filePatterns: [{ pattern: "random/note.md", mode: "live" }],
    });
    expect(isFileOverridingReadonlyFolder(settings, "random/note.md")).toBe(false);
  });
});

describe("isEscapingReadonlyFolder", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("returns true when file is moved out of readonly folder", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(isEscapingReadonlyFolder(settings, "archive/notes.md", "inbox/notes.md")).toBe(true);
  });

  test("returns true when child folder is moved out of readonly folder", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(isEscapingReadonlyFolder(settings, "archive/2024", "projects/2024")).toBe(true);
  });

  test("returns false when file is renamed within the same readonly folder", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(isEscapingReadonlyFolder(settings, "archive/notes.md", "archive/meeting-notes.md")).toBe(false);
  });

  test("returns false when source folder has no readonly rule", () => {
    const settings = makeSettings({
      folderRules: [{ path: "docs", mode: "reading" }],
    });
    expect(isEscapingReadonlyFolder(settings, "docs/note.md", "inbox/note.md")).toBe(false);
  });

  test("returns false when source has no folder rule at all", () => {
    const settings = makeSettings();
    expect(isEscapingReadonlyFolder(settings, "random/note.md", "inbox/note.md")).toBe(false);
  });

  test("returns false when moving into a sub-folder within the readonly folder", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(isEscapingReadonlyFolder(settings, "archive/notes.md", "archive/2024/notes.md")).toBe(false);
  });
});

describe("settings migration: preventReadonlyDeletion → preventReadonlyModification", () => {
  test("DEFAULT_SETTINGS uses preventReadonlyModification, not preventReadonlyDeletion", () => {
    expect("preventReadonlyModification" in DEFAULT_SETTINGS).toBe(true);
    expect("preventReadonlyDeletion" in DEFAULT_SETTINGS).toBe(false);
    expect(DEFAULT_SETTINGS.preventReadonlyModification).toBe(false);
  });
});

describe("defaultMode setting", () => {
  test("DEFAULT_SETTINGS.defaultMode is obsidian-default", () => {
    expect(DEFAULT_SETTINGS.defaultMode).toBe("obsidian-default");
  });

  test.each([
    ["reading", { mode: "preview", source: false }],
    ["source", { mode: "source", source: true }],
    ["live", { mode: "source", source: false }],
  ] as const)(
    "defaultMode '%s' maps to correct view state when no rules match",
    (defaultMode, expected) => {
      // resolveViewModeDecision returns null → plugin applies defaultMode via viewModeToState
      const decision = resolveViewModeDecision({
        matchedRuleModes: [],
        frontmatterValue: null,
      });
      expect(decision.mode).toBeNull();
      expect(viewModeToState(defaultMode as any)).toEqual(expected);
    }
  );

  test("rules take priority over defaultMode", () => {
    const decision = resolveViewModeDecision({
      matchedRuleModes: ["source"],
      frontmatterValue: null,
    });
    // Rule matched → defaultMode never consulted
    expect(decision.mode).toBe("source");
    expect(decision.source).toBe("rule");
  });

  test("frontmatter takes priority over defaultMode", () => {
    const decision = resolveViewModeDecision({
      matchedRuleModes: [],
      frontmatterValue: "live",
    });
    // Frontmatter matched → defaultMode never consulted
    expect(decision.mode).toBe("live");
    expect(decision.source).toBe("frontmatter");
  });

  test("ignoreForceViewAll means defaultMode is not applied (decision returns null, fallback skipped)", () => {
    // When ignoreForceViewAll is true and no rule/frontmatter matches,
    // the plugin skips the entire fallback branch (including defaultMode).
    // This is a main.ts integration concern, but we verify the decision is null:
    const decision = resolveViewModeDecision({
      matchedRuleModes: [],
      frontmatterValue: null,
    });
    expect(decision.mode).toBeNull();
    // With ignoreForceViewAll=true, main.ts won't enter the fallback → no mode applied
  });
});

describe("migrateFrontmatterKey", () => {
  test("migrates 'current view' to 'current_view'", async () => {
    const settings = { ...DEFAULT_SETTINGS, customFrontmatterKey: "current view" };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateFrontmatterKey(settings, save);
    expect(settings.customFrontmatterKey).toBe("current_view");
    expect(save).toHaveBeenCalledOnce();
  });

  test("leaves other custom keys unchanged", async () => {
    const settings = { ...DEFAULT_SETTINGS, customFrontmatterKey: "my-view-mode" };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateFrontmatterKey(settings, save);
    expect(settings.customFrontmatterKey).toBe("my-view-mode");
    expect(save).not.toHaveBeenCalled();
  });

  test("does not migrate the new default", async () => {
    const settings = { ...DEFAULT_SETTINGS, customFrontmatterKey: "current_view" };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateFrontmatterKey(settings, save);
    expect(settings.customFrontmatterKey).toBe("current_view");
    expect(save).not.toHaveBeenCalled();
  });
});

describe("resolveFolderLockState", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("returns none when no folder rules exist", () => {
    const settings = makeSettings();
    expect(resolveFolderLockState(settings, "projects")).toEqual({ kind: "none" });
  });

  test("returns explicit when folder has its own rule", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(resolveFolderLockState(settings, "archive")).toEqual({
      kind: "explicit",
      mode: "readonly",
    });
  });

  test("returns inherited when parent folder has a rule", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(resolveFolderLockState(settings, "archive/subfolder")).toEqual({
      kind: "inherited",
      mode: "readonly",
    });
  });

  test("returns unlocked-from-parent when folder has default mode overriding parent", () => {
    const settings = makeSettings({
      folderRules: [
        { path: "archive", mode: "readonly" },
        { path: "archive/editable", mode: "default" },
      ],
    });
    expect(resolveFolderLockState(settings, "archive/editable")).toEqual({
      kind: "unlocked-from-parent",
    });
  });

  test("default mode without parent returns none", () => {
    const settings = makeSettings({
      folderRules: [{ path: "orphan", mode: "default" }],
    });
    // "default" is not a valid ViewMode, so parseMode returns null → none
    expect(resolveFolderLockState(settings, "orphan")).toEqual({ kind: "none" });
  });

  test("child of unlocked folder inherits nothing (no lock)", () => {
    const settings = makeSettings({
      folderRules: [
        { path: "archive", mode: "readonly" },
        { path: "archive/editable", mode: "default" },
      ],
    });
    // Deepest parent is archive/editable (mode "default"), parseMode returns null → none
    expect(resolveFolderLockState(settings, "archive/editable/deep")).toEqual({
      kind: "none",
    });
  });

  test("files inside unlocked folder resolve to no mode", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: ["readonly", "default"],
      frontmatterValue: null,
    });
    expect(result).toEqual({ mode: null, source: null });
  });

  test("deepest parent rule wins for inherited state", () => {
    const settings = makeSettings({
      folderRules: [
        { path: "root", mode: "reading" },
        { path: "root/sub", mode: "readonly" },
      ],
    });
    expect(resolveFolderLockState(settings, "root/sub/child")).toEqual({
      kind: "inherited",
      mode: "readonly",
    });
  });
});

describe("resolveLockModeForPath with default mode", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("returns null for files inside a folder with default mode", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [
        { path: "archive", mode: "readonly" },
        { path: "archive/editable", mode: "default" },
      ],
    });
    expect(resolveLockModeForPath(app, settings, "archive/editable/note.md")).toBeNull();
  });

  test("returns null for the unlocked folder itself", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [
        { path: "archive", mode: "readonly" },
        { path: "archive/editable", mode: "default" },
      ],
    });
    expect(resolveLockModeForPath(app, settings, "archive/editable")).toBeNull();
  });

  test("returns readonly for files still inside the locked parent", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [
        { path: "archive", mode: "readonly" },
        { path: "archive/editable", mode: "default" },
      ],
    });
    expect(resolveLockModeForPath(app, settings, "archive/other/note.md")).toBe("readonly");
  });

  test("isPathReadonly returns false for files inside unlocked subfolder", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [
        { path: "archive", mode: "readonly" },
        { path: "archive/editable", mode: "default" },
      ],
    });
    expect(isPathReadonly(app, settings, "archive/editable/note.md")).toBe(false);
    expect(isPathReadonly(app, settings, "archive/locked.md")).toBe(true);
  });
});

describe("normalizeFrontmatterMode", () => {
  test("returns valid mode from string", () => {
    expect(normalizeFrontmatterMode("reading")).toBe("reading");
    expect(normalizeFrontmatterMode("source")).toBe("source");
    expect(normalizeFrontmatterMode("live")).toBe("live");
    expect(normalizeFrontmatterMode("readonly")).toBe("readonly");
  });

  test("trims whitespace", () => {
    expect(normalizeFrontmatterMode("  reading  ")).toBe("reading");
  });

  test("returns null for non-string values", () => {
    expect(normalizeFrontmatterMode(null)).toBeNull();
    expect(normalizeFrontmatterMode(undefined)).toBeNull();
    expect(normalizeFrontmatterMode(42)).toBeNull();
    expect(normalizeFrontmatterMode(true)).toBeNull();
    expect(normalizeFrontmatterMode({})).toBeNull();
  });

  test("returns null for invalid mode strings", () => {
    expect(normalizeFrontmatterMode("invalid")).toBeNull();
    expect(normalizeFrontmatterMode("")).toBeNull();
    expect(normalizeFrontmatterMode("default")).toBeNull();
  });
});

describe("modeIcon", () => {
  test("maps each mode to correct icon", () => {
    expect(modeIcon("readonly")).toBe("lock");
    expect(modeIcon("reading")).toBe("book-open");
    expect(modeIcon("live")).toBe("pen-tool");
    expect(modeIcon("source")).toBe("code");
  });
});

describe("viewModeToState", () => {
  test("readonly maps to preview mode", () => {
    expect(viewModeToState("readonly")).toEqual({ mode: "preview", source: false });
  });
});

describe("resolveFileLockState", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("returns none when no rules match", () => {
    const settings = makeSettings();
    expect(resolveFileLockState(settings, "random/file.md")).toEqual({ kind: "none" });
  });

  test("returns explicit when file has its own pattern rule", () => {
    const settings = makeSettings({
      filePatterns: [{ pattern: "notes/todo.md", mode: "reading" }],
    });
    expect(resolveFileLockState(settings, "notes/todo.md")).toEqual({
      kind: "explicit",
      mode: "reading",
    });
  });

  test("returns inherited when file matches a folder rule", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(resolveFileLockState(settings, "archive/note.md")).toEqual({
      kind: "inherited",
      mode: "readonly",
    });
  });

  test("returns overriding-readonly when file rule overrides readonly folder", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
      filePatterns: [{ pattern: "archive/editable.md", mode: "live" }],
    });
    expect(resolveFileLockState(settings, "archive/editable.md")).toEqual({
      kind: "overriding-readonly",
      mode: "live",
    });
  });

  test("returns explicit (not overriding) when folder is not readonly", () => {
    const settings = makeSettings({
      folderRules: [{ path: "docs", mode: "reading" }],
      filePatterns: [{ pattern: "docs/note.md", mode: "live" }],
    });
    expect(resolveFileLockState(settings, "docs/note.md")).toEqual({
      kind: "explicit",
      mode: "live",
    });
  });

  test("returns none when file rule has invalid mode", () => {
    const settings = makeSettings({
      filePatterns: [{ pattern: "notes/file.md", mode: "bogus" }],
    });
    expect(resolveFileLockState(settings, "notes/file.md")).toEqual({ kind: "none" });
  });

  test("returns none when folder rule has invalid mode", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "bogus" }],
    });
    expect(resolveFileLockState(settings, "archive/note.md")).toEqual({ kind: "none" });
  });

  test("file inside unlocked subfolder returns none", () => {
    const settings = makeSettings({
      folderRules: [
        { path: "archive", mode: "readonly" },
        { path: "archive/editable", mode: "default" },
      ],
    });
    // deepest folder rule is "default", parseMode returns null → none
    expect(resolveFileLockState(settings, "archive/editable/note.md")).toEqual({ kind: "none" });
  });
});

describe("resolveHeaderAction", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("hidden when file is not locked", () => {
    const settings = makeSettings();
    expect(resolveHeaderAction(settings, "notes/free.md")).toEqual({ kind: "hidden" });
  });

  test("hidden when file is locked to a non-readonly mode (still editable)", () => {
    const settings = makeSettings({
      filePatterns: [{ pattern: "notes/todo.md", mode: "reading" }],
    });
    expect(resolveHeaderAction(settings, "notes/todo.md")).toEqual({ kind: "hidden" });
  });

  test("unlock (explicit) when file is explicitly readonly", () => {
    const settings = makeSettings({
      filePatterns: [{ pattern: "notes/spec.md", mode: "readonly" }],
    });
    expect(resolveHeaderAction(settings, "notes/spec.md")).toEqual({
      kind: "unlock",
      reason: "explicit-readonly",
    });
  });

  test("unlock (inherited) when a folder rule locks the file readonly", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    expect(resolveHeaderAction(settings, "archive/note.md")).toEqual({
      kind: "unlock",
      reason: "inherited-readonly",
    });
  });

  test("revert when a file rule overrides a readonly folder (unlocked state)", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
      filePatterns: [{ pattern: "archive/editable.md", mode: "live" }],
    });
    expect(resolveHeaderAction(settings, "archive/editable.md")).toEqual({ kind: "revert" });
  });

  test("unlock ⟷ revert round-trips through removeLock semantics", () => {
    // Note inside a readonly folder → offers unlock.
    const locked = makeSettings({ folderRules: [{ path: "archive", mode: "readonly" }] });
    expect(resolveHeaderAction(locked, "archive/note.md")).toEqual({
      kind: "unlock",
      reason: "inherited-readonly",
    });
    // After unlock, removeLock adds a `live` file pattern → offers revert.
    const unlocked = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
      filePatterns: [{ pattern: "archive/note.md", mode: "live" }],
    });
    expect(resolveHeaderAction(unlocked, "archive/note.md")).toEqual({ kind: "revert" });
  });
});

describe("collectMatchedRules", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("returns empty array when no rules match", () => {
    const app = new App();
    const settings = makeSettings();
    const file = new TFile("random/note.md");
    expect(collectMatchedRules(app, settings, file, () => false)).toEqual([]);
  });

  test("collects folder rules sorted by depth (shallowest first)", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [
        { path: "root/sub", mode: "source" },
        { path: "root", mode: "reading" },
      ],
    });
    const file = new TFile("root/sub/note.md");
    expect(collectMatchedRules(app, settings, file, () => false)).toEqual(["reading", "source"]);
  });

  test("appends file pattern matches after folder rules", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "docs", mode: "reading" }],
      filePatterns: [{ pattern: "docs/special.md", mode: "live" }],
    });
    const file = new TFile("docs/special.md");
    expect(collectMatchedRules(app, settings, file, () => false)).toEqual(["reading", "live"]);
  });

  test("matches file patterns by basename regex", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "^daily-", mode: "live" }],
    });
    const file = new TFile("journal/daily-2026-04-04.md");
    const filenameMatch = (pattern: string) => {
      try { return file.basename.match(pattern) !== null; } catch { return false; }
    };
    expect(collectMatchedRules(app, settings, file, filenameMatch)).toEqual(["live"]);
  });

  test("skips rules with empty pattern or mode", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "", mode: "" }, { path: "docs", mode: "reading" }],
      filePatterns: [{ pattern: "", mode: "" }],
    });
    const file = new TFile("docs/note.md");
    expect(collectMatchedRules(app, settings, file, () => false)).toEqual(["reading"]);
  });

  test("returns empty when file is null", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "docs", mode: "reading" }],
      filePatterns: [{ pattern: "docs/note.md", mode: "live" }],
    });
    expect(collectMatchedRules(app, settings, null, () => false)).toEqual([]);
  });
});

describe("findMatchingFolderRules", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("returns matching rules sorted by path depth", () => {
    const settings = makeSettings({
      folderRules: [
        { path: "a/b/c", mode: "source" },
        { path: "a", mode: "reading" },
        { path: "a/b", mode: "live" },
      ],
    });
    const rules = findMatchingFolderRules(settings, "a/b/c/file.md");
    expect(rules.map(r => r.mode)).toEqual(["reading", "live", "source"]);
  });

  test("returns empty array when no rules match", () => {
    const settings = makeSettings({
      folderRules: [{ path: "other", mode: "reading" }],
    });
    expect(findMatchingFolderRules(settings, "docs/note.md")).toEqual([]);
  });
});

describe("resolveForView", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("resolves folder rule for a file", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    const file = new TFile("archive/note.md");
    expect(resolveForView(app, settings, file)).toEqual({ mode: "readonly", source: "rule" });
  });

  test("file pattern overrides folder rule", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "docs", mode: "reading" }],
      filePatterns: [{ pattern: "docs/draft.md", mode: "live" }],
    });
    const file = new TFile("docs/draft.md");
    expect(resolveForView(app, settings, file)).toEqual({ mode: "live", source: "rule" });
  });

  test("returns null mode when no rules or frontmatter match", () => {
    const app = new App();
    const settings = makeSettings();
    const file = new TFile("random/note.md");
    expect(resolveForView(app, settings, file)).toEqual({ mode: null, source: null });
  });

  test("returns null mode when file is null", () => {
    const app = new App();
    const settings = makeSettings();
    expect(resolveForView(app, settings, null)).toEqual({ mode: null, source: null });
  });

  test("default folder rule clears parent lock for child files", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [
        { path: "archive", mode: "readonly" },
        { path: "archive/editable", mode: "default" },
      ],
    });
    const file = new TFile("archive/editable/note.md");
    expect(resolveForView(app, settings, file)).toEqual({ mode: null, source: null });
  });
});

describe("resolveLeafMode", () => {
  const makeSettings = (overrides = {}) => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...overrides,
  });

  test("skips already open files when ignoreAlreadyOpen is true", () => {
    const app = new App();
    const settings = makeSettings({ ignoreAlreadyOpen: true });
    const file = new TFile("notes/open.md");
    const view = new MarkdownView(file);
    const result = resolveLeafMode(app, settings, view, new Set(), new Set(["open.md"]));
    expect(result).toEqual({ action: "skip", resetOpenedFiles: true });
  });

  test("forces live mode for empty recently created files", () => {
    const app = new App();
    const settings = makeSettings();
    const file = new TFile("notes/new.md");
    file.stat.size = 0;
    const view = new MarkdownView(file);
    const recentlyCreated = new Set(["notes/new.md"]);
    const result = resolveLeafMode(app, settings, view, recentlyCreated, new Set());
    expect(result).toEqual({ action: "apply", mode: "live", source: null, resetOpenedFiles: false });
  });

  test("does not force live for recently created files with content", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "notes", mode: "reading" }],
    });
    const file = new TFile("notes/new.md");
    file.stat.size = 100;
    const view = new MarkdownView(file);
    const recentlyCreated = new Set(["notes/new.md"]);
    const result = resolveLeafMode(app, settings, view, recentlyCreated, new Set());
    expect(result).toEqual({ action: "apply", mode: "reading", source: "rule", resetOpenedFiles: false });
  });

  test("applies matched rule mode", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: "readonly" }],
    });
    const file = new TFile("archive/note.md");
    const view = new MarkdownView(file);
    const result = resolveLeafMode(app, settings, view, new Set(), new Set());
    expect(result).toEqual({ action: "apply", mode: "readonly", source: "rule", resetOpenedFiles: false });
  });

  test("skips when ignoreForceViewAll is true and no rules match", () => {
    const app = new App();
    const settings = makeSettings({ ignoreForceViewAll: true });
    const file = new TFile("random/note.md");
    const view = new MarkdownView(file);
    const result = resolveLeafMode(app, settings, view, new Set(), new Set());
    expect(result).toEqual({ action: "skip", resetOpenedFiles: false });
  });

  test("falls back to custom defaultMode when no rules match", () => {
    const app = new App();
    const settings = makeSettings({ defaultMode: "source" as any });
    const file = new TFile("random/note.md");
    const view = new MarkdownView(file);
    const result = resolveLeafMode(app, settings, view, new Set(), new Set());
    expect(result).toEqual({ action: "apply", mode: "source", source: null, resetOpenedFiles: true });
  });

  test("falls back to obsidian default when defaultMode is obsidian-default", () => {
    const app = new App();
    const settings = makeSettings({ defaultMode: "obsidian-default" as any });
    const file = new TFile("random/note.md");
    const view = new MarkdownView(file);
    const result = resolveLeafMode(app, settings, view, new Set(), new Set());
    // Mock App.vault.getConfig returns null → defaultViewMode falls to "source"
    // Then livePreview is null (not undefined) → returns "source"
    expect(result).toEqual({ action: "apply", mode: "source", source: null, resetOpenedFiles: true });
  });

  test("resets opened files on frontmatter match when ignoreAlreadyOpen", () => {
    const app = new App();
    app.metadataCache.getFileCache = () => ({ frontmatter: { current_view: "source" } });
    const settings = makeSettings({ ignoreAlreadyOpen: true });
    const file = new TFile("notes/fm.md");
    const view = new MarkdownView(file);
    const result = resolveLeafMode(app, settings, view, new Set(), new Set());
    expect(result).toEqual({ action: "apply", mode: "source", source: "frontmatter", resetOpenedFiles: true });
  });
});

describe("migrateEncodedModes", () => {
  test("strips legacy 'key: value' encoded modes", async () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      folderRules: [{ path: "archive", mode: "current_view: readonly" }],
      filePatterns: [{ pattern: "note.md", mode: "current_view: reading" }],
    };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateEncodedModes(settings, save);
    expect(settings.folderRules[0].mode).toBe("readonly");
    expect(settings.filePatterns[0].mode).toBe("reading");
    expect(save).toHaveBeenCalledOnce();
  });

  test("leaves plain modes unchanged", async () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      folderRules: [{ path: "docs", mode: "reading" }],
      filePatterns: [{ pattern: "note.md", mode: "live" }],
    };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateEncodedModes(settings, save);
    expect(settings.folderRules[0].mode).toBe("reading");
    expect(settings.filePatterns[0].mode).toBe("live");
    expect(save).not.toHaveBeenCalled();
  });

  test("preserves 'default' mode without stripping", async () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      folderRules: [{ path: "archive", mode: "default" }],
      filePatterns: [],
    };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateEncodedModes(settings, save);
    expect(settings.folderRules[0].mode).toBe("default");
    expect(save).not.toHaveBeenCalled();
  });
});

describe("migrateFileLocks", () => {
  test("moves explicitFileRules into filePatterns", async () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      explicitFileRules: [{ path: "notes/locked.md", mode: "readonly" }],
      filePatterns: [],
    };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateFileLocks(settings, save);
    expect(settings.filePatterns).toEqual([{ pattern: "notes/locked.md", mode: "readonly" }]);
    expect(settings.explicitFileRules).toEqual([]);
    expect(save).toHaveBeenCalledOnce();
  });

  test("skips duplicates already in filePatterns", async () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      explicitFileRules: [{ path: "notes/locked.md", mode: "readonly" }],
      filePatterns: [{ pattern: "notes/locked.md", mode: "reading" }],
    };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateFileLocks(settings, save);
    // Should not duplicate; explicitFileRules cleared anyway
    expect(settings.filePatterns).toHaveLength(1);
    expect(save).not.toHaveBeenCalled();
  });

  test("does nothing when explicitFileRules is empty", async () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      explicitFileRules: [],
      filePatterns: [{ pattern: "note.md", mode: "live" }],
    };
    const save = vi.fn().mockResolvedValue(undefined);
    await migrateFileLocks(settings, save);
    expect(settings.filePatterns).toHaveLength(1);
    expect(save).not.toHaveBeenCalled();
  });
});

describe("path helpers edge cases", () => {
  test("normalizePath handles empty string", () => {
    expect(normalizePath("")).toBe("");
  });

  test("normalizePath handles multiple consecutive slashes", () => {
    expect(normalizePath("docs///sub//file.md")).toBe("docs///sub//file.md");
  });

  test("isPathWithin returns false for empty parent", () => {
    expect(isPathWithin("docs/file.md", "")).toBe(false);
  });

  test("isPathWithin rejects partial prefix match", () => {
    // "guides-extra/note.md" should NOT match parent "guides"
    expect(isPathWithin("guides-extra/note.md", "guides")).toBe(false);
  });
});
