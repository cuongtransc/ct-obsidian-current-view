import type { App } from "obsidian";

/**
 * The main document plus the document of every element that lives elsewhere.
 *
 * A view is not always in the main document: a pop-out window on desktop and
 * the sidebar on iOS have their own. A search or an observer on the global
 * `document` sees nothing of them.
 */
export const collectDocuments = (
  main: Document,
  elements: Array<{ ownerDocument: Document | null } | null | undefined>
): Document[] => {
  const documents = [main];
  for (const element of elements) {
    const owner = element?.ownerDocument;
    if (owner && !documents.includes(owner)) documents.push(owner);
  }
  return documents;
};

/** Every document that currently holds a workspace view. */
export const workspaceDocuments = (app: App): Document[] => {
  const elements: HTMLElement[] = [];
  app.workspace.iterateAllLeaves((leaf) => {
    if (leaf.view?.containerEl) elements.push(leaf.view.containerEl);
  });
  return collectDocuments(document, elements);
};

/** `querySelectorAll` over several documents. */
export const queryAll = (documents: Document[], selector: string): Element[] =>
  documents.flatMap((doc) => Array.from(doc.querySelectorAll(selector)));
