// With the protection on, read-only items cannot be deleted or moved out; everything else still can.
import { equal, exists, expectNotice, withSettings } from "../helpers.mjs";

const trash = (o, path) => o.evaluate(`await app.fileManager.trashFile(app.vault.getAbstractFileByPath(${JSON.stringify(path)}))`);
const move = (o, from, to) => o.evaluate(`await app.fileManager.renameFile(app.vault.getAbstractFileByPath(${JSON.stringify(from)}),${JSON.stringify(to)})`);

export default async (t) => {
  let o = await t.start(withSettings({ preventReadonlyModification: true }));
  await trash(o, "Locked/one.md");
  await expectNotice(t, o, "Cannot delete: item is read-only locked");
  equal("locked note kept", await exists(o, "Locked/one.md"), true);
  await trash(o, "Mixed");
  await expectNotice(t, o, "Cannot delete: folder contains read-only locked items");
  equal("folder with a locked note kept", await exists(o, "Mixed/kept.md"), true);
  await move(o, "Locked/one.md", "one.md");
  await expectNotice(t, o, "Cannot move: item is inside a read-only folder");
  equal("locked note not moved", [await exists(o, "Locked/one.md"), await exists(o, "one.md")], [true, false]);

  await trash(o, "Mixed/loose.md");
  equal("free note deleted", await exists(o, "Mixed/loose.md"), false);
  await move(o, "free.md", "Docs/free.md");
  equal("free note moved", await exists(o, "Docs/free.md"), true);

  o = await t.start(withSettings({ preventReadonlyModification: false }));
  await trash(o, "Locked/one.md");
  equal("locked note deleted with the protection off", await exists(o, "Locked/one.md"), false);
};
