// Steps shared by the cases; `t` is what obsidian-lab passes to a case, `o` a running Obsidian.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const js = JSON.stringify;

/** For t.start(): changes plugin settings before Obsidian opens. */
export const withSettings = (changes) => (vault) => {
  const file = join(vault, ".obsidian/plugins/ct-current-view/data.json");
  writeFileSync(file, js({ ...JSON.parse(readFileSync(file, "utf8")), ...changes }));
};

export const open = (o, path, newTab = false) =>
  o.evaluate(`await app.workspace.getLeaf(${newTab ? '"tab"' : "false"}).openFile(app.vault.getFileByPath(${js(path)}))`);

/** "reading", "source" or "live" for the active note, null when another note is active. */
export const mode = (o, path) => o.evaluate(`const v=app.workspace.activeLeaf?.view, s=v?.getState();
  return v?.file?.path!==${js(path)} ? null : s.mode==="preview" ? "reading" : s.source ? "source" : "live"`);

/** The mode must be reached and still hold after the plugin's 300 ms debounce. */
export async function expectMode(t, o, path, want) {
  await t.until(`${path} in ${want}`, async () => (await mode(o, path)) === want, 5000)
    .catch(async (e) => { throw new Error(`${e.message}; mode is ${await mode(o, path)}`); });
  await t.sleep(700);
  const now = await mode(o, path);
  if (now !== want) throw new Error(`${path}: ${want} did not last, now ${now}`);
}

export const expectNotice = (t, o, text) =>
  t.until(`notice "${text}"`, () => o.evaluate(`return [...document.querySelectorAll(".notice")].some(n=>n.textContent.includes(${js(text)}))`), 4000);

export const exists = (o, path) => o.evaluate(`return await app.vault.adapter.exists(${js(path)})`);

export function equal(what, got, want) {
  if (js(got) !== js(want)) throw new Error(`${what}: expected ${js(want)}, got ${js(got)}`);
}
