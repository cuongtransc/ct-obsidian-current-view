// Which rule wins when a note opens: file pattern, deepest folder, frontmatter, then Obsidian's default.
import { expectMode, open } from "../helpers.mjs";

export default async (t) => {
  const o = await t.start();
  for (const [path, want] of [
    ["Docs/guide.md", "reading"],
    ["Templates/meeting.md", "source"],
    ["Templates/Free/plain.md", "live"],
    ["2026-01-15.md", "source"],
    ["frontmatter.md", "reading"],
    ["free.md", "live"],
  ]) {
    await open(o, path);
    await expectMode(t, o, path, want);
  }
};
