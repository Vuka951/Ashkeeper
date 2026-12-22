import { test, expect } from "vitest";
import {
  retain,
  moveLink,
  type Sessions,
} from "../src/lib/utils/workspaceHistory";
import { start, record, step } from "../src/lib/utils/editHistory";
import {
  boardCandidate,
  boardDrag,
  consumeLink,
} from "../src/components/projects/boardDrag";
import type { DragEvent } from "react";
test("Workspace histories retain independent undo and redo across projects", () => {
  const a = record(start("notes"), "changed"),
    b = record(start("library"), "studio");
  let saved = retain(retain([], "a", a), "b", b);
  const undo = step(saved[1].history, false);
  saved = retain(saved, "a", undo);
  expect(saved[0].history.present).toBe("notes");
  expect(saved[1].history).toBe(b);
  expect(step(saved[0].history, true)).toEqual(
    expect.objectContaining({ present: "changed" }),
  );
  const replacement = retain(saved, "a", record(undo, "new branch"));
  expect(replacement[0].history.future).toEqual([]);
});
test("Session histories bound aggregate size and drop obsolete oversized stacks", () => {
  let saved: Sessions<string> = [];
  for (let i = 0; i < 20; i++)
    saved = retain(saved, String(i), record(start("a"), "b"));
  expect(saved).toHaveLength(8);
  const h = record(record(start("x".repeat(900)), "middle"), "next");
  saved = retain(saved, "19", h, 500);
  expect(saved[0].history.past).toEqual(["middle"]);
  expect(saved.reduce((n, r) => n + r.size, 0)).toBeLessThanOrEqual(500);
  saved = retain(saved, "19", record(h, "large".repeat(500)), 500);
  expect(saved.some((s) => s.id === "19")).toBe(false);
});
test("Moving links addresses cards by identity and ignores removed targets", () => {
  const ids = ["new", "a", "b"];
  expect(moveLink(ids, "a", "b")).toEqual(["new", "b", "a"]);
  expect(moveLink(ids, "b", "a")).toEqual(["new", "b", "a"]);
  expect(moveLink(ids, "removed", "a")).toBeUndefined();
  expect(moveLink(ids, "a", "removed")).toBeUndefined();
});
test("Board-only transfers hide titles and cannot be replayed or moved outside the workspace", () => {
  const fields = new Map<string, string>();
  const transfer = {
    get types() {
      return [...fields.keys()];
    },
    setData: (k: string, v: string) => fields.set(k, v),
    getData: (k: string) => fields.get(k),
  } as unknown as DataTransfer;
  const link = boardDrag("coast", "chat:secret");
  link.onDragStart({ dataTransfer: transfer } as DragEvent);
  expect([...fields.values()].join("")).not.toContain("secret");
  expect(boardCandidate(transfer, "coast")).toBe("chat:secret");
  expect(consumeLink(transfer, "woods")).toBeUndefined();
  expect(consumeLink(transfer, "coast")).toBe("chat:secret");
  expect(consumeLink(transfer, "coast")).toBeUndefined();
  const note = boardDrag("coast", "notes", "Meet at the bridge");
  note.onDragStart({ dataTransfer: transfer } as DragEvent);
  expect(transfer.getData("text/plain")).toBe("Meet at the bridge");
  note.onDragEnd();
  expect(boardCandidate(transfer, "coast")).toBeUndefined();
});
