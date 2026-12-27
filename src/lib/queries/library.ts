import { invoke } from "@tauri-apps/api/core";
export type Passage = {
  book?: number;
  name: string;
  shelf: string;
  part: number;
  page: number | null;
  text: string;
};
export function location(h: Passage) {
  return (
    h.shelf +
    " / " +
    h.name +
    (h.page
      ? (/\.pdf$/i.test(h.name) ? " · p. " : " · section ") + h.page
      : " · passage " + h.part)
  );
}
export function searchLibrary(ids: number[], query: string) {
  return invoke<Passage[]>("search_library", { ids, query });
}

// Keep retrieval order for ordinary questions. For comparisons reserve one
// slot per book before filling remaining slots by the original ranking.
export function selectPassages(hits: Passage[], query: string, depth: number) {
  const comparison =
    /\b(?:compare|contrast|across|differences?|similarities|both|disagree|contradict|versus|vs)\b/i.test(
      query,
    );
  const seen = new Set<string>();
  const books = new Set<string>();
  const first: Passage[] = [],
    rest: Passage[] = [];
  for (const item of hits) {
    if (!item.text?.trim()) continue;
    const book = JSON.stringify(item.book ?? [item.shelf, item.name]);
    const key = book + "\n" + item.text.trim();
    if (seen.has(key)) continue;
    seen.add(key);
    (comparison && books.has(book) ? rest : first).push(item);
    books.add(book);
    if (first.length >= depth) break;
  }
  return [...first, ...rest].slice(0, depth);
}

// Check only the references, never imply that a claim has been verified.
export function citationWarning(answer: string, count: number) {
  const body = answer.replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`/g, "");
  const missing = new Set<number>();
  let found = false;
  for (const match of body.matchAll(/\[(\d{1,6})\](?!\()/g)) {
    found = true;
    const id = Number(match[1]);
    if (id < 1 || id > count) missing.add(id);
    if (missing.size === 5) break;
  }
  if (missing.size)
    return (
      "No corresponding passage for " +
      [...missing].map((i) => "[" + i + "]").join(", ") +
      "."
    );
  if (!found && answer.trim())
    return "No numbered citations found. Check the passages below.";
  return "";
}
