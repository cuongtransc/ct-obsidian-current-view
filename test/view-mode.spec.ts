import { resolveViewModeDecision, normalizeFrontmatterMode, viewModeToState } from "../src/lib/view-mode";
import { normalizePath, isPathWithin, DEFAULT_SETTINGS, migrateFrontmatterKey } from "../src/config/settings";
import type { DefaultMode } from "../src/config/settings";
import { isPathReadonly, isTreeReadonly, isFileOverridingReadonlyFolder, isEscapingReadonlyFolder, resolveFolderLockState, resolveLockModeForPath } from "../src/lib/rules";
import { App, TFile, TFolder } from "obsidian";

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
