import { placeLockBadge, placeFolderBadge, resolveLockBadge, renderLockBadge, fileBadgeHost } from "../src/ui/lock-badge";
import { DEFAULT_SETTINGS } from "../src/config/settings";
import type { CurrentViewSettings } from "../src/config/settings";

// Minimal stand-in for a row element: records the order of its children.
const fakeRow = (...children: string[]) => {
  const order = [...children];
  return {
    order,
    appendChild: (node: unknown) => { order.push(node as string); return node; },
    insertBefore: (node: unknown, ref: unknown) => {
      order.splice(order.indexOf(ref as string), 0, node as string);
      return node;
    },
  };
};

const place = (row: ReturnType<typeof fakeRow>, before?: string | null) =>
  placeLockBadge(
    row as unknown as HTMLElement,
    "badge" as unknown as HTMLElement,
    before as unknown as Element | null | undefined
  );

describe("placeLockBadge", () => {
  // The name boxes of File Explorer and Notebook Navigator clip their overflow
  // (one line, ellipsis). A badge after the text inside that box is pushed out
  // by a long name. The badge therefore goes into the row, after the name box,
  // where it forms a status column at the right edge and names stay aligned.
  test("puts the badge at the end of the row, after the name box", () => {
    const row = fakeRow("chevron", "name");

    place(row);

    expect(row.order).toEqual(["chevron", "name", "badge"]);
  });

  test("puts the badge before the note count so the count column stays aligned", () => {
    const row = fakeRow("chevron", "icon", "name", "spacer", "count");

    place(row, "count");

    expect(row.order).toEqual(["chevron", "icon", "name", "spacer", "badge", "count"]);
  });

  test("falls back to the end of the row when there is no count", () => {
    const row = fakeRow("chevron", "icon", "name", "spacer");

    place(row, null);

    expect(row.order).toEqual(["chevron", "icon", "name", "spacer", "badge"]);
  });
});

// A locked folder locks everything in it. The same badge on every row below it
// hides the rows that matter, so a badge is strong where a lock is set and
// where an item differs from its folder, and dimmed where it is only inherited.
describe("resolveLockBadge", () => {
  const settings = (over: Partial<CurrentViewSettings>): CurrentViewSettings => ({
    ...DEFAULT_SETTINGS,
    folderRules: [],
    filePatterns: [],
    ...over,
  });
  const lockedFolder = settings({ folderRules: [{ path: "Work", mode: "readonly" }] });

  test("marks the folder that carries the rule", () => {
    expect(resolveLockBadge(lockedFolder, "Work", "readonly", "folder")).toEqual({
      icon: "lock",
      label: "Locked readonly",
      inherited: false,
    });
  });

  test("dims the badge of a note that only inherits its folder's lock", () => {
    expect(resolveLockBadge(lockedFolder, "Work/Note.md", "readonly", "file")).toEqual({
      icon: "lock",
      label: "Locked readonly by its folder",
      inherited: true,
    });
  });

  test("dims the badge of a subfolder that only inherits its parent's lock", () => {
    expect(resolveLockBadge(lockedFolder, "Work/Sub", "readonly", "folder")).toEqual({
      icon: "lock",
      label: "Locked readonly by its folder",
      inherited: true,
    });
  });

  test("marks a note unlocked inside a read-only folder", () => {
    const s = settings({
      folderRules: [{ path: "Work", mode: "readonly" }],
      filePatterns: [{ pattern: "Work/Draft.md", mode: "live" }],
    });
    expect(resolveLockBadge(s, "Work/Draft.md", "live", "file")).toEqual({
      icon: "unlock",
      label: "Unlocked for editing",
      inherited: false,
    });
  });

  test("marks a subfolder unlocked from its parent", () => {
    const s = settings({
      folderRules: [
        { path: "Work", mode: "readonly" },
        { path: "Work/Open", mode: "default" },
      ],
    });
    expect(resolveLockBadge(s, "Work/Open", null, "folder")).toEqual({
      icon: "unlock",
      label: "Unlocked from parent",
      inherited: false,
    });
  });

  test("marks a note with its own rule", () => {
    const s = settings({ filePatterns: [{ pattern: "Solo.md", mode: "reading" }] });
    expect(resolveLockBadge(s, "Solo.md", "reading", "file")).toEqual({
      icon: "book-open",
      label: "Locked reading",
      inherited: false,
    });
  });

  test("marks a note locked by its own frontmatter", () => {
    expect(resolveLockBadge(settings({}), "Fm.md", "readonly", "file")).toEqual({
      icon: "lock",
      label: "Locked readonly",
      inherited: false,
    });
  });

  test("leaves a folder whose rule is the default mode unmarked", () => {
    const s = settings({ folderRules: [{ path: "Plain", mode: "default" }] });
    expect(resolveLockBadge(s, "Plain", null, "folder")).toBeNull();
  });

  test("leaves an item with no lock unmarked", () => {
    expect(resolveLockBadge(settings({}), "Free.md", null, "file")).toBeNull();
    expect(resolveLockBadge(settings({}), "Free", null, "folder")).toBeNull();
  });
});

