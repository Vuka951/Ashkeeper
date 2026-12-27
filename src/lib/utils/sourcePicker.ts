import { isSource } from "./codeSource";
import { documentSet } from "./files";
export type Candidate = { file: File; path: string };

export function candidates(list: ArrayLike<File>) {
  if (list.length > 20000)
    throw Error(
      "Choose a smaller folder or individual files (20,000 entries at most).",
    );
  const files: Candidate[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    // A folder grants a temporary list. Never put its root name into chat.
    const relative = file.webkitRelativePath;
    const parts = relative ? relative.split("/") : [file.name];
    if (
      parts.at(-1) !== file.name ||
      parts.some(
        (part) =>
          !part ||
          part.startsWith(".") ||
          /^(?:node_modules|target|build|dist|out|coverage|vendor|__pycache__|venv)$/i.test(
            part,
          ),
      )
    )
      continue;
    const path = relative ? parts.slice(1).join("/") : file.name;
    if (!path) continue;
    if (
      !file.size ||
      file.size > 240000 ||
      !isSource({ name: file.name, text: " " }) ||
      /[\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(path) ||
      path.length > 280 ||
      path.startsWith(".") ||
      /(?:^|[-_.\/])(?:passwords?|private[-_]?key|secrets?|credentials?|tokens?|service[-_]?account|id_rsa)(?:[-_.\/]|$)/i.test(
        path,
      ) ||
      /(?:\.min\.[jt]s|package-lock\.json|pnpm-lock\.yaml)$/i.test(path)
    )
      continue;
    if (seen.has(path))
      throw Error("Duplicate filename. Choose one copy at a time.");
    seen.add(path);
    files.push({ file, path });
    if (files.length > 2000) throw Error("Choose at most 2,000 source files.");
  }
  return files;
}

export async function selectedSources(files: Candidate[]) {
  if (!files.length || files.length > 4)
    throw Error("Choose one to four source files.");
  const docs = [];
  for (const { file, path } of files) {
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength > 240000)
      throw Error("A file grew while reading. Choose files again.");
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw Error(path + " must be UTF-8.");
    }
    if (!text.trim() || text.includes("\0"))
      throw Error(path + " is empty or binary.");
    const prefix = new Uint8Array(bytes, 0, Math.min(3, bytes.byteLength));
    const bom = prefix[0] === 239 && prefix[1] === 187 && prefix[2] === 191;
    docs.push({ name: path, text, ...(bom ? { bom } : {}) });
  }
  return documentSet(docs)!;
}

// Search file names without opening unselected files.
export function matchSources(files: Candidate[], query: string) {
  const terms = [
    ...new Set(
      query
        .slice(0, 200)
        .normalize("NFC")
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    ),
  ].slice(0, 8);
  if (!terms.length) return files;
  return files
    .flatMap((file) => {
      const path = file.path.normalize("NFC").toLowerCase();
      if (!terms.every((term) => path.includes(term))) return [];
      const name = path.split("/").at(-1)!;
      const score = terms.reduce(
        (n, term) =>
          n +
          (name === term
            ? 5
            : name.startsWith(term)
              ? 3
              : name.includes(term)
                ? 1
                : 0),
        0,
      );
      return [{ file, score }];
    })
    .sort((a, b) => b.score - a.score)
    .map((hit) => hit.file);
}
