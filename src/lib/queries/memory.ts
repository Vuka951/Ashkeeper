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

// A malformed audience restriction must not silently become a global note.
// Old and imported tags may contain extra whitespace, mixed case or priority.
export function memoryAudience(note: Pick<Memory, "tag">) {
  const category = note.tag?.trim().replace(/^(High|Low)\s*·\s*/i, "");
  if (!category || !/@only/i.test(category)) return undefined;
  const name = category.match(/^@only[ \t]+(.+)$/i)?.[1].trim();
  return name && !/@only\b|[\x00-\x1f\u202a-\u202e\u2066-\u2069]/i.test(name)
    ? name.normalize("NFC").toLowerCase()
    : null;
}
export function forAssistant(m: Memory, name?: string) {
  const audience = memoryAudience(m);
  return (
    audience === undefined ||
    (!!audience && audience === name?.trim().normalize("NFC").toLowerCase())
  );
}

type Review = {
  note: Memory;
  kind: "Duplicate" | "Possible conflict" | "Similar";
};
function visible(note: Memory, project: string | null, now: number) {
  return (
    (note.project === null || note.project === project) &&
    (note.expires == null || note.expires > now)
  );
}
function describe(text: string) {
  const normal = text
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .replace(/[.!]$/, "");
  // Normalize only fact labels. Never rewrite a person's name or stored value.
  const keyOf = (s: string) =>
    s
      .trim()
      .replace(/^my /, "")
      .replace(/\bcolour\b/g, "color")
      .replace(/\bfavourite\b/g, "favorite")
      .replace(/\btime zone\b/g, "timezone");
  // Only compare values under a shared key. Two arbitrary sentences that
  // mention the same character are not necessarily about the same fact.
  const labeled = normal
    .replace(/^i go by ([\p{L}\p{M}' -]{1,40})$/u, "preferred name: $1")
    .replace(/^i live in ([\p{L}\p{M},' -]{1,60})$/u, "location: $1")
    .replace(
      /^(?:i |please )?(?:prefer|use) (metric|imperial) units$/,
      "units: $1",
    );
  const assignment =
    labeled.match(/^([^:=.!?\n]{1,60}?)\s*[:=]\s*(.+)$/) ??
    labeled.match(
      /^(.{0,55}?(?:name|age|colour|color|units|timezone|time zone|language|location|birthday|capital|pronouns|occupation|status|home|role|species|currency)) (?:is|are) (.+)$/,
    );
  if (assignment) assignment[1] = keyOf(assignment[1]);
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
  const key = assignment?.[1];
  const value = assignment?.[2];
  const bucket = key
    ? "key:" + key
    : "words:" +
      subject
        .map((w) => opposites.find((group) => group.includes(w))?.[0] ?? w)
        .join(" ");
  return { normal, assignment, negative, subject, key, value, bucket };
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
  if (
    a.normal === b.normal ||
    (a.key && a.key === b.key && a.value === b.value)
  )
    return "Duplicate";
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
  const a = stored(candidate);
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

// Filter scopes and resolve overrides before reporting conflicts. Grouping by
// fact key or subject avoids comparing every unordered pair on each reply.
export function resolveNotes(
  notes: Memory[],
  project: string | undefined,
  request: string,
  budget = Infinity,
) {
  const now = Date.now() / 1000;
  const groups = new Map<string, Memory[]>();
  const skip = new Set<number>();
  const references = (s: string) =>
    s
      .normalize("NFC")
      .toLowerCase()
      .replace(/\bcolour\b/g, "color")
      .replace(/\bfavourite\b/g, "favorite")
      .replace(/\btime zone\b/g, "timezone")
      .match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const ignored = new Set([
    "is",
    "my",
    "it",
    "of",
    "in",
    "an",
    "as",
    "do",
    "on",
    "or",
    "to",
    "be",
    "we",
    "at",
    "by",
    "if",
    "me",
    "so",
    "us",
    "which",
    "who",
    "did",
    "that",
    "about",
    "what",
    "how",
    "when",
    "why",
    "where",
    "are",
    "the",
    "can",
    "was",
    "does",
    "you",
    "for",
    "our",
    "with",
    "that",
    "and",
    "use",
    "please",
    "not",
  ]);
  const terms = new Set(references(request).filter((w) => !ignored.has(w)));
  // Conversational questions often leave out a stored label. Expand only
  // explicit personal recall requests, preserving the original note verbatim.
  if (/\b(?:what (?:should|do) you call me|what do i go by)\b/i.test(request)) {
    terms.add("preferred");
    terms.add("name");
  }
  if (/\bwhere (?:do i live|am i based)\b/i.test(request))
    terms.add("location");
  if (/\bhow old am i\b/i.test(request)) terms.add("age");
  if (/\b(?:my local time|time where i live)\b/i.test(request))
    terms.add("timezone");
  if (/\b(?:metric or imperial|imperial or metric)\b/i.test(request))
    terms.add("units");
  const cues = (n: Memory) => [
    ...references(n.text),
    ...references(stored(n).key ?? ""),
  ];
  const active = notes.filter(
    (n) => visible(n, project ?? null, now) && stored(n).normal,
  );
  for (const note of active) {
    const key = stored(note).bucket;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(note);
  }
  const pairs: string[] = [];
  for (const group of groups.values()) {
    const keep: Memory[] = [];
    for (const n of group
      .slice()
      .sort((x, y) => Number(!!y.project) - Number(!!x.project))) {
      const duplicate = keep.some((other) => {
        const match = compare(stored(n), stored(other));
        return (
          match === "Duplicate" ||
          (match === "Possible conflict" && other.project !== n.project)
        );
      });
      if (duplicate) skip.add(n.id);
      else keep.push(n);
    }
    if (pairs.length >= 3 || keep.length < 2) continue;
    const relevant = keep.filter((n) => cues(n).some((w) => terms.has(w)));
    for (const item of relevant) {
      if (pairs.length >= 3) break;
      for (const other of keep) {
        if (pairs.length >= 3) break;
        if (
          item.project !== other.project ||
          item === other ||
          compare(stored(item), stored(other)) !== "Possible conflict"
        )
          continue;
        const id = [item.id, other.id].sort((a, b) => a - b).join(" and ");
        if (!pairs.includes(id)) pairs.push(id);
      }
    }
  }
  let chosen = active.filter((n) => !skip.has(n.id));
  if (chosen.reduce((n, m) => n + m.text.length + 1, 0) > budget) {
    // Group related notes so trimming never picks one side of a conflict.
    const groups = new Map<
      string,
      { notes: Memory[]; score: number; cost: number }
    >();
    for (const n of chosen) {
      const key = stored(n).bucket;
      const group = groups.get(key) ?? { notes: [], score: 0, cost: 0 };
      group.notes.push(n);
      group.cost += n.text.length + 1;
      const weight = n.tag?.startsWith("High · ")
        ? 2
        : n.tag?.startsWith("Low · ")
          ? 0
          : 1;
      let relevance = 0;
      for (const token of new Set(cues(n))) if (terms.has(token)) relevance++;
      // A fact about the requested subject outranks an incidental mention
      // of that subject in the value of an unrelated preference.
      const label = stored(n).key;
      const keys = label
        ? references(label).filter((w) => !ignored.has(w))
        : [];
      if (keys.length && keys.every((w) => terms.has(w))) relevance += 2;
      group.score = Math.max(
        group.score,
        relevance * 8 + weight + (n.project === project ? 2 : 0),
      );
      groups.set(key, group);
    }
    const included = new Set<number>();
    for (const group of [...groups.values()].sort(
      (a, b) => b.score - a.score,
    )) {
      if (group.cost > budget) continue;
      budget -= group.cost;
      for (const n of group.notes) included.add(n.id);
    }
    chosen = chosen.filter((n) => included.has(n.id));
    for (let i = pairs.length - 1; i >= 0; i--)
      if (!pairs[i].split(" and ").every((v) => included.has(Number(v))))
        pairs.splice(i, 1);
  }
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

// A chat stores IDs only. Recheck the live notes when expanding an old reply.
// Expired, edited, excluded or other assistants' memories must not resurface.
export function conflictOptions(
  notes: Memory[],
  project: string | undefined,
  assistant: string | undefined,
  pairs: string[],
  excluded: number[],
) {
  const eligible = notes.filter(
    (n) => forAssistant(n, assistant) && !excluded.includes(n.id),
  );
  const { chosen } = resolveNotes(eligible, project, "");
  return pairs.flatMap((pair) => {
    const ids = pair.split(" and ").map(Number);
    const [a, b] = ids.map((id) => chosen.find((n) => n.id === id));
    return ids.length === 2 &&
      a &&
      b &&
      a.project === b.project &&
      compare(stored(a), stored(b)) === "Possible conflict"
      ? [[a, b] as const]
      : [];
  });
}

// A second copy of the rejected fact must not silently take effect next turn.
export function equivalentNoteIds(
  notes: Memory[],
  omit: Memory,
  assistant?: string,
) {
  const now = Date.now() / 1000;
  return notes
    .filter(
      (n) =>
        n.project === omit.project &&
        visible(n, omit.project, now) &&
        forAssistant(n, assistant) &&
        compare(stored(n), stored(omit)) === "Duplicate",
    )
    .map((n) => n.id);
}
