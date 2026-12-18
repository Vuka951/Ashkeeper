import { invoke } from "@tauri-apps/api/core";
export type Passage = {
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
    (h.page ? " · p. " + h.page : " · passage " + h.part)
  );
}
export function searchLibrary(ids: number[], query: string) {
  return invoke<Passage[]>("search_library", { ids, query });
}
