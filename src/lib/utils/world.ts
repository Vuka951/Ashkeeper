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
export function family(entries: Entry[], id: string) {
  const tree: { name: string; id: string; depth: number }[] = [],
    seen = new Set<string>();
  function walk(parent: string, depth: number) {
    if (seen.has(parent)) return;
    seen.add(parent);
    for (const e of entries)
      if (e.parents?.includes(parent) && !seen.has(e.id)) {
        tree.push({ name: e.name, id: e.id, depth });
        walk(e.id, depth + 1);
      }
  }
  walk(id, 1);
  return tree;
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
export function worldContext(entries: Entry[], request: string) {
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
        e.description,
        e.detail,
        e.date,
        e.state,
        ...Object.values(e.fields ?? {}),
        ...(e.parents ?? []).map(
          (id) => "Parent " + entries.find((x) => x.id === id)?.name,
        ),
        ...e.links.map((id) => entries.find((x) => x.id === id)?.name),
      ]
        .filter(Boolean)
        .join(" · ");
      return {
        name: e.name,
        text,
        score: terms.reduce(
          (s, t) =>
            s +
            (e.name.toLowerCase().includes(t)
              ? 5
              : text.toLowerCase().includes(t)
                ? 1
                : 0),
          0,
        ),
      };
    })
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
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
