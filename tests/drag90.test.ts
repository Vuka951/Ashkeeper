import { test, expect } from "vitest";
import { checkFileDrop, boardLink } from "../src/components/chat/shelfDrag";
import { playlist } from "../src/lib/utils/playlist";
import type { Artwork } from "../src/lib/queries/useCanvas";
import type { Attachment } from "../src/lib/types/chat";
test("external drops respect existing attachments and Library and reject unsupported media before decoding", () => {
  const png = { name: "map.png", size: 1, type: "image/png" } as File;
  const doc = { name: "doc.txt", size: 5, type: "text/plain" } as File;
  const original: Attachment = {
    name: "existing",
    text: "",
    images: [{ name: "map", thumb: "", id: "a" }],
  };
  expect(() => checkFileDrop([png], original, true)).not.toThrow();
  expect(() => checkFileDrop([doc], null, true)).not.toThrow();
  expect(() => checkFileDrop([png, doc], null, true)).toThrow("separately");
  expect(() => checkFileDrop([doc], original, true)).toThrow("Remove");
  expect(() => checkFileDrop([png], null, false)).toThrow("Library");
  expect(() => checkFileDrop([png, png, png, png], original, true)).toThrow(
    "four",
  );
  expect(() =>
    checkFileDrop([{ ...doc, size: 20_000_001 } as File], null, true),
  ).toThrow("20 MB");
  expect(() =>
    checkFileDrop([{ ...doc, name: "sound.wav" } as File], null, true),
  ).toThrow("Studio");
  expect(() => checkFileDrop([], null, true)).toThrow("individual");
});
test("board links require project membership, matching seeds, unique IDs and saved media", () => {
  const take = {
    id: 1,
    kind: "sfx" as const,
    prompt: "Wind",
    seconds: 3,
    seed: 8,
    created: 8,
    elapsed: 0,
  };
  const art = { id: 1, request: { seed: 3 } } as Artwork;
  expect(boardLink(art, [art], [take], ["audio:1"])).toBe("image:1");
  expect(boardLink(take, [art], [take], ["image:1"])).toBe("audio:1");
  expect(
    boardLink({ ...take, transient: "audio" }, [art], [take], []),
  ).toBeUndefined();
  expect(boardLink({ ...take, seed: 2 }, [art], [take], [])).toBeUndefined();
  expect(boardLink(art, [], [take], [])).toBeUndefined();
  expect(boardLink(art, [art], [take], ["image:1"])).toBeUndefined();
});
test("playlist tolerates invalid, duplicate and private media IDs", () => {
  expect(playlist("[2,4,0,2,-1,null,7]")).toEqual([2, 4, 7]);
  expect(playlist("invalid")).toEqual([]);
});
