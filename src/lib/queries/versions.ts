import { invoke } from "@tauri-apps/api/core";
export type Revision = { version: number; at: number };
export function revisionIndex(kind: string, id: number) {
  return invoke<Revision[]>("revisions", { kind, id });
}
export async function revisionData<T>(
  kind: string,
  id: number,
  version: number,
) {
  const [row] = await invoke<{ text: string }[]>("revisions", {
    kind,
    id,
    version,
  });
  return JSON.parse(row.text) as T;
}
