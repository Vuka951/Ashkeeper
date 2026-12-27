// Run only after downloading all three installers from one successful
// preview build. This validates the set and file types, not publisher identity.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, open, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const formats = [
  ["aarch64.dmg", "koly", -512],
  ["amd64.deb", "!<arch>\n", 0],
  ["x64-setup.exe", "MZ", 0],
];

export async function checksums(dir, version) {
  if (!/^\d+\.\d+\.\d+$/.test(version))
    throw Error("Expected an exact release version.");
  const names = new Set(await readdir(dir));
  const lines = [];
  for (const [suffix, magic, offset] of formats) {
    const name = "Ashkeeper_" + version + "_" + suffix;
    if (!names.delete(name)) throw Error("Missing " + name);
    const file = join(dir, name);
    const stat = await lstat(file);
    if (
      !stat.isFile() ||
      stat.size < Math.max(-offset, magic.length) ||
      stat.size > 2147483648
    )
      throw Error("Invalid installer file " + name);
    const handle = await open(file, "r");
    try {
      const bytes = Buffer.alloc(magic.length);
      await handle.read(
        bytes,
        0,
        bytes.length,
        offset < 0 ? stat.size + offset : offset,
      );
      if (bytes.toString("latin1") !== magic)
        throw Error("Unexpected file type for " + name);
    } finally {
      await handle.close();
    }
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    lines.push(hash.digest("hex") + "  " + name);
  }
  names.delete("SHA256SUMS");
  if (names.size)
    throw Error(
      "Choose a directory with only this preview’s three installers.",
    );
  return lines.join("\n") + "\n";
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (process.argv.length !== 3)
    throw Error(
      "Usage: node scripts/preview-checksums.mjs <preview-directory>",
    );
  const { version } = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );
  process.stdout.write(await checksums(process.argv[2], version));
}
