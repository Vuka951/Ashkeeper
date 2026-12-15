export type Location =
  "desktop" | "downloads" | "documents" | "pictures" | "music" | "videos";
export type Hit = { location: Location | null; relative: string };
const known = /^(desktop|downloads|documents|pictures|music|videos)$/i;

export const desktopWord =
  /\b(?:d\s*e\s*s\s*k\s*t\s*o\s*p|desktpo|deskotp|destkop|deskop|desktp|desktoop)\b/i;
export function locationFor(task: string): Location | undefined {
  const clean = task.replace(/[\u200B-\u200D\uFEFF]/gu, "");
  const explicit =
    /\b(?:in|on|under|inside|from|within|at|use|search|check|open|connect to)\s+(?:(?:my|the|your)\s+)?(desktop|downloads|documents|pictures|music|videos)\b/i.exec(
      clean,
    );
  if (explicit) return explicit[1].toLowerCase() as Location;
  if (
    desktopWord.test(clean) &&
    !/\b(?:called|named|create|make)\s+(?:a folder (?:named |called )?)?desktop\b/i.test(
      clean,
    )
  )
    return "desktop";
  const folder = /\b(downloads|documents|pictures|music|videos) folder\b/i.exec(
    clean,
  );
  if (folder) return folder[1].toLowerCase() as Location;
}

export function folderRequest(task: string) {
  const text = task
    .trim()
    .replace(
      /^(?:(?:now|please|can you|could you|would you|will you)[, ]+)+/i,
      "",
    )
    .replace(/[.!?]+$/, "")
    .trim();
  const use =
    /^(?:use|connect to|work in|select|open) (?:that folder|that one|(?:folder|result) #?(\d{1,2}))$/i.exec(
      text,
    );
  if (use)
    return {
      kind: "use" as const,
      index: use[1] ? Number(use[1]) - 1 : undefined,
    };
  const direct =
    /^(?:use|connect to|find|locate|work in|open|where is) (?:the |my )?(\w+)(?: folder)?$/i.exec(
      text,
    );
  if (direct && known.test(direct[1]))
    return {
      kind: "location" as const,
      location: direct[1].toLowerCase() as Location,
    };
  if (!/^(?:search for|where is|look for|find|locate|show|list)\b/i.test(text))
    return;
  const body = text
    .replace(
      /^(?:search for|where is|look for|find|locate|show|list)(?: me)?\s+/i,
      "",
    )
    .replace(
      /\s+(?:in|on|under|inside|within) (?:my |the )?(?:desktop|downloads|documents|pictures|music|videos|this folder|this directory)(?: folder)?$/i,
      "",
    )
    .replace(/^(?:(?:all|the|my|a)\s+)+/i, "")
    .trim();
  if (/^(?:folders|directories|subfolders)$/i.test(body))
    return { kind: "find" as const, query: "" };
  const match =
    /^(?:folders?|director(?:y|ies)|subfolders?)\s+(?:(?:named|called|containing|matching|with the name)\s+)?(.+)$/i.exec(
      body,
    ) ?? /^(.+?)\s+(?:folder|directory)$/i.exec(body);
  if (
    !match ||
    /\b(?:files?|in|inside|within|on|and|from|this)\b/i.test(match[1])
  )
    return;
  const query = match[1].replace(/^["'“]|["'”]$/g, "").trim();
  if (query) return { kind: "find" as const, query };
}

export function hitLabel(hit: Hit) {
  return hit.location
    ? hit.location[0].toUpperCase() + hit.location.slice(1) + "/" + hit.relative
    : hit.relative;
}

// Resolve only explicit folder names. Never interpret a free-form phrase as a path.
export function imageFolder(task: string) {
  const text = task.trim().replace(/[.?!]+$/, "");
  const name =
    (/\b(?:in|inside|from|under)\s+(?:(?:the|my|a)\s+)?(?:folder|directory)\s+(?:(?:called|named)\s+)?(.+)$/i.exec(
      text,
    ) ??
      /\b(?:in|inside|from|under)\s+(?:(?:the|my|a)\s+)?(.+?)\s+(?:folder|directory)$/i.exec(
        text,
      ))?.[1]
      ?.replace(/^["'“]|["'”]$/g, "")
      .trim();
  if (
    !name ||
    known.test(name) ||
    /^(?:this|that|current|selected|connected|chosen|the|my|a)$/i.test(name)
  )
    return;
  return name;
}
