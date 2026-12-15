import { invoke } from "@tauri-apps/api/core";
import { hitLabel, type Hit } from "../utils/folders";
import { listResult } from "../utils/toolRequest";
import type { ToolMemory } from "./toolMemory";

export async function findFolders(
  query: string,
  id: string | undefined,
  memory: ToolMemory,
  check: () => void,
) {
  if (query.length > 80 || /[\\/\p{Cc}]/u.test(query))
    throw Error("Give me a folder name without a path.");
  memory.hits = undefined;
  const result = await invoke<{
    hits: Hit[];
    limited: boolean;
    skipped: number;
  } | null>("find_folders", { query, id });
  check();
  if (!result) return "Folder search canceled.";
  const { hits, limited, skipped } = result;
  const names = hits.map((h, i) => i + 1 + ". " + hitLabel(h));
  memory.hits = hits;
  memory.last = { kind: "folders", names, limited, skipped };
  const hint =
    hits.length === 1
      ? "Say “Use that folder” to work there."
      : hits.length
        ? "Say “Use folder 1” or pick another number."
        : "Try a shorter name or search in another folder.";
  return (
    listResult(names, limited, skipped, "Matching folders") + "\n\n" + hint
  );
}
