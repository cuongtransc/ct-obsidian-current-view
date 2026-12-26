// Opening a note a second time focuses its tab when deduplication is on, and opens another tab when it is off.
import { equal, open, withSettings } from "../helpers.mjs";

const tabs = (o) => o.evaluate('return app.workspace.getLeavesOfType("markdown").map(l=>l.view.file?.path ?? l.getViewState().state?.file).sort()');

async function openTwice(t, o) {
  await open(o, "free.md");
  await open(o, "Docs/guide.md", true);
  await open(o, "free.md", true);
  await t.sleep(1000);
  return tabs(o);
}

export default async (t) => {
  let o = await t.start(withSettings({ deduplicateTabs: true }));
  equal("tabs with deduplication", await openTwice(t, o), ["Docs/guide.md", "free.md"]);
  equal("focused note", await o.evaluate("return app.workspace.activeLeaf.view.file.path"), "free.md");
  o = await t.start(withSettings({ deduplicateTabs: false }));
  await o.evaluate('app.workspace.detachLeavesOfType("markdown")');
  equal("tabs without deduplication", await openTwice(t, o), ["Docs/guide.md", "free.md", "free.md"]);
};
