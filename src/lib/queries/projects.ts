import { createContext } from "react";
import { invoke } from "@tauri-apps/api/core";
import { queryOptions } from "@tanstack/react-query";
export type Page = { id: string; title: string; text: string };
export type Space = {
  icon?: string;
  folder?: string;
  cover?: number;
  pages?: Page[];
  style?: string;
  kind?: "music" | "sfx" | "";
};
export type Project = {
  notes_revision?: string;
  workspace?: Space;
  id: string;
  name: string;
  instructions: string;
  shelves: string[];
  canvas: string;
  studio: string;
  notes?: string;
  prompts?: string;
  model?: string;
  board?: string[];
};
export const ProjectContext = createContext<Project | undefined>(undefined);
export const projectOptions = queryOptions({
  queryKey: ["projects"],
  queryFn: () => invoke<Project[]>("load_projects"),
});
export const bookOptions = queryOptions({
  queryKey: ["books"],
  staleTime: 0,
  queryFn: () =>
    invoke<{
      installed: boolean;
      books: {
        id: number;
        name: string;
        shelf: string;
        parts: number;
        digest?: string;
      }[];
    }>("shelves"),
});
export function linkedBooks(
  project: Project | undefined,
  books: { id: number; shelf: string }[],
) {
  return books
    .filter((b) => project?.shelves.includes(b.shelf))
    .map((b) => b.id);
}
