import { memoryAudience, memoryReview, type Memory } from "../queries/memory";
type Entry = Pick<Memory, "text" | "expires" | "tag">;
export function readMemoryFile(raw: string): Entry[] {
  const data = JSON.parse(raw);
  if (!Array.isArray(data) || !data.length || data.length > 800)
    throw Error("Choose a memory JSON export with 1–800 notes.");
  return data.map((item, index) => {
    const text = typeof item?.text === "string" ? item.text.trim() : "";
    const tag = item?.tag ?? undefined;
    const expires = item?.expires ?? undefined;
    if (
      !text ||
      text.includes("\0") ||
      Array.from(text).length > 800 ||
      (tag !== undefined &&
        (typeof tag !== "string" ||
          /[\x00-\x1f]/.test(tag) ||
          Array.from(tag).length > 40 ||
          memoryAudience({ tag }) === null)) ||
      (expires !== undefined &&
        (!Number.isSafeInteger(expires) || Math.abs(expires) > 8640000000000))
    )
      throw Error(
        "Check the text, category, assistant restriction or expiry in note " +
          (index + 1) +
          ".",
      );
    return { text, tag, expires };
  });
}

// Mirror the native merge's exact, same-scope duplicate and Unicode count
// rules. The database transaction remains the final authority.
export function previewImport(
  notes: Memory[],
  project: string | null,
  incoming: Entry[],
  now = Date.now() / 1000,
) {
  const existing = notes.filter(
    (n) => n.project === project && (n.expires == null || n.expires > now),
  );
  const seen = new Set(existing.map((n) => n.text));
  const accepted: Entry[] = [],
    source: number[] = [];
  let duplicates = 0,
    expired = 0;
  incoming.forEach((note, i) => {
    if (note.expires != null && note.expires <= now) {
      expired++;
      return;
    }
    if (seen.has(note.text)) {
      duplicates++;
      return;
    }
    seen.add(note.text);
    source.push(i);
    accepted.push(note);
  });
  const size = Array.from(
    [...existing, ...accepted].map((n) => n.text).join("\n"),
  ).length;
  const candidates = accepted.map((note, i) => ({
    ...note,
    project,
    id: -1 - i,
  }));
  const staged = candidates.map((note, i) => ({
    note,
    index: source[i],
    match:
      size <= 800
        ? memoryReview(note, [...notes, ...candidates.slice(0, i)], now)[0]
        : undefined,
  }));
  return { size, accepted, staged, duplicates, expired };
}
