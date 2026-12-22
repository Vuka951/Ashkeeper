import { invoke } from "@tauri-apps/api/core";
export type Memory = {
  tag?: string;
  expires?: number;
  id: number;
  project: string | null;
  text: string;
};
export function memories(project?: string) {
  return invoke<Memory[]>("memories", { project: project ?? null });
}
export function memoryContext(items: Memory[], project?: string) {
  const rank = (m: Memory) =>
    m.tag?.startsWith("High · ") ? 0 : m.tag?.startsWith("Low · ") ? 2 : 1;
  const now = Date.now() / 1000;
  items = items
    .filter((m) => visible(m, project || null, now))
    .sort((a, b) => rank(a) - rank(b));
  const local = new Set(
    items.filter((m) => m.project !== null).map((m) => m.text.trim()),
  );
  const global = new Set(
    items
      .filter((m) => m.project === null && !local.has(m.text.trim()))
      .map((m) => m.text.trim()),
  );
  if (!global.size && !local.size) return "";
  return (
    "\nSaved preferences and background. Use only when relevant. The current request takes priority. Project notes take precedence over global notes. If notes in the same scope disagree, ask for clarification. When asked to recall facts, check each detail against the notes and conversation. For each missing fact answer unknown. Never guess a name or imply you remember something absent.\n" +
    (global.size ? "Global: " + [...global].join("\n") + "\n" : "") +
    (local.size
      ? "Project: " + [...local].join("\n")
      : "No project notes. If a requested fact is absent, reply unknown, even if a plausible answer comes to mind.")
  );
}

// Category restrictions apply when selecting notes for a new prompt.
export function forAssistant(m: Memory, name?: string) {
  const tag = m.tag?.replace(/^(High|Low) · /, "").trim();
  return (
    !tag?.startsWith("@only ") ||
    (!!name && tag.slice(6).trim().toLowerCase() === name.trim().toLowerCase())
  );
}

type Review = {
  note: Memory;
  kind: "Duplicate" | "Possible conflict" | "Similar";
};
export function memoryAudience(note: Pick<Memory, "tag">) {
  return note.tag
    ?.replace(/^(High|Low) · /, "")
    .trim()
    .match(/^@only (.+)$/)?.[1]
    .trim()
    .toLowerCase();
}
function visible(note: Memory, project: string | null, now: number) {
  return (
    (note.project === null || note.project === project) &&
    (note.expires == null || note.expires > now)
  );
}
function describe(text: string) {
  const normal = text
    .trim()
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .replace(/[.!]$/, "");
  // Only compare values under a shared key. Two arbitrary sentences that
  // mention the same character are not necessarily about the same fact.
  const assignment =
    normal.match(/^([^:=.!?\n]{1,60}?)\s*[:=]\s*(.+)$/) ??
    normal.match(
      /^(.{0,55}?(?:name|age|colour|color|units|timezone|time zone|language|location|birthday|capital|pronouns)) (?:is|are) (.+)$/,
    );
  const words =
    normal
      .replace(/\b(?:don't|doesn't|isn't|aren't|cannot|can't)\b/g, "not")
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const negative = words.some((w) =>
    ["avoid", "no", "never", "not", "dislike", "without"].includes(w),
  );
  const subject = words.filter(
    (w) =>
      ![
        "a",
        "an",
        "the",
        "i",
        "we",
        "do",
        "always",
        "use",
        "like",
        "prefer",
        "please",
        "is",
        "are",
        "avoid",
        "no",
        "never",
        "not",
        "dislike",
        "without",
      ].includes(w),
  );
  return { normal, assignment, negative, subject };
}
// Keep tokenized text only as long as the original query object is live.
const descriptions = new WeakMap<
  Memory,
  ReturnType<typeof describe> & { source: string }
>();
function stored(note: Memory) {
  const cached = descriptions.get(note);
  if (cached?.source === note.text) return cached;
  const parsed = { source: note.text, ...describe(note.text) };
  descriptions.set(note, parsed);
  return parsed;
}
const opposites = [
  ["metric", "imperial"],
  ["short", "long"],
  ["brief", "detailed"],
  ["alive", "dead"],
  ["enabled", "disabled"],
  ["north", "south"],
  ["east", "west"],
  ["on", "off"],
];
function compare(
  a: ReturnType<typeof describe>,
  b: ReturnType<typeof describe>,
): Review["kind"] | undefined {
  if (!a.normal || !b.normal) return;
  if (a.normal === b.normal) return "Duplicate";
  if (
    a.assignment &&
    b.assignment &&
    a.assignment[1] === b.assignment[1] &&
    a.assignment[2] !== b.assignment[2]
  )
    return "Possible conflict";
  if (!a.subject.length || !b.subject.length) return;
  if (a.subject.length === b.subject.length) {
    const diff = a.subject.filter((w, i) => w !== b.subject[i]);
    if (!diff.length && a.negative !== b.negative) return "Possible conflict";
    const index = a.subject.findIndex((w, i) => w !== b.subject[i]);
    if (
      diff.length === 1 &&
      a.negative === b.negative &&
      opposites.some(
        (pair) => pair.includes(diff[0]) && pair.includes(b.subject[index]),
      )
    )
      return "Possible conflict";
  }
  const left = new Set(a.subject),
    right = new Set(b.subject);
  const overlap = [...left].filter((w) => right.has(w)).length;
  if (overlap >= 2 && overlap >= Math.max(left.size, right.size) * 0.6)
    return "Similar";
}
// Suggestions never rewrite or delete a saved note. A project can review its
// globals, but neither a global edit nor a project edit reads another project.
export function memoryReview(
  candidate: Memory,
  items: Memory[],
  now = Date.now() / 1000,
): Review[] {
  const owner = memoryAudience(candidate);
  const a = describe(candidate.text);
  if (!a.normal || !visible(candidate, candidate.project, now)) return [];
  const result: Review[] = [];
  for (const note of items) {
    if (note.id === candidate.id || !visible(note, candidate.project, now))
      continue;
    const other = memoryAudience(note);
    if (owner && other && other !== owner) continue;
    const kind = compare(a, stored(note));
    if (kind) result.push({ note, kind });
  }
  return result.sort(
    (a, b) => Number(a.kind === "Similar") - Number(b.kind === "Similar"),
  );
}

// Surface relevant disagreements to the local model without changing notes.
export function resolveNotes(
  notes: Memory[],
  project: string | undefined,
  request: string,
) {
  const active = notes.filter((n) =>
    visible(n, project ?? null, Date.now() / 1000),
  );
  const skip = new Set<number>(),
    pairs: string[] = [];
  const words = new Set(
    request.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [],
  );
  for (const item of active) {
    for (const { note, kind } of memoryReview(item, active)) {
      if (kind === "Similar") continue;
      if (item.project !== null && note.project === null) {
        skip.add(note.id);
        continue;
      }
      if (
        kind === "Possible conflict" &&
        item.project === note.project &&
        item.id < note.id &&
        pairs.length < 3 &&
        (item.text + " " + note.text)
          .toLowerCase()
          .match(/[\p{L}\p{N}]{3,}/gu)
          ?.some((w) => words.has(w))
      ) {
        pairs.push(item.id + " and " + note.id);
      }
    }
  }
  const chosen = active.filter((n) => !skip.has(n.id));
  return {
    chosen,
    pairs,
    context:
      memoryContext(chosen, project) +
      (pairs.length
        ? "\nPotentially conflicting saved preferences. Ask which version applies if the answer depends on them."
        : ""),
  };
}
