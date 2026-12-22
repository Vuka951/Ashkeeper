import { afterBranch, editFixture } from "./mapFixtures";
import {
  addFloor,
  changeRoom,
  building,
  furnishings,
  type Furnishing,
} from "./buildings";
export type Node = {
  level?: number;
  furnishing?: Furnishing;
  feature?: Feature;
  inlineFixture?: boolean;
  rect?: boolean;
  x: number;
  y: number;
  label: string;
  radius?: number;
  secret?: boolean;
};
export type Network = { nodes: Node[]; links: [number, number][] };
export type MapRecipe = {
  atlas?: import("./atlas").Atlas;
  marks?: import("./mapMarks").Mark[];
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
  hideObjects?: boolean;
  design?: boolean;
  hideLabels?: boolean;
  hideTerrain?: boolean;
  hideWalls?: boolean;
  hideFloor?: boolean;
  hideWater?: boolean;
  hideLighting?: boolean;
  hideGameplay?: boolean;
  curved?: boolean;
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
  "eleven",
  "twelve",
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
  const levels = amount(
    q.replaceAll("-", " "),
    "(?:floors?|storeys?|story|stories|levels?)\\b",
  );
  const roomsRequested = amount(q.replaceAll("-", " "), "rooms?\\b");
  if (levels > 1 || /\bmulti[- ]?(?:storey|story|floor|level)\b/i.test(q))
    return building(levels || 2, q, roomsRequested);
  if (
    /\b(house|mansion|building|tavern|inn|office|home|castle)\b/i.test(q) &&
    !/junction|loop|secret passage|dead end/i.test(q)
  )
    return building(1, q, roomsRequested);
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
    const dir = q.match(
      /\b(north|south|west|east)(?:ward|wards)?\b(?=.{0,50}\b(?:room|chamber)\b)|\b(?:room|chamber)\b.{0,24}?\b(north|south|west|east)\b/i,
    );
    const bearing = (dir?.[1] ?? dir?.[2])?.toLowerCase();
    // Rotate the whole network to preserve the right angles at both junctions.
    const turns = bearing
      ? (["east", "south", "west", "north"].indexOf(bearing) -
          (count === 1 ? 1 : 0) +
          4) %
        4
      : 0;

    last = add(
      count === 1 ? 36 : 78,
      68,
      "Chamber",
      last,
      /big|large|great/i.test(q) ? 19 : 13,
    );
    for (let i = 0; i < turns; i++)
      for (const p of nodes) [p.x, p.y] = [100 - p.y, p.x];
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
export function editMap(
  text: string,
  previous: MapRecipe[],
): MapRecipe | undefined {
  const clauses = text.split(
    /(?:,?\s+(?:and(?: then)?|then)\s+|[.;,]\s*(?:then )?)(?=(?:please )?(?:rename|add|put|place|make|move|remove|keep|change|turn|extend|switch|connect|vary|lock|unlock)\b)/i,
  );
  if (clauses.length > 12) return;
  const versions = [...previous];
  for (const clause of clauses) {
    const command =
      versions.length > previous.length
        ? afterBranch(clause, versions.at(-2), versions.at(-1))
        : clause;
    const next = editOne(command, versions);
    if (!next) return;
    versions.push(next);
  }
  return versions.at(-1);
}
function editOne(text: string, previous: MapRecipe[]) {
  const source = previous.at(-1),
    q = text
      .trim()
      .toLowerCase()
      .replace(/^(?:(?:can|could|would) you )?(?:please )?/, "")
      .replace(/[.!?]+$/, "");
  if (
    !source ||
    !/^(?:please )?(?:rename|add|put|place|make|move|remove|keep|change|turn|undo|extend|switch|connect|vary|lock|unlock)\b/.test(
      q,
    )
  )
    return;
  const undo = q.match(
    /^undo (?:the )?last (?:(\d+|one|two|three|four|five) )?(?:map )?change/,
  );
  if (undo)
    return previous.at(
      -1 - (Number(undo[1]) || (undo[1] ? words.indexOf(undo[1]) : 1)),
    );
  if (
    /^(?:please )?(?:add|extend with) (?:a |one |another |a new |an extra )?(?:floor|storey|story|level)\b/.test(
      q,
    )
  )
    return addFloor(source);
  const fixture = editFixture(source, q, features);
  if (fixture !== null) return fixture;
  const roomChange = changeRoom(source, q);
  if (roomChange) return roomChange;
  const m = structuredClone(source);
  const onFloor = (n: Node) =>
    !n.secret && !n.inlineFixture && (n.level ?? 0) === (m.floor ?? 0);
  if (
    m.network &&
    /^(?:please )?(?:add|put|extend).*?(?:another|a|new) (?:t[- ])?junction/.test(
      q,
    ) &&
    !q.includes("room")
  ) {
    let net = m.network;
    const from = net.nodes.findLastIndex(onFloor);
    if (from < 0 || net.nodes.length > 61 || net.links.length > 253) return;
    net = addPoint(net, from, "Junction");
    const point = net.nodes.length - 1;
    net = addPoint(addPoint(net, point, "Exit"), point, "Exit");
    net.nodes[point].label =
      "T " +
      (net.nodes.filter((n) => onFloor(n) && /^T /.test(n.label)).length + 1);
    return { ...m, network: net };
  }
  if (/torches/.test(q) && /crystal/.test(q) && m.network) {
    for (const node of m.network.nodes)
      if (onFloor(node) && node.feature === "Torch") node.feature = "Crystal";
  } else if (/narrow|wider/.test(q)) m.width = /narrow/.test(q) ? 12 : 26;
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
    const room = nodes.findLast((n) => n.radius && onFloor(n));
    const which = q.match(
      /(first|second|third|fourth|fifth|\d+)(?:st|nd|rd|th)? (?:t[- ])?junction/,
    )?.[1];
    const index = which
      ? nodes.findIndex(
          (n) =>
            onFloor(n) &&
            n.label ===
              "T " +
                (Number(which) ||
                  ["", "first", "second", "third", "fourth", "fifth"].indexOf(
                    which,
                  )),
        )
      : nodes.findLastIndex(onFloor);
    if (index < 0) return;
    const dx = /west|left/.test(q) ? -1 : /east|right/.test(q) ? 1 : 0;
    const dy = /north|above|up\b/.test(q)
      ? -1
      : /south|below|down|further away/.test(q)
        ? 1
        : 0;
    const clamp = (n: number) => Math.max(5, Math.min(95, n));
    if (which && /move|further away/.test(q)) {
      if (!dx && !dy) return;
      const t = nodes[index];
      t.x = clamp(t.x + dx * 10);
      t.y = clamp(t.y + dy * 10);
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
      if (!onFloor(nodes[0])) return;
      nodes[0].x = q.includes("east") ? 100 : 0;
      nodes[0].y = q.includes("bottom") ? 100 : 0;
    } else if (
      /(?:add|put).*\b(room|chamber|passage)\b/.test(q) &&
      nodes.length < 64 &&
      links.length < 256
    ) {
      const from = index;
      const x = clamp(nodes[from].x + dx * 22);
      const y = clamp(nodes[from].y + (dy || (!dx ? 1 : 0)) * 22);
      nodes.push({
        level: nodes[from].level,
        label: q.includes("secret") ? "Secret room" : "Room " + nodes.length,
        x,
        y,
        radius: 8,
        secret: q.includes("secret"),
      });
      links.push([from, nodes.length - 1]);
    } else return;
  } else return;
  return m;
}
export const features = [
  "Plain",
  "Door",
  "Locked door",
  "Bridge",
  "Stairs",
  "Pit",
  "Torch",
  "Chest",
  "Water",
  "Fog",
  "Crystal",
  "Trap",
  "Key",
  "Altar",
  "Rubble",
  "Ladder",
  "Pillar",
] as const;
export type Feature = (typeof features)[number];
export function spaceRooms(net: Network) {
  const next = structuredClone(net);
  const rooms = next.nodes.filter((n) => n.radius);
  for (let pass = 0; pass < 20; pass++)
    for (const [i, n] of rooms.entries())
      for (const other of rooms.slice(0, i)) {
        if ((n.level ?? 0) !== (other.level ?? 0)) continue;
        const x = n.x - other.x,
          y = n.y - other.y,
          d = Math.hypot(x, y),
          gap = n.radius! + other.radius! + 1 - d;
        if (gap <= 0) continue;
        for (const [j, point] of [n, other].entries()) {
          if (point.feature === "Stairs") continue;
          const amount =
            gap *
            (j ? -1 : 1) *
            (n.feature === "Stairs" || other.feature === "Stairs" ? 1 : 0.5);
          const clamp = (v: number) =>
            Math.max(point.radius!, Math.min(100 - point.radius!, v));
          point.x = clamp(point.x + (d ? x / d : 1) * amount);
          point.y = clamp(point.y + (d ? y / d : 0) * amount);
        }
      }
  return next;
}
// Do not accept a disconnected layout or let a designer drop explicit rooms
// and junctions. Only count real, public connections, including door links.
export function respectsLayout(next: Network, base?: Network) {
  if (!validNetwork(next) || next.nodes.length < 2 || next.nodes[0].secret)
    return false;
  const seen = new Set<string>();
  const neighbors = next.nodes.map(() => 0);
  for (const [a, b] of next.links) {
    const key = Math.min(a, b) + ":" + Math.max(a, b);
    if (seen.has(key)) return false;
    seen.add(key);
    const p = next.nodes[a],
      q = next.nodes[b];
    if (
      (p.level ?? 0) === (q.level ?? 0) &&
      Math.hypot(p.x - q.x, p.y - q.y) < 1
    )
      return false;
    if (!p.secret && !q.secret) {
      neighbors[a]++;
      neighbors[b]++;
    }
  }
  if (checkNetwork(next).length) return false;
  if (!base) return true;
  const minimum = base.nodes.filter((n) => /^T \d+$/.test(n.label)).length;
  const rooms = (map: Network) =>
    map.nodes.filter((n) => n.radius && !n.secret).length;
  return (
    neighbors.filter((d) => d === 3).length >= minimum &&
    rooms(next) >= rooms(base) &&
    (!base.nodes.some((n) => n.secret) || next.nodes.some((n) => n.secret))
  );
}

