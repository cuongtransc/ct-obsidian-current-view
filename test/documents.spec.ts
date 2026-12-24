import { collectDocuments } from "../src/lib/documents";

// On iOS the sidebar lives in its own document, and so does a pop-out window
// on desktop. Rows there are invisible to a search of the main document, so
// the decorators work on every document that holds a view.
describe("collectDocuments", () => {
  const doc = (name: string) => ({ name }) as unknown as Document;
  const el = (ownerDocument: Document | null) => ({ ownerDocument }) as unknown as HTMLElement;

  test("returns the main document when no view lives elsewhere", () => {
    const main = doc("main");
    expect(collectDocuments(main, [el(main), el(main)])).toEqual([main]);
  });

  test("adds the document of a view that lives outside the main one", () => {
    const main = doc("main");
    const drawer = doc("drawer");
    expect(collectDocuments(main, [el(main), el(drawer)])).toEqual([main, drawer]);
  });

  test("lists each document once", () => {
    const main = doc("main");
    const drawer = doc("drawer");
    expect(collectDocuments(main, [el(drawer), el(drawer), el(main)])).toEqual([main, drawer]);
  });

  test("skips a view element that has no document", () => {
    const main = doc("main");
    expect(collectDocuments(main, [el(null)])).toEqual([main]);
  });
});
