import { expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { codeBundle } from "../src/lib/utils/codeBundle";
import { readAttachment } from "../src/lib/utils/files";

it("exports validated text and selected changes with fixed archive paths and preserves UTF-8 markers", async () => {
  const file = await readAttachment(
    new File(["\ufeffa\r\nb\r\n"], "../file.ts"),
  );
  const edit = { line: 2, before: "b", after: "c\nd" };
  const archive = unzipSync(
    new Uint8Array(await codeBundle(file, [edit]).arrayBuffer()),
  );
  expect(Object.keys(archive)).toEqual(["revised.txt", "changes.json"]);
  expect(archive["revised.txt"].slice(0, 3)).toEqual(
    new Uint8Array([0xef, 0xbb, 0xbf]),
  );
  expect(strFromU8(archive["revised.txt"].slice(3))).toBe("a\r\nc\r\nd\r\n");
  expect(JSON.parse(strFromU8(archive["changes.json"]))).toMatchObject({
    filename: "../file.ts",
    edits: [edit],
    executed: false,
  });
  expect(() => codeBundle(file, [{ ...edit, before: "stale" }])).toThrow();
});
