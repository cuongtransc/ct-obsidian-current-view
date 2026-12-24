import { placeLockBadge } from "../src/ui/lock-badge";

// Minimal stand-in for a row element: records the order of its children.
const fakeRow = (...children: string[]) => {
  const order = [...children];
  return {
    order,
    appendChild: (node: unknown) => { order.push(node as string); return node; },
    insertBefore: (node: unknown, ref: unknown) => {
      order.splice(order.indexOf(ref as string), 0, node as string);
      return node;
    },
  };
};

const place = (row: ReturnType<typeof fakeRow>, before?: string | null) =>
  placeLockBadge(
    row as unknown as HTMLElement,
    "badge" as unknown as HTMLElement,
    before as unknown as Element | null | undefined
  );

describe("placeLockBadge", () => {
  // The name boxes of File Explorer and Notebook Navigator clip their overflow
  // (one line, ellipsis). A badge after the text inside that box is pushed out
  // by a long name. The badge therefore goes into the row, after the name box,
  // where it forms a status column at the right edge and names stay aligned.
  test("puts the badge at the end of the row, after the name box", () => {
    const row = fakeRow("chevron", "name");

    place(row);

    expect(row.order).toEqual(["chevron", "name", "badge"]);
  });

  test("puts the badge before the note count so the count column stays aligned", () => {
    const row = fakeRow("chevron", "icon", "name", "spacer", "count");

    place(row, "count");

    expect(row.order).toEqual(["chevron", "icon", "name", "spacer", "badge", "count"]);
  });

  test("falls back to the end of the row when there is no count", () => {
    const row = fakeRow("chevron", "icon", "name", "spacer");

    place(row, null);

    expect(row.order).toEqual(["chevron", "icon", "name", "spacer", "badge"]);
  });
});
