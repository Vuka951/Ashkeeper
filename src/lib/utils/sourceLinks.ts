import type { Candidate } from "./sourcePicker";
import type { Attachment } from "../types/chat";

// Look up direct relative imports among names the user already picked. No
// disk access, package resolution or recursive search.
export function nearbySources(input: Attachment, pool: Candidate[]) {
  const available = new Map(pool.map((f) => [f.path, f]));
  const docs = input.documents ?? [input];
  const selected = new Set(docs.map((d) => d.name));
  const found = new Set<Candidate>();
  for (const doc of docs) {
    if (!/\.[cm]?[jt]sx?$/i.test(doc.name)) continue;
    const source = doc.text.slice(0, 32000);
    const imports = source.matchAll(
      /\b(?:from\s+|import\s*(?:\(\s*)?|require\s*\(\s*)["'](\.\.?\/[^"'\\\r\n]{1,250})["']/g,
    );
    let count = 0;
    for (const hit of imports) {
      if (++count > 64) break;
      const path = doc.name.split("/").slice(0, -1);
      let valid = true;
      for (const part of hit[1].split("/")) {
        if (part === "..") {
          if (!path.pop()) {
            valid = false;
            break;
          }
        } else if (part !== ".") path.push(part);
      }
      if (!valid) continue;
      const stem = path.join("/");
      const direct = available.get(stem);
      const add = (file?: Candidate) => {
        if (file && !selected.has(file.path) && found.size < 12)
          found.add(file);
      };
      if (direct) {
        add(direct);
        continue;
      }
      const base = stem.replace(/\.jsx?$/, "");
      for (const suffix of [".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"]) {
        add(available.get(base + suffix));
        add(available.get(base + "/index" + suffix));
      }
    }
  }
  return [...found];
}
