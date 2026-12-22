export type Node = {
  x: number;
  y: number;
  label: string;
  radius?: number;
  secret?: boolean;
};
export type Network = { nodes: Node[]; links: [number, number][] };
export type MapRecipe = {
  kind: "map";
  theme: string;
  layout: string;
  grid: boolean;
  width: number;
  seed?: number;
  columns?: number;
  side?: number;
  network?: Network;
  lake?: boolean;
  mushrooms?: boolean;
  lock?: boolean;
  floor?: number;
};
const words = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
function amount(q: string, kind: string) {
  const count = q
    .match(
      new RegExp("(\\d+|" + words.join("|") + ") (?:big |large )?" + kind, "i"),
    )?.[1]
    ?.toLowerCase();
  return count ? Number(count) || words.indexOf(count) : 0;
}
export function networkFor(q: string): Network | undefined {
  const junctions = Math.max(
    amount(q, "t[- ]junction"),
    q.match(/\bt[- ](?:junctions?|shaped?)|three[- ]way/gi)?.length ?? 0,
  );
  const rooms = Math.max(
    amount(q, "(?:room|chamber)"),
    q.match(/\b(?:room|chamber)s?\b/gi)?.length ?? 0,
  );
  if (junctions + rooms < 2 && !/loop|secret passage|dead end/i.test(q)) return;
  const nodes: Node[] = [],
    links: [number, number][] = [];
  function add(
    x: number,
    y: number,
    label: string,
    from?: number,
    radius?: number,
  ) {
    const id = nodes.push({ x, y, label, radius }) - 1;
    if (from != null) links.push([from, id]);
    return id;
  }
  let last = add(0, 18, "Entrance");
  const count = Math.min(10, junctions);
  for (let i = 0; i < count; i++) {
    const x = i === 0 ? 36 : nodes[last].x;
    const y = count === 1 ? 22 : 18 + i * (50 / (count - 1));
    last = add(x, y, "T " + (i + 1), last);
    if (!i) add(100, y, "East exit", last);
    else {
      add(9, y, "Dead end " + i, last);
    }
  }
  if (!rooms && count)
    add(count === 1 ? 36 : 100, count === 1 ? 100 : 68, "Exit", last);
  if (rooms === 1 && count) {
    last = add(
      count === 1 ? 36 : 78,
      68,
      "Chamber",
      last,
      /big|large|great/i.test(q) ? 19 : 13,
    );
  } else if (rooms) {
    const n = Math.min(12, rooms),
      cols = Math.ceil(Math.sqrt(n)),
      rows = Math.ceil(n / cols);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols),
        col = row % 2 ? cols - 1 - (i % cols) : i % cols;
      const x = count
        ? 56 + (col * 36) / Math.max(1, cols - 1)
        : 15 + (col * 70) / Math.max(1, cols - 1);
      const y = count
        ? 72 - (row * 58) / Math.max(1, rows - 1)
        : 18 + (row * 66) / Math.max(1, rows - 1);
      last = add(x, y, "Room " + (i + 1), last, count ? 5 : 8);
    }
  } else if (!count) {
    last = add(46, 18, "Junction", last);
    add(46, 82, "Dead end", last);
    last = add(87, 18, "East", last);
  }
  if (/loop|circular|shortcut/i.test(q)) {
    const a = add(nodes[last].x, 94, "Return", last);
    const b = add(6, 94, "West", a);
    links.push([b, 0]);
  }
  if (/secret/i.test(q)) {
    const id = add(15, 86, "Secret room", last, 7);
    nodes[id].secret = true;
  }
  return { nodes, links };
}
export function route(net: Network, start: number, end: number) {
  const seen = new Set([start]),
    paths = [[start]];
  for (const path of paths) {
    const p = path[path.length - 1];
    if (p === end) return path;
    for (const [a, b] of net.links) {
      const next = a === p ? b : b === p ? a : -1;
      if (next >= 0 && !seen.has(next)) {
        seen.add(next);
        paths.push([...path, next]);
      }
    }
  }
  return [];
}
export function editMap(text: string, previous: MapRecipe[]) {
  const source = previous.at(-1),
    q = text.trim().toLowerCase();
  if (
    !source ||
    !/^(?:please )?(?:add|put|make|move|remove|keep|change|turn|undo|extend|switch|connect|vary)\b/.test(
      q,
    )
  )
    return;
  if (/^undo (?:the )?last (?:map )?change/.test(q)) return previous.at(-2);
  const m = structuredClone(source);
  if (/narrow|wider/.test(q)) m.width = /narrow/.test(q) ? 12 : 26;
  else if (/mushroom/.test(q)) m.mushrooms = !q.includes("remove");
  else if (/lake|water/.test(q)) m.lake = !q.includes("remove");
  else if (/mine|forest|facility|dungeon|basalt|ice cave|lava/.test(q))
    m.theme = /mine/.test(q)
      ? "Dwarven mine"
      : /forest/.test(q)
        ? "Forest trail"
        : /facility/.test(q)
          ? "Research facility"
          : /ice cave/.test(q)
            ? "Ice cave"
            : /lava/.test(q)
              ? "Lava cavern"
              : /dungeon/.test(q)
                ? "Stone dungeon"
                : "Basalt cave";
  else if (/(?:map )?grid/.test(q)) m.grid = !q.includes("remove");
  else if (/vary textures/.test(q)) m.seed = (m.seed ?? 0) + 1;
  else if (m.network) {
    const { nodes, links } = m.network;
    const room = nodes.findLast((n) => n.radius && !n.secret);
    if (/second junction/.test(q)) {
      const t = nodes.find((n) => n.label === "T 2");
      if (!t) return;
      t.y = Math.min(85, t.y + 10);
      if (room) room.y = t.y;
    } else if (
      /room|chamber/.test(q) &&
      /bigger|larger|twice|smaller/.test(q) &&
      room
    )
      room.radius = Math.min(
        22,
        Math.max(4, room.radius! * (q.includes("smaller") ? 0.65 : 2)),
      );
    else if (/entrance/.test(q)) {
      nodes[0].x = q.includes("east") ? 100 : 0;
      nodes[0].y = q.includes("bottom") ? 100 : 0;
    } else if (
      /(?:add|put).*\b(room|chamber|passage)\b/.test(q) &&
      nodes.length < 64
    ) {
      const from = nodes.length - 1;
      const x = /west|left/.test(q) ? 12 : /east|right/.test(q) ? 90 : 65;
      const y = /north|above/.test(q) ? 10 : 87;
      nodes.push({
        label: q.includes("secret") ? "Secret room" : "Room " + nodes.length,
        x,
        y,
        radius: 8,
        secret: q.includes("secret"),
      });
      links.push([from, from + 1]);
    } else return;
  } else return;
  return m;
}