export function checkNetwork(net: Network) {
  const problems = new Set<string>();
  for (const [a, b] of net.links) {
    const u = net.nodes[a],
      v = net.nodes[b];
    if ((u.level ?? 0) === (v.level ?? 0)) continue;
    if (u.feature !== "Stairs" || v.feature !== "Stairs")
      problems.add(
        "Use stairs to connect " + u.label + " and " + v.label + ".",
      );
    else if (u.x !== v.x || u.y !== v.y)
      problems.add(
        "Align " + u.label + " and " + v.label + " by moving either landing.",
      );
  }
  const { nodes, links } = net;
  if (nodes.some((n) => n.feature === "Locked door")) {
    const open = {
      nodes,
      links: links.filter(([a, b]) =>
        [a, b].every(
          (i) => nodes[i].feature !== "Locked door" && !nodes[i].secret,
        ),
      ),
    };
    if (
      !nodes.some(
        (n, i) => n.feature === "Key" && !n.secret && route(open, 0, i).length,
      )
    )
      problems.add(
        "Place a key on a reachable path before the first locked door.",
      );
  }
  for (const [i, n] of nodes.entries()) {
    if (!route(net, 0, i).length && i)
      problems.add(n.label + " is unreachable from the entrance.");
    if (
      n.feature === "Stairs" &&
      !links.some(
        ([a, b]) =>
          (i === a || i === b) &&
          (nodes[i === a ? b : a]?.level ?? 0) !== (n.level ?? 0) &&
          nodes[i === a ? b : a]?.feature === "Stairs",
      )
    )
      problems.add(n.label + " has no stairs destination.");
    if (n.radius)
      for (const m of nodes.slice(0, i)) {
        if (
          m.radius &&
          (n.level ?? 0) === (m.level ?? 0) &&
          Math.hypot(n.x - m.x, n.y - m.y) < n.radius + m.radius
        )
          problems.add(m.label + " overlaps " + n.label + ".");
      }
    if (n.feature === "Locked door") {
      const endpoints = links
        .filter(([a, b]) => a === i || b === i)
        .map(([a, b]) => (a === i ? b : a));
      const bypass = {
        nodes,
        links: links.filter(([a, b]) => a !== i && b !== i),
      };
      if (
        endpoints.some((a, j) =>
          endpoints.slice(j + 1).some((b) => route(bypass, a, b).length),
        )
      )
        problems.add("Another route bypasses " + n.label + ".");
    }
  }
  return [...problems];
}
export function floorNetwork(net: Network, level: number) {
  const list = net.nodes
    .map((n, i) => ({ n, i }))
    .filter(({ n }) => (n.level ?? 0) === level);
  const ids = list.map((p) => p.i);
  return {
    nodes: list.map((p) => p.n),
    links: net.links
      .filter(([a, b]) => ids.includes(a) && ids.includes(b))
      .map(([a, b]): [number, number] => [ids.indexOf(a), ids.indexOf(b)]),
  };
}
export function addPoint(net: Network, from: number, kind: string) {
  const src = net.nodes[from],
    id = net.nodes.length;
  if (!src || id >= 64)
    throw Error("Choose a point in a layout with fewer than 64 points.");
  const level = src.level ?? 0;
  const stairs = kind === "Stairs";
  const next = structuredClone(net);
  if (stairs) next.nodes[from].feature = "Stairs";
  const offsets = [
    [22, 0],
    [0, 22],
    [-22, 0],
    [0, -22],
    [18, 18],
    [-18, -18],
    [18, -18],
    [-18, 18],
  ];
  const [dx, dy] = stairs
    ? [0, 0]
    : (offsets.find(
        ([x, y]) =>
          src.x + x >= 5 &&
          src.x + x <= 95 &&
          src.y + y >= 5 &&
          src.y + y <= 95 &&
          !net.nodes.some(
            (n) =>
              (n.level ?? 0) === level &&
              Math.hypot(n.x - src.x - x, n.y - src.y - y) < 14,
          ),
      ) ?? [0, 0]);
  next.nodes.push({
    x: src.x + dx,
    y: src.y + dy,
    label: kind + " " + id,
    level: level + (stairs ? 1 : 0),
    feature: stairs ? "Stairs" : "Plain",
    radius: kind.includes("room") ? 8 : undefined,
    rect: kind === "Square room",
    secret: kind === "Secret room",
  });
  next.links.push([from, id]);
  return next;
}
export function validNetwork(raw: unknown): raw is Network {
  const n = raw as Network;
  return (
    !!n &&
    Array.isArray(n.nodes) &&
    n.nodes.length > 0 &&
    n.nodes.length <= 64 &&
    n.nodes.every(
      (p) =>
        p &&
        typeof p.label === "string" &&
        p.label.length <= 80 &&
        (p.secret === undefined || typeof p.secret === "boolean") &&
        (p.rect === undefined || typeof p.rect === "boolean") &&
        [p.x, p.y].every((x) => Number.isFinite(x) && x >= 0 && x <= 100) &&
        (p.radius === undefined ||
          (Number.isFinite(p.radius) && p.radius > 0 && p.radius <= 40)) &&
        (p.level === undefined ||
          (Number.isInteger(p.level) && p.level >= 0 && p.level < 12)) &&
        (p.furnishing === undefined || furnishings.includes(p.furnishing)) &&
        (p.inlineFixture === undefined ||
          typeof p.inlineFixture === "boolean") &&
        (!p.feature || features.includes(p.feature)),
    ) &&
    Array.isArray(n.links) &&
    n.links.length <= 256 &&
    n.links.every(
      (l) =>
        Array.isArray(l) &&
        l.length === 2 &&
        l[0] !== l[1] &&
        l.every((i) => Number.isInteger(i) && i >= 0 && i < n.nodes.length),
    )
  );
}
