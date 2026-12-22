import type { MapRecipe, Network, Node } from "./maps";

import type { Mark } from "./mapMarks";

export const furnishings = [
  "Dining hall",
  "Kitchen",
  "Bedroom",
  "Library",
  "Storehouse",
  "Workshop",
  "Chapel",
  "Garden",
  "Bare",
] as const;
export type Furnishing = (typeof furnishings)[number];

const requestedRooms: [RegExp, Furnishing][] = [
  [/dining|great hall|banquet|mess hall/i, "Dining hall"],
  [/kitchen|galley/i, "Kitchen"],
  [/bedroom|dormitory|barracks/i, "Bedroom"],
  [/library|study|office|archive/i, "Library"],
  [/storeroom|warehouse|storehouse|cellar|pantry/i, "Storehouse"],
  [/workshop|smithy|forge/i, "Workshop"],
  [/chapel|shrine|temple/i, "Chapel"],
  [/courtyard|greenhouse/i, "Garden"],
];
function roomPlan(prompt: string, level: number): Furnishing[] {
  if (level > 0)
    return /castle|fort/i.test(prompt)
      ? ["Library", "Bedroom", "Chapel", "Storehouse"]
      : ["Bedroom", "Library", "Bedroom", "Dining hall"];
  if (/castle|fort/i.test(prompt))
    return ["Dining hall", "Chapel", "Workshop", "Storehouse"];
  if (/tavern|inn/i.test(prompt))
    return ["Dining hall", "Kitchen", "Dining hall", "Storehouse"];
  if (/office|school/i.test(prompt))
    return ["Library", "Library", "Workshop", "Dining hall"];
  return ["Dining hall", "Kitchen", "Library", "Bedroom"];
}

// A landing occupies the centre aisle on every floor. Rooms are linked by
// side passages. Keep the 64-point map budget even for twelve-storey towers.
export function building(floors: number, prompt = "", count = 4): Network {
  const net: Network = { nodes: [], links: [] };
  const levels = Math.min(12, Math.max(1, Math.trunc(floors)));
  const requested = requestedRooms
    .filter(([pattern]) => pattern.test(prompt))
    .map(([, name]) => name);
  const rooms = Math.min(
    10,
    Math.floor(64 / levels) - 1,
    Math.max(count || 4, requested.length),
  );
  const rows = Math.ceil(rooms / 2),
    radius = Math.min(17, Math.floor(37 / rows));
  for (let level = 0; level < levels; level++) {
    const start = net.nodes.length,
      landing = start + rooms;
    const plan = roomPlan(prompt, level);
    const middle = Math.floor((rows - 1) / 2);
    for (let i = 0; i < rooms; i++) {
      const row = Math.floor(i / 2);
      const furnishing = (!level && requested[i]) || plan[i % plan.length];
      net.nodes.push({
        level,
        x: i % 2 ? 73 : 27,
        y: 90 - ((row + 0.5) * 80) / rows,
        label: furnishing + " " + (i + 1) + " · " + (level + 1),
        furnishing,
        radius,
        rect: true,
        feature: "Plain",
      });
      if (i >= 2) net.links.push([start + i - 2, start + i]);
      if (row === middle) net.links.push([start + i, landing]);
      else if (i % 2) net.links.push([start + i - 1, start + i]);
    }
    net.nodes.push({
      level,
      x: 50,
      y: 50,
      label: levels > 1 ? "Stairs " + (level + 1) : "Landing",
      feature: levels > 1 ? "Stairs" : "Plain",
      rect: true,
      radius: 5,
    });
    if (level > 0) net.links.push([start - 1, landing]);
  }
  return net;
}

export function buildingGrounds(
  prompt: string,
  network?: Network,
): Mark[] | undefined {
  if (!network?.nodes.some((n) => n.furnishing)) return;
  const marks: Mark[] = [];
  const place = (kind: Mark["kind"], ...points: Mark["points"]) =>
    marks.push({ kind, floor: 0, points });
  const wants = (name: string) =>
    new RegExp("\\b(?:" + name + ")\\b", "i").test(prompt) &&
    !new RegExp(
      "\\b(?:no|without|avoid|exclude) (?:a |any )?(?:" + name + ")\\b",
      "i",
    ).test(prompt);
  if (wants("garden|lawn|meadow|yard|grounds"))
    place("Meadow", [0, 0], [95, 0], [95, 11], [0, 11]);
  if (wants("forest|woodland|trees|garden|woods")) {
    for (const x of [6, 17, 31, 45, 57, 79, 91])
      place("Trees", [x, 5 + Math.sin(x) * 2]);
    for (const y of [20, 38, 53, 71, 87]) place("Trees", [4, y]);
  }
  if (wants("river|stream|canal"))
    place("River", [96, 0], [94, 20], [97, 42], [94, 75], [96, 100]);
  if (wants("pond"))
    place("Pond", [49, 2], [68, 1], [72, 7], [64, 11], [48, 9]);
  if (wants("road|driveway|path|approach"))
    place("Road", [27, 86], [27, 93], [29, 95], [42, 100]);
  return marks.length ? marks : undefined;
}

