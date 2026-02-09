import { resolveViewModeDecision, normalizeFrontmatterMode } from "../src/lib/view-mode";
import { normalizePath, isPathWithin } from "../src/config/settings";
import { isPathReadonly, isTreeReadonly, isFileOverridingReadonlyFolder } from "../src/lib/rules";
import { App, TFile, TFolder } from "obsidian";

const key = "current view";

describe("resolveViewModeDecision", () => {
  test("prefers last matching rule, giving file patterns higher priority than folders", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [`${key}: reading`, `${key}: live`],
      frontmatterValue: null,
      customFrontmatterKey: key,
    });

    expect(result).toEqual({ mode: "live", source: "rule" });
  });

  test("falls back to frontmatter when no rule applies", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [],
      frontmatterValue: "source",
      customFrontmatterKey: key,
    });

    expect(result).toEqual({ mode: "source", source: "frontmatter" });
  });

  test("default rule clears previous matches and defers to frontmatter", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [`${key}: reading`, "default"],
      frontmatterValue: "live",
      customFrontmatterKey: key,
    });

    expect(result).toEqual({ mode: "live", source: "frontmatter" });
  });

  test("returns null when no valid source is available", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: ["invalidkey: live"],
      frontmatterValue: 42,
      customFrontmatterKey: key,
    });

    expect(result).toEqual({ mode: null, source: null });
  });

  test("last matching rule wins, allowing explicit file locks to override", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [`${key}: reading`, `${key}: source`, `${key}: live`],
      frontmatterValue: null,
      customFrontmatterKey: key,
    });

    expect(result).toEqual({ mode: "live", source: "rule" });
  });

  test("readonly rule resolves correctly", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [`${key}: readonly`],
      frontmatterValue: null,
      customFrontmatterKey: key,
    });

    expect(result).toEqual({ mode: "readonly", source: "rule" });
  });

  test("readonly is recognized as a valid frontmatter mode", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [],
      frontmatterValue: "readonly",
      customFrontmatterKey: key,
    });

    expect(result).toEqual({ mode: "readonly", source: "frontmatter" });
  });

  test("readonly rule overrides other rules when it is last", () => {
    const result = resolveViewModeDecision({
      matchedRuleModes: [`${key}: reading`, `${key}: readonly`],
      frontmatterValue: null,
      customFrontmatterKey: key,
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
    preventReadonlyDeletion: false,
    ...overrides,
  });

  test("returns true for a file matched by a readonly file pattern", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "notes/secret.md", mode: `${key}: readonly` }],
    });
    expect(isPathReadonly(app, settings, "notes/secret.md")).toBe(true);
  });

  test("returns false for a file matched by a non-readonly mode", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "notes/draft.md", mode: `${key}: reading` }],
    });
    expect(isPathReadonly(app, settings, "notes/draft.md")).toBe(false);
  });

  test("returns true for a path within a readonly folder rule", () => {
    const app = new App();
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: `${key}: readonly` }],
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
    preventReadonlyDeletion: false,
    ...overrides,
  });

  test("returns true for a single readonly file", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "docs/readme.md", mode: `${key}: readonly` }],
    });
    const file = new TFile("docs/readme.md");
    expect(isTreeReadonly(app, settings, file)).toBe(true);
  });

  test("returns false for a single non-readonly file", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "docs/readme.md", mode: `${key}: source` }],
    });
    const file = new TFile("docs/readme.md");
    expect(isTreeReadonly(app, settings, file)).toBe(false);
  });

  test("returns true for a folder containing a readonly child file", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "project/locked.md", mode: `${key}: readonly` }],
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
      folderRules: [{ path: "archive", mode: `${key}: readonly` }],
    });
    const folder = new TFolder("archive", []);
    expect(isTreeReadonly(app, settings, folder)).toBe(true);
  });

  test("returns true for nested readonly descendant", () => {
    const app = new App();
    const settings = makeSettings({
      filePatterns: [{ pattern: "root/sub/deep.md", mode: `${key}: readonly` }],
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
    preventReadonlyDeletion: false,
    ...overrides,
  });

  test("returns true when file has explicit rule overriding readonly folder", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: `${key}: readonly` }],
      filePatterns: [{ pattern: "archive/editable.md", mode: `${key}: live` }],
    });
    expect(isFileOverridingReadonlyFolder(settings, "archive/editable.md", key)).toBe(true);
  });

  test("returns false when file has no explicit rule", () => {
    const settings = makeSettings({
      folderRules: [{ path: "archive", mode: `${key}: readonly` }],
    });
    expect(isFileOverridingReadonlyFolder(settings, "archive/note.md", key)).toBe(false);
  });

  test("returns false when parent folder is not readonly", () => {
    const settings = makeSettings({
      folderRules: [{ path: "docs", mode: `${key}: reading` }],
      filePatterns: [{ pattern: "docs/note.md", mode: `${key}: live` }],
    });
    expect(isFileOverridingReadonlyFolder(settings, "docs/note.md", key)).toBe(false);
  });

  test("returns false when file has no parent folder rule", () => {
    const settings = makeSettings({
      filePatterns: [{ pattern: "random/note.md", mode: `${key}: live` }],
    });
    expect(isFileOverridingReadonlyFolder(settings, "random/note.md", key)).toBe(false);
  });
});
