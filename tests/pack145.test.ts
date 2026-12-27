import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "vitest";
import { documentPack } from "../src/lib/utils/documentPack";
import { documentSet } from "../src/lib/utils/files";
test("archive paths are fixed and a private question is absent from the source pack", async () => {
  const file = documentSet(
    ["one", "two"].map((text) => ({
      name: "../same.ts",
      text: "secret\n" + text + "\nprivate",
    })),
  )!;
  const blob = documentPack(file, "confidential line 2 through 2");
  const pack = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  expect(Object.keys(pack)).toEqual([
    "excerpt-1.txt",
    "excerpt-2.txt",
    "index.json",
  ]);
  expect(strFromU8(pack["index.json"])).not.toContain("confidential");
  expect(strFromU8(pack["excerpt-2.txt"])).toBe("2 | two");
});