export function movePoint(
  net: Network,
  index: number,
  x: number,
  y: number,
): Network {
  const moving = new Set([index]);
  for (const id of moving) {
    const src = net.nodes[id];
    if (src.feature !== "Stairs") continue;
    for (const [a, b] of net.links) {
      if (a !== id && b !== id) continue;
      const to = a === id ? b : a,
        other = net.nodes[to];
      if (other.feature === "Stairs" && (src.level ?? 0) !== (other.level ?? 0))
        moving.add(to);
    }
  }
  return {
    ...net,
    nodes: net.nodes.map((n, i) => (moving.has(i) ? { ...n, x, y } : n)),
  };
}
export function addFloor(recipe: MapRecipe): MapRecipe | undefined {
  if (!recipe.network || recipe.layout !== "Connected") return;
  const { nodes } = recipe.network;
  const level = Math.max(...nodes.map((n) => n.level ?? 0));
  if (level >= 11) return;
  const ids = nodes.flatMap((n, i) => ((n.level ?? 0) === level ? [i] : []));
  const candidates = ids.filter((i) => !nodes[i].secret);
  if (!candidates.length) return;
  const copy = structuredClone(recipe),
    net = copy.network!;
  let anchor = candidates.find((i) => nodes[i].feature === "Stairs");
  if (anchor === undefined) {
    const room = candidates.find((i) => nodes[i].radius) ?? candidates[0];
    const { x, y } = nodes[room];
    // Preserve furniture and features on the room at the foot of the stairs.
    const landing: Node = {
      label: "Stairs " + (level + 1),
      x: x < 50 ? x + 5 : x - 5,
      y,
      level,
      feature: "Stairs",
    };
    anchor = net.nodes.push(landing) - 1;
    net.links.push([room, anchor]);
    ids.push(anchor);
  }
  const next = level + 1;
  const offsets = new Map<number, number>();
  for (const id of ids) {
    const n = net.nodes[id];
    offsets.set(
      id,
      net.nodes.push({
        ...n,
        level: next,
        label: n.label.replace(/ · \d+$/, "").slice(0, 70) + " · " + (next + 1),
        feature: n.feature === "Stairs" && id !== anchor ? "Plain" : n.feature,
      }) - 1,
    );
  }
  for (const [a, b] of [...net.links]) {
    if (offsets.has(a) && offsets.has(b))
      net.links.push([offsets.get(a)!, offsets.get(b)!]);
  }
  net.links.push([anchor, offsets.get(anchor)!]);
  if (net.nodes.length > 64 || net.links.length > 256) return;
  if (copy.marks) {
    const extra = copy.marks
      .filter((m) => m.floor === level)
      .map((m) => ({ ...m, floor: next }));
    if (copy.marks.length + extra.length > 128) return;
    copy.marks.push(...extra);
  }
  copy.floor = next;
  return copy;
}

export function refurnish(
  net: Network,
  index: number,
  style: Furnishing,
): Network {
  const room = net.nodes[index];
  if (!room?.radius) return net;
  const label =
    room.furnishing && room.label.startsWith(room.furnishing)
      ? (style + room.label.slice(room.furnishing.length)).slice(0, 80)
      : room.label;
  return {
    ...net,
    nodes: net.nodes.map((n, i) =>
      i === index ? { ...n, label, furnishing: style } : n,
    ),
  };
}

export function changeRoom(
  recipe: MapRecipe,
  q: string,
): MapRecipe | undefined {
  const net = recipe.network;
  if (recipe.layout !== "Connected" || !net) return;
  const match = q.match(
    /^(?:please )?(?:turn|make|change) (.+?) (?:into|to) (.+)$/i,
  );
  if (!match) return;
  const requested = requestedRooms.find(([pattern]) =>
    pattern.test(match[1]),
  )?.[1];
  const next = requestedRooms.find(([pattern]) => pattern.test(match[2]))?.[1];
  if (!requested || !next) return;
  const number = q.match(/\bfloor (\d+)\b/)?.[1];
  const floor = number
    ? Number(number) - 1
    : /\b(?:second|2nd) floor\b/.test(q)
      ? 1
      : /\b(?:ground|first|1st) floor\b/.test(q)
        ? 0
        : (recipe.floor ?? 0);
  const candidates = net.nodes.flatMap((n, i) =>
    n.furnishing === requested && (n.level ?? 0) === floor && !n.secret
      ? [i]
      : [],
  );
  if (candidates.length !== 1) return;
  return { ...recipe, floor, network: refurnish(net, candidates[0], next) };
}
