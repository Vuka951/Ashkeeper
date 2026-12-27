import type { Entry } from "../../components/projects/World";
export const kinds = [
  "Character",
  "Location",
  "Faction",
  "Scene",
  "Item",
  "Event",
  "Quest",
];
export function worldChange(input: string) {
  const [type, name, ...parts] = input.split("|").map((p) => p.trim());
  const fact = parts.join(" | ");
  if (
    !kinds.includes(type) ||
    !name ||
    name.length > 100 ||
    !fact ||
    fact.length > 3000
  )
    throw Error("Use an entry type, name and fact separated by vertical bars.");
  return { type, name, fact };
}
export function updateWorld(
  entries: Entry[],
  input: string,
  assets: { image?: number; music?: number; cues: number[] },
  date?: string,
) {
  const { type, name, fact } = worldChange(input);
  const same = entries.filter(
    (e) => e.type === type && e.name.toLowerCase() === name.toLowerCase(),
  );
  if (same.length > 1)
    throw Error("More than one matching entry. Choose a unique name.");
  const entry: Entry = same[0] ?? {
    type,
    name,
    id: crypto.randomUUID(),
    description: "",
    detail: "",
    links: [],
    pins: [],
    cues: [],
    date,
  };
  const detail = entry.detail.split("\n").includes(fact)
    ? entry.detail
    : [entry.detail, fact].filter(Boolean).join("\n");
  if (detail.length > 6000)
    throw Error("This entry is full. Start another event.");
  const next = {
    ...entry,
    detail,
    image: entry.image ?? assets.image,
    music: entry.music ?? assets.music,
    cues: [...new Set([...entry.cues, ...assets.cues])],
  };
  return same.length
    ? entries.map((e) => (e === entry ? next : e))
    : [...entries, next];
}
function childrenByParent(entries: Entry[]) {
  const children = new Map<string, Entry[]>();
  for (const entry of entries) {
    for (const parent of entry.parents ?? []) {
      const list = children.get(parent) ?? [];
      list.push(entry);
      children.set(parent, list);
    }
  }
  return children;
}

export function family(entries: Entry[], id: string) {
  // Breadth first so a child reachable via multiple paths appears once,
  // at the closest generation. Imported cycles never recurse.
  const children = childrenByParent(entries);
  const tree = [{ id, name: "", depth: 0 }];
  const seen = new Set([id]);
  for (const parent of tree) {
    for (const e of children.get(parent.id) ?? []) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      tree.push({ id: e.id, name: e.name, depth: parent.depth + 1 });
    }
  }
  return tree.slice(1);
}

