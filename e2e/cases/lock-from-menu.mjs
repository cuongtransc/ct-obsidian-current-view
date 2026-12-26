// Locking and unlocking from the file menu. The items are taken from the event, so that no native menu opens.
import { equal, expectMode, open } from "../helpers.mjs";

const NOTE = "free.md";
const menu = (o, click = null) => o.evaluate(`const items=[];
  // A stand-in Menu: records titles and handlers, and lets every other call chain.
  const chain=(own)=>{const p=new Proxy(own,{get:(x,k)=>k==="then"?undefined:x[k]??(()=>p)}); return p};
  const m=chain({items:[],addItem:(f)=>{const i={}, p=chain({setTitle:(x)=>(i.title=x,p),onClick:(x)=>(i.run=x,p)}); f(p); items.push(i); return m}});
  app.workspace.trigger("file-menu", m, app.vault.getFileByPath("${NOTE}"), "file-explorer-context-menu", null);
  const click=${JSON.stringify(click)}; if(click) await items.find(i=>i.title===click).run();
  return items.map(i=>i.title).filter(x=>/lock/i.test(x??""))`);
const badges = (o) => o.evaluate(`return app.workspace.getLeavesOfType("file-explorer")[0].view.fileItems["${NOTE}"].selfEl.querySelectorAll(".current-view-lock svg").length`);

export default async (t) => {
  const o = await t.start();
  await t.until("file explorer", () => o.evaluate(`await app.workspace.getLeavesOfType("file-explorer")[0]?.loadIfDeferred?.(); return !!app.workspace.getLeavesOfType("file-explorer")[0]?.view.fileItems?.["${NOTE}"]`), 5000);
  equal("badge before", await badges(o), 0);
  equal("items of a free note", await menu(o, "Lock Readonly"), ["Lock Reading", "Lock Live", "Lock Readonly"]);
  await t.until("badge", async () => (await badges(o)) === 1, 3000);
  await open(o, NOTE);
  await expectMode(t, o, NOTE, "reading");
  equal("items of a locked note", await menu(o, "Unlock"), ["Lock Reading", "Lock Live", "Unlock"]);
  await expectMode(t, o, NOTE, "live");
  equal("badge after", await badges(o), 0);
  equal("errors", o.logs.filter((l) => l.startsWith("exception")), []);
};
