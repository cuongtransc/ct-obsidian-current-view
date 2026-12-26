// A read-only note goes back to reading; the title-bar button unlocks one note, and that lasts over a restart.
import { equal, expectMode, expectNotice, open } from "../helpers.mjs";

const NOTE = "Locked/one.md";
const button = (o) => o.evaluate('return [...app.workspace.activeLeaf.view.containerEl.querySelectorAll(".current-view-unlock-action")].map(e=>e.dataset.cvAction)');
const press = (o) => o.evaluate('app.workspace.activeLeaf.view.containerEl.querySelector(".current-view-unlock-action").click()');

export default async (t) => {
  let o = await t.start();
  await open(o, NOTE);
  await expectMode(t, o, NOTE, "reading");
  await o.evaluate('app.commands.executeCommandById("markdown:toggle-preview")');
  await expectNotice(t, o, "locked as read-only");
  await expectMode(t, o, NOTE, "reading");

  equal("button on a locked note", await button(o), ["unlock:inherited-readonly"]);
  await press(o);
  await expectMode(t, o, NOTE, "live");
  equal("button on an unlocked note", await button(o), ["revert"]);

  o = await t.start();
  await open(o, "Locked/two.md");
  await expectMode(t, o, "Locked/two.md", "reading");
  await open(o, NOTE);
  await expectMode(t, o, NOTE, "live");
  await press(o);
  await expectMode(t, o, NOTE, "reading");
};
