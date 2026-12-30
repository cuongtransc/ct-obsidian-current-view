// Notebook Navigator, folder icons off: the locks form one column close to the note counts, whatever the count.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { withSettings } from "../helpers.mjs";

const COUNTS = { "Count 0": 0, "Count 3": 3, "Count 17": 17, "Count 128": 128 };

const prepare = (vault) => {
  for (const [folder, count] of Object.entries(COUNTS)) {
    mkdirSync(join(vault, folder));
    for (let i = 0; i < count; i++) writeFileSync(join(vault, folder, `n${i}.md`), "");
  }
  const nn = join(vault, ".obsidian/plugins/notebook-navigator");
  mkdirSync(nn, { recursive: true });
  writeFileSync(join(nn, "data.json"), JSON.stringify({ showFolderIcons: false, showRootFolder: false, startView: "navigation" }));
  withSettings({ folderRules: Object.keys(COUNTS).map((path) => ({ path, mode: "readonly" })) })(vault);
};

/** Per folder: x of the lock's right edge, and the space from it to the digits. */
const measure = (o) => o.evaluate(`return Object.fromEntries(${JSON.stringify(Object.keys(COUNTS))}.flatMap((path) => {
  const row = document.querySelector('.nn-folder[data-path="' + path + '"]');
  const lock = row?.querySelector(".current-view-lock-nn:not(.is-on-icon) svg")?.getBoundingClientRect();
  if (!lock) return [];
  const count = row.querySelector(".nn-navitem-count");
  const digits = document.createRange();
  if (count) digits.selectNodeContents(count);
  return [[path, { text: count?.textContent ?? "", right: lock.right, gap: count ? digits.getBoundingClientRect().left - lock.right : null }]];
}))`);

export default async (t) => {
  const o = await t.start(prepare);
  await o.evaluate('await app.commands.executeCommandById("notebook-navigator:open")');
  let rows;
  await t.until("four locks and their counts", async () => {
    rows = await measure(o);
    return Object.entries(COUNTS).every(([path, n]) => rows[path] && rows[path].text === (n ? String(n) : ""));
  }, 15000).catch((e) => { throw new Error(`${e.message}; rows ${JSON.stringify(rows)}`); });
  t.note(JSON.stringify(rows));

  const rights = Object.values(rows).map((r) => r.right);
  if (Math.max(...rights) - Math.min(...rights) > 0.5) throw new Error(`locks are not in one column: ${rights}`);
  const { "Count 17": two, "Count 128": three } = rows;
  if (two.gap > 15) throw new Error(`lock too far from a two-digit count: ${two.gap}px`);
  if (three.gap < 3) throw new Error(`lock touches a three-digit count: ${three.gap}px`);
};
