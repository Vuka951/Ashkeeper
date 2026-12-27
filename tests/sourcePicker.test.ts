import { expect, test } from "vitest";
import { candidates, selectedSources } from "../src/lib/utils/sourcePicker";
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
