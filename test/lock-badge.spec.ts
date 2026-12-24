import { placeLockBadge } from "../src/ui/lock-badge";

// Minimal stand-in for a title element: records the order of its children.
const fakeTitle = (...children: string[]) => {
  const order = [...children];
  return {
    order,
    prepend: (node: unknown) => { order.unshift(node as string); },
    appendChild: (node: unknown) => { order.push(node as string); return node; },
  };
};

describe("placeLockBadge", () => {
  // The title boxes of File Explorer and Notebook Navigator clip their overflow
  // (one line, ellipsis). A badge after the text is pushed out of the box by a
  // long name and disappears, which is the normal case at phone width.
  test("puts the badge before the name so a long name cannot push it out of the clipped box", () => {
    const title = fakeTitle("label", "suffix");

    placeLockBadge(title as unknown as HTMLElement, "badge" as unknown as HTMLElement);

    expect(title.order).toEqual(["badge", "label", "suffix"]);
  });
});
