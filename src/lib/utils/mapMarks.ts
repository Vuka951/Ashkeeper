import type { MapRecipe, Network } from "./maps";
export const tools = [
  "Room",
  "Passage",
  "Wall",
  "River",
  "Trees",
  "Door",
  "Torch",
  "Table",
  "Bed",
  "Pond",
  "Meadow",
  "Road",
  "Sand",
  "Cliff",
] as const;
export type Point = [number, number];
export type Mark = {
  kind: (typeof tools)[number];
  floor: number;
  points: Point[];
};
export function minPoints(kind: Mark["kind"]) {
  return ["Room", "Pond", "Meadow", "Sand"].includes(kind)
    ? 3
    : ["Passage", "Wall", "River", "Road", "Cliff"].includes(kind)
      ? 2
      : 1;
}
export function validMarks(value: unknown): value is Mark[] {
  return (
    Array.isArray(value) &&
    value.length <= 128 &&
    value.every(
      (m) =>
        m &&
        tools.includes(m.kind) &&
        Number.isInteger(m.floor) &&
        m.floor >= 0 &&
        m.floor < 12 &&
        Array.isArray(m.points) &&
        m.points.length >= minPoints(m.kind) &&
        m.points.length <= 64 &&
        m.points.every(
          (p: unknown) =>
            Array.isArray(p) &&
            p.length === 2 &&
            p.every((v) => Number.isFinite(v) && v >= 0 && v <= 100),
        ),
    )
  );
}
export function marksFor(m: MapRecipe) {
  return validMarks(m.marks)
    ? m.marks.filter((p) => p.floor === (m.floor ?? 0))
    : [];
}

// Connect each detached group by its nearest pair, preferring links on the
// current floor. New landings preserve any objects on the existing nodes.
export function reconnect(input: Network): Network {
  const net = structuredClone(input),
    { nodes, links } = net;
  while (links.length < 256) {
    const reachable = new Set([0]);
    for (const n of reachable)
      for (const [a, b] of links) {
        if (n === a) reachable.add(b);
        if (n === b) reachable.add(a);
      }
    if (reachable.size === nodes.length) break;
    let best = Infinity,
      from = 0,
      to = 0;
    for (const a of reachable)
      for (const [b, v] of nodes.entries()) {
        if (reachable.has(b)) continue;
        const u = nodes[a];
        const distance =
          Math.hypot(u.x - v.x, u.y - v.y) +
          Math.abs((u.level ?? 0) - (v.level ?? 0)) * 1000 +
          (u.secret || v.secret ? 150 : 0);
        if (distance < best) {
          best = distance;
          from = a;
          to = b;
        }
      }
    const u = nodes[from],
      v = nodes[to];
    if ((u.level ?? 0) === (v.level ?? 0)) {
      links.push([from, to]);
      continue;
    }
    if (nodes.length > 62 || links.length > 253) break;
    const id = nodes.length;
    for (const point of [u, v])
      nodes.push({
        x: (u.x + v.x) / 2,
        y: (u.y + v.y) / 2,
        level: point.level,
        feature: "Stairs",
        label: "Stairs " + id,
        secret: !!(u.secret || v.secret),
      });
    links.push([from, id], [id, id + 1], [id + 1, to]);
  }
  return net;
}
