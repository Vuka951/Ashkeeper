import { strToU8, zipSync } from "fflate";
import type { Attachment } from "../types/chat";
import { attachmentText } from "./files";

// Fixed archive paths keep duplicate or untrusted source names in the index
// only. Never include a conversation, the query, or the full original files.
export function documentPack(file: Attachment, query: string) {
  const docs = file.documents;
  if (!docs?.length || docs.length > 4)
    throw Error("Select documents to export.");
  const entries: Record<string, Uint8Array> = {};
  const index = docs.map(({ name, text }, i) => {
    const path = "excerpt-" + (i + 1) + ".txt";
    entries[path] = strToU8(
      attachmentText({ name, text }, query, Math.floor(4 / docs.length)),
    );
    return { path, source: name };
  });
  entries["index.json"] = strToU8(JSON.stringify(index, null, 2));
  return new Blob([new Uint8Array(zipSync(entries))], {
    type: "application/zip",
  });
}