// The decorator runs on every DOM change of the app. Redrawing an unchanged
// badge is itself a DOM change, which made the decorator run forever.
describe("renderLockBadge", () => {
  const fakeBadge = () => {
    const attrs = new Map<string, string>();
    const classes = new Set<string>();
    let html = "";
    let writes = 0;
    return {
      get writes() { return writes; },
      get innerHTML() { return html; },
      set innerHTML(value: string) { html = value; writes += 1; },
      getAttribute: (k: string) => attrs.get(k) ?? null,
      setAttribute: (k: string, v: string) => { attrs.set(k, v); },
      classList: {
        toggle: (c: string, on: boolean) => { if (on) classes.add(c); else classes.delete(c); },
        contains: (c: string) => classes.has(c),
      },
      appendChild: () => { writes += 1; },
      createSvg: () => { writes += 1; },
    };
  };
  const settings: CurrentViewSettings = {
    ...DEFAULT_SETTINGS,
    folderRules: [{ path: "Work", mode: "readonly" }],
    filePatterns: [],
  };

  test("draws the icon once and leaves an unchanged badge alone", () => {
    const badge = fakeBadge();
    const el = badge as unknown as HTMLElement;

    expect(renderLockBadge(settings, el, "Work", "readonly", "folder")).toBe(true);
    const afterFirst = badge.writes;
    expect(afterFirst).toBeGreaterThan(0);

    expect(renderLockBadge(settings, el, "Work", "readonly", "folder")).toBe(true);
    expect(badge.writes).toBe(afterFirst);
  });

  test("redraws when the icon changes", () => {
    const badge = fakeBadge();
    const el = badge as unknown as HTMLElement;

    renderLockBadge(settings, el, "Work", "readonly", "folder");
    const afterFirst = badge.writes;
    const reading = { ...settings, folderRules: [{ path: "Work", mode: "reading" }] };
    renderLockBadge(reading, el, "Work", "reading", "folder");

    expect(badge.writes).toBeGreaterThan(afterFirst);
    expect(badge.getAttribute("aria-label")).toBe("Locked reading");
  });
});

// A Notebook Navigator file row with a thumbnail has a narrower name box, so a
// badge at that box's right edge stands left of the badges of the other rows.
// On such a row the badge goes onto the thumbnail's corner, at the row's edge.
describe("fileBadgeHost", () => {
  const row = (parts: Record<string, unknown>) => ({
    querySelector: (selector: string) => parts[selector] ?? null,
  }) as unknown as Element;

  test("uses the name box on a row without a thumbnail", () => {
    const name = { id: "name" };
    expect(fileBadgeHost(row({ ".nn-file-name": name }))).toBe(name);
  });

  test("uses the thumbnail on a row that has one", () => {
    const name = { id: "name" };
    const thumb = { id: "thumb" };
    expect(fileBadgeHost(row({ ".nn-file-name": name, ".nn-file-thumbnail": thumb }))).toBe(thumb);
  });

  test("returns null when the row has neither", () => {
    expect(fileBadgeHost(row({}))).toBeNull();
  });
});