function relationships(entries: Entry[]) {
  const names = new Map(entries.map((e) => [e.id, e.name]));
  const children = childrenByParent(entries);
  return (entry: Entry) => {
    const location = entry.parent && names.get(entry.parent);
    const parents = (entry.parents ?? [])
      .map((id) => names.get(id))
      .filter(Boolean);
    const offspring = (children.get(entry.id) ?? []).map((e) => e.name);
    const links = entry.links.map((id) => names.get(id)).filter(Boolean);
    return [
      location && "Location · " + location,
      parents.length && "Parents · " + parents.slice(0, 4).join(", "),
      offspring.length && "Children · " + offspring.slice(0, 6).join(", "),
      links.length && "Linked · " + links.slice(0, 6).join(", "),
    ]
      .filter(Boolean)
      .join(" · ");
  };
}
export type Calendar = { months: string; days: number; day: number };
export const initialCalendar: Calendar = {
  months: "First Moon, Rain Moon, Sun Moon, Frost Moon",
  days: 30,
  day: 0,
};
export function dateName(c: Calendar) {
  const months = c.months
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (
    !months.length ||
    !Number.isInteger(c.days) ||
    c.days < 1 ||
    c.days > 365 ||
    !Number.isInteger(c.day) ||
    c.day < 0
  )
    return "";
  const m = Math.floor(c.day / c.days);
  return (
    "Year " +
    (Math.floor(m / months.length) + 1) +
    " · " +
    months[m % months.length] +
    " · " +
    ((c.day % c.days) + 1)
  );
}
export function excerpt(text: string, request: string, limit = 700) {
  if (text.length <= limit) return text;
  const lower = text.toLowerCase();
  const matches = [
    request,
    ...request.split(/\s+/).sort((a, b) => b.length - a.length),
  ]
    .filter((x) => x.length >= 3)
    .map((x) => lower.indexOf(x.toLowerCase()))
    .filter((x) => x >= 0);
  const start = Math.min(
    text.length - limit,
    Math.max(0, (matches[0] ?? 0) - Math.floor(limit / 3)),
  );
  return (start ? "…" : "") + text.slice(start, start + limit);
}
export function worldContext(
  entries: Entry[],
  request: string,
  ids?: string[],
) {
  const related = relationships(entries);
  const question =
    " " +
    (request.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ") +
    " ";
  const terms = [
    ...new Set(request.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)),
  ].filter(
    (t) =>
      !"what who did how and the was are that have our for with you this"
        .split(" ")
        .includes(t),
  );
  const rows = entries
    .map((e) => {
      const text = [
        e.name,
        e.type,
        e.date,
        e.state,
        related(e),
        e.description,
        e.detail,
        ...Object.entries(e.fields ?? {}).map(([k, v]) => k + " · " + v),
      ]
        .filter(Boolean)
        .join(" · ");
      const lower = text.toLowerCase();
      const name = e.name.toLowerCase();
      const phrase = (name.match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
      return {
        name: e.name,
        id: e.id,
        text,
        score: terms.reduce(
          (s, t) => s + (name.includes(t) ? 5 : lower.includes(t) ? 1 : 0),
          phrase.length >= 2 && question.includes(" " + phrase + " ") ? 12 : 0,
        ),
      };
    })
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  ids?.push(...rows.map((r) => r.id));
  return rows.map((r) =>
    r.text.length <= 700
      ? r.text
      : r.name +
        " · " +
        excerpt(
          r.text,
          terms.filter((t) => !r.name.toLowerCase().includes(t)).join(" ") ||
            request,
          600,
        ),
  );
}
export const entryFields: Record<string, string[]> = {
  Character: [
    "Appearance",
    "Personality",
    "Motivation",
    "Abilities",
    "Equipment",
    "Inventory",
    "Goals",
    "Relationships",
    "Knowledge",
    "Development history",
  ],
  Scene: [
    "Time of day",
    "Weather",
    "Lighting",
    "Objectives",
    "Possible outcomes",
  ],
  Location: [
    "Climate",
    "Population",
    "Residents",
    "Routes",
    "Travel time",
    "Weather",
    "Recent events",
  ],
  Faction: [
    "Current plans",
    "Territory",
    "Leadership",
    "Allies",
    "Rivals",
    "Influence",
  ],
  Quest: ["Objectives", "Prerequisites", "Consequences", "Reward"],
  Item: ["Owner", "Quantity", "Properties"],
  Event: ["Participants", "Consequences", "Dependencies"],
  Map: ["Legend", "Distance scale", "Roads and borders"],
};

export type CampaignChange = {
  id: string;
  name: string;
  type: string;
  field: string;
  before?: string;
  after: string;
  selected: boolean;
};
function approvedField(e: Entry, field: string) {
  return (
    field === "State" ||
    (Object.hasOwn(entryFields, e.type) && entryFields[e.type].includes(field))
  );
}
function currentField(e: Entry, field: string) {
  return field === "State" ? e.state : e.fields?.[field];
}

export function campaignBrief(entries: Entry[], request: string) {
  const best: string[] = [];
  worldContext(entries, request, best);
  const rank = new Map(best.map((id, i) => [id, i]));
  const recent = [...entries]
    .reverse()
    .sort(
      (a, b) =>
        (rank.get(a.id) ?? best.length) - (rank.get(b.id) ?? best.length),
    );
  const records = recent.filter((e) => kinds.includes(e.type)).slice(0, 12);
  const related = relationships(entries);
  const data = records.map((e, i) => ({
    index: i + 1,
    name: e.name.slice(0, 80),
    type: e.type,
    state: e.state?.slice(0, 100),
    relationships: related(e).slice(0, 180) || undefined,
    detail: e.detail.slice(-150),
    description: e.description.slice(0, 100),
    fields: Object.fromEntries(
      Object.entries(e.fields ?? {})
        .filter(([field]) => approvedField(e, field))
        .slice(0, 6)
        .map(([field, value]) => [field, value.slice(0, 90)]),
    ),
  }));
  while (data.length > 1 && JSON.stringify(data).length > 4800) {
    data.pop();
    records.pop();
  }
  return { data, records };
}

export function campaignProposal(raw: string, records: Entry[]) {
  const changes: CampaignChange[] = [];
  const summary: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const parts = line
      .replace(/^[\s*|#-]+|[\s*|]+$/g, "")
      .split("|")
      .map((p) => p.trim());
    if (parts.length !== 3) {
      if (!line.includes("|")) summary.push(line);
      continue;
    }
    const [index, field, after] = parts;
    const entry = records[Number(index) - 1];
    if (
      !entry ||
      !approvedField(entry, field) ||
      !after ||
      after.length > (field === "State" ? 250 : 1500) ||
      changes.length >= 8
    )
      continue;
    const before = currentField(entry, field);
    if (
      before === after ||
      changes.some((c) => c.id === entry.id && c.field === field)
    )
      continue;
    changes.push({
      id: entry.id,
      type: entry.type,
      name: entry.name,
      field,
      before,
      after,
      selected: false,
    });
  }
  const fact = summary.join("\n").trim().slice(0, 2800);
  if (!fact) throw Error("No campaign summary. Ask for a new proposal.");
  return { fact, changes };
}
export function reconcileWorld(entries: Entry[], changes: CampaignChange[]) {
  let next = entries;
  for (const c of changes.filter((item) => item.selected === true)) {
    const match = next.filter((e) => e.id === c.id);
    const e = match[0];
    if (
      match.length !== 1 ||
      e.name !== c.name ||
      e.type !== c.type ||
      !approvedField(e, c.field) ||
      currentField(e, c.field) !== c.before ||
      typeof c.after !== "string" ||
      !c.after.trim() ||
      c.after.length > (c.field === "State" ? 250 : 1500)
    )
      throw Error("A proposed entry changed. Ask for a new campaign update.");
    next = next.map((item) =>
      item !== e
        ? item
        : c.field === "State"
          ? { ...e, state: c.after }
          : { ...e, fields: { ...e.fields, [c.field]: c.after } },
    );
  }
  return next;
}

export function visualReferences(entries: Entry[], request: string) {
  return visualGrounding(entries, request).refs;
}

export function visualGrounding(
  entries: Entry[],
  request: string,
  previous: string[] = [],
) {
  const words = (s: string) =>
    s
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(" ") ?? "";
  const terms = " " + words(request) + " ";
  // Prefer the longest matching name at each position ("Rook Grey"
  // must not also select "Rook"). Preserve the requested order for group
  // portraits and avoid guessing between duplicate character names.
  const names = new Map<string, Entry | null>();
  for (const entry of entries) {
    if (
      !["Character", "Location", "Scene", "Item", "Faction"].includes(
        entry.type,
      )
    )
      continue;
    const name = words(entry.name);
    if (name.length >= 3 && terms.includes(" " + name + " "))
      names.set(name, names.has(name) ? null : entry);
  }
  let ambiguous = false;
  let remaining = terms;
  const chosen: { entry: Entry; start: number }[] = [];
  for (const name of [...names.keys()].sort((a, b) => b.length - a.length)) {
    const entry = names.get(name);
    const start = remaining.indexOf(" " + name + " ");
    if (start === -1) continue;
    remaining = remaining.replaceAll(
      " " + name + " ",
      " " + "#".repeat(name.length) + " ",
    );
    if (entry) chosen.push({ entry, start });
    else ambiguous = true;
  }
  chosen.sort((a, b) => a.start - b.start);
  // Cap text independently. A location can precede three named people,
  // and a fourth person must disable the whole group reference.
  const characters = chosen.flatMap(({ entry }) =>
    entry.type === "Character" ? [entry.id] : [],
  );
  // Re-read the current entries on each turn. Never guess one member of a
  // group, mix an explicit cast with a previous one, or use a partial group.
  if (
    !ambiguous &&
    !characters.length &&
    previous.length &&
    previous.length <= 3 &&
    new Set(previous).size === previous.length
  ) {
    const cast = previous.map((id) =>
      entries.find((e) => e.id === id && e.type === "Character"),
    );
    if (
      cast.every(
        (e) =>
          e &&
          words(e.name).length >= 3 &&
          !entries.some(
            (other) => other.id !== e.id && words(other.name) === words(e.name),
          ),
      )
    ) {
      chosen.unshift(...cast.map((entry) => ({ entry: entry!, start: -1 })));
      characters.push(...previous);
    }
  }
  const portraitIds = ambiguous || characters.length > 3 ? [] : characters;
  if (portraitIds.length && chosen.length > 3) {
    chosen.sort(
      (a, b) =>
        Number(b.entry.type === "Character") -
        Number(a.entry.type === "Character"),
    );
  }
  const refs = chosen.slice(0, 3).map(({ entry: e }) => ({
    id: e.id,
    text: [
      e.name,
      e.fields?.Appearance,
      e.description,
      e.fields?.Lighting,
      e.fields?.Weather,
    ]
      .filter(Boolean)
      .join(", ")
      .slice(0, 260),
  }));
  return { refs, portraitIds };
}
