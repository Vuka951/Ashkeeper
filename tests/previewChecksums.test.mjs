import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { checksums } from "../scripts/preview-checksums.mjs";

test("preview checksums require three matching installer formats and one version", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ash-preview-"));
  const put = (name, data) =>
    writeFile(join(dir, "Ashkeeper_0.200.0_" + name), data);
  try {
    await put("aarch64.dmg", "koly".padEnd(512, " "));
    await put("amd64.deb", "!<arch>\n");
    await expect(checksums(dir, "0.200.0")).rejects.toThrow("Missing");
    await put("x64-setup.exe", "MZ");
    const text = await checksums(dir, "0.200.0");
    expect(text.trim().split("\n")).toHaveLength(3);
    expect(text).toContain(
      "9b8db510ef42b8ed54a3712636fda55a4f8cfcd5493e20b74ab00cd4f3979f2d  Ashkeeper_0.200.0_x64-setup.exe",
    );
    await expect(checksums(dir, "0.201.0")).rejects.toThrow("Missing");
    await put("extra.txt", "other");
    await expect(checksums(dir, "0.200.0")).rejects.toThrow("only");
    await put("x64-setup.exe", "bad");
    await expect(checksums(dir, "0.200.0")).rejects.toThrow("type");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
