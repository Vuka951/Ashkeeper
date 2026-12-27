import { expect, test } from "vitest";
import {
  matchSources,
  candidates,
  selectedSources,
} from "../src/lib/utils/sourcePicker";
const file = (name: string, text = "a") => new File([text], name);
test("keeps a small, explicit source selection", async () => {
  const files = candidates([
    file("a.ts"),
    file("secrets.json"),
    file("config.py"),
    file(".env.txt"),
    file("test.bin"),
    file("dist.min.js"),
    file("data.ts", "0".repeat(240001)),
  ]);
  expect(files.map((f) => f.path)).toEqual(["a.ts", "config.py"]);
  const attached = await selectedSources(files);
  expect(attached.documents?.map((d) => d.name)).toEqual(["a.ts", "config.py"]);
  await expect(
    selectedSources(candidates([file("a.js", "a\0")])),
  ).rejects.toThrow("binary");
  expect(() => candidates([file("a.ts"), file("a.ts")])).toThrow("Duplicate");
});
function member(path: string, text = "a") {
  const f = file(path.split("/").at(-1)!, text);
  Object.defineProperty(f, "webkitRelativePath", { value: path });
  return f;
}
test("a folder omits roots, hidden and generated entries and records UTF-8 markers", async () => {
  const entries = candidates([
    member("PersonalName/src/main.ts", "\ufeffok"),
    member("repo/node_modules/a.ts"),
    member("repo/.cache/a.ts"),
    member("repo/../x.ts"),
  ]);
  expect(entries.map((f) => f.path)).toEqual(["src/main.ts"]);
  expect(await selectedSources(entries)).toMatchObject({
    name: "src/main.ts",
    text: "ok",
    bom: true,
  });
});
test("matches all search terms across folders, preferring basenames", () => {
  const items = candidates([
    member("root/fix/café/z.ts"),
    member("root/fix/café.ts"),
    member("root/z/café.ts"),
  ]);
  expect(matchSources(items, "fix cafe\u0301").map((f) => f.path)).toEqual([
    "fix/café.ts",
    "fix/café/z.ts",
  ]);
});