// In Notebook Navigator a read-only folder carries its lock on the folder icon.
// The badge is the icon's next sibling, not its child: Notebook Navigator
// empties the icon box each time a folder opens or closes.
describe("placeFolderBadge", () => {
  // A row whose nodes know their place in it, and that counts insertions.
  class FakeNode {
    row: FakeRow | null = null;
    private classes = new Set<string>();
    constructor(readonly name: string) {}
    classList = {
      toggle: (c: string, on: boolean) => { if (on) this.classes.add(c); else this.classes.delete(c); },
      contains: (c: string) => this.classes.has(c),
    };
    get parentElement() { return this.row; }
    get nextElementSibling(): FakeNode | null {
      return this.row?.nodes[this.row.nodes.indexOf(this) + 1] ?? null;
    }
  }
  class FakeRow {
    nodes: FakeNode[];
    insertions = 0;
    constructor(...names: string[]) {
      this.nodes = names.map((name) => new FakeNode(name));
      this.nodes.forEach((n) => { n.row = this; });
    }
    get order() { return this.nodes.map((n) => n.name); }
    querySelector(selector: string) {
      return this.nodes.find((n) => selector === `:scope > .nn-navitem-${n.name}`) ?? null;
    }
    insertBefore(n: FakeNode, ref: FakeNode | null) {
      this.nodes = this.nodes.filter((other) => other !== n);
      this.nodes.splice(ref ? this.nodes.indexOf(ref) : this.nodes.length, 0, n);
      n.row = this;
      this.insertions += 1;
    }
    appendChild(n: FakeNode) { this.insertBefore(n, null); }
  }
  const put = (row: FakeRow, badge: FakeNode, icon: string) =>
    placeFolderBadge(row as unknown as HTMLElement, badge as unknown as HTMLElement, icon);

  test("puts the lock of a read-only folder right after the folder icon", () => {
    const row = new FakeRow("chevron", "icon", "name", "spacer", "count");
    const badge = new FakeNode("badge");

    put(row, badge, "lock");

    expect(row.order).toEqual(["chevron", "icon", "badge", "name", "spacer", "count"]);
    expect(badge.classList.contains("is-on-icon")).toBe(true);
  });

  test.each(["unlock", "book-open", "pen-tool", "code"])("keeps the %s badge at the right, before the count", (icon) => {
    const row = new FakeRow("chevron", "icon", "name", "spacer", "count");
    const badge = new FakeNode("badge");

    put(row, badge, icon);

    expect(row.order).toEqual(["chevron", "icon", "name", "spacer", "badge", "count"]);
    expect(badge.classList.contains("is-on-icon")).toBe(false);
  });

  // The decorator runs on every DOM change; an insertion is one, so a badge
  // already in its place must stay untouched or the decorator never stops.
  test.each(["lock", "unlock"])("does not touch a %s badge that is already in place", (icon) => {
    const row = new FakeRow("chevron", "icon", "name", "spacer", "count");
    const badge = new FakeNode("badge");

    put(row, badge, icon);
    put(row, badge, icon);

    expect(row.insertions).toBe(1);
  });

  test("moves the lock to the right when the folder icons are turned off, and back", () => {
    const row = new FakeRow("chevron", "icon", "name", "spacer", "count");
    const badge = new FakeNode("badge");
    put(row, badge, "lock");
    const [icon] = row.nodes.splice(1, 1);

    put(row, badge, "lock");
    expect(row.order).toEqual(["chevron", "name", "spacer", "badge", "count"]);

    row.nodes.splice(1, 0, icon);
    put(row, badge, "lock");
    expect(row.order).toEqual(["chevron", "icon", "badge", "name", "spacer", "count"]);
  });
});
