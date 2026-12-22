import type { MapRecipe, Network, Node } from "./maps";

// Use the same coordinates on each floor. The stairwell is an ordinary
// editable point, and all passages are ordinary links.
export function building(floors: number): Network {
  const net: Network = { nodes: [], links: [] };
  for (let level = 0; level < Math.min(12, floors); level++) {
    const start = net.nodes.length;
    const names = level
      ? ["Bedroom", "Study", "Gallery", "Guest room"]
      : ["Entrance", "Kitchen", "Hall", "Store"];
    for (let i = 0; i < 4; i++) {
      net.nodes.push({
        level,
        x: i % 2 ? 72 : 28,
        y: i < 2 ? 72 : 28,
        label: names[i] + " · " + (level + 1),
        radius: 17,
        rect: true,
        feature: i === 3 ? "Chest" : i === 2 ? "Torch" : "Plain",
      });
    }
    net.nodes.push({
      level,
      x: 50,
      y: 50,
      label: floors > 1 ? "Stairs " + (level + 1) : "Landing",
      feature: floors > 1 ? "Stairs" : "Plain",
      rect: true,
      radius: 7,
    });
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [0, 4],
      [4, 3],
    ])
      net.links.push([start + a, start + b]);
    if (level > 0) net.links.push([start - 1, start + 4]);
  }
  return net;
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
