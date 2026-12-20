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
