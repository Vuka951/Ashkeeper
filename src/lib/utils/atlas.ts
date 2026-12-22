import type { MapRecipe, Network } from "./maps";

// One connected route graph, shared by editable maps and image guidance.
// Scale controls the density of paths, vegetation and built-up areas.
export type Atlas = {
  scale: "City" | "Village" | "Region" | "Wilderness";
  river: boolean;
  walls: boolean;
};
export function atlasOptions(text: string): Atlas | undefined {
  if (
    /\b(floor ?plans?|corr?idors?|interior|junctions?|chambers?|rooms?|three[- ]way|passages?|dungeons?|floors?|isometric|perspective|first.person|skyline|portrait|street.level|underground)\b/i.test(
      text,
    )
  )
    return;
  const scale = /\b(region(?:al)?|kingdom|country|continent|world)\b/i.test(
    text,
  )
    ? "Region"
    : /\b(city|metropolis|urban|capital|town|district)\b/i.test(text)
      ? "City"
      : /\b(village|hamlet|settlement)\b/i.test(text)
        ? "Village"
        : /\b(wilderness|woodlands?|forest)\b/i.test(text)
          ? "Wilderness"
          : undefined;
  if (!scale) return;
  const wants = (word: string) =>
    new RegExp("\\b(?:" + word + ")\\b", "i").test(text) &&
    !new RegExp(
      "\\b(?:without|no|avoid|exclude)\\b[^,.;]{0,20}\\b(?:" + word + ")\\b",
      "i",
    ).test(text);
  return {
    scale,
    river: wants("river|riverside|canal|bridges?"),
    walls: wants("walls?|walled|fortified|ramparts"),
  };
}
export function randomFrom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function atlasRecipe(options: Atlas, seed: number): MapRecipe {
  const rng = randomFrom(seed),
    city = options.scale === "City",
    outdoors = options.scale === "Wilderness";
  const count = city ? 5 : 3,
    center = (count - 1) / 2;
  const network: Network = { nodes: [], links: [] };
  for (let j = 0; j < count; j++)
    for (let i = 0; i < count; i++) {
      const id = j * count + i,
        hub = i === center && j === center;
      const x = 50 + (i - center) * (city ? 17 : 29),
        y = 50 + (j - center) * (city ? 16 : 27);
      const label = hub
        ? outdoors
          ? "Clearing"
          : options.scale === "Region"
            ? "Capital"
            : "Market"
        : (outdoors
            ? "Trail"
            : options.scale === "Region"
              ? "Town"
              : city
                ? "Ward"
                : "Lane") +
          " " +
          (id + 1);
      network.nodes.push({
        x: x + (rng() - 0.5) * 9,
        y: y + (rng() - 0.5) * 10,
        label,
        radius: hub ? 4 : undefined,
      });
      const n = network.nodes[id];
      if (options.walls) {
        const r = Math.hypot((n.x - 50) / 39, (n.y - 50) / 37);
        if (r > 1) {
          n.x = 50 + (n.x - 50) / r;
          n.y = 50 + (n.y - 50) / r;
        }
      }
      if (i && (!outdoors || j === center || rng() > 0.7))
        network.links.push([id - 1, id]);
      if (j) network.links.push([id - count, id]);
    }
  if (city || options.walls) {
    for (const [x, y, label, from] of [
      [50, 0, "North", center],
      [100, 50, "East", center * count + count - 1],
      [50, 100, "South", count * (count - 1) + center],
      [0, 50, "West", center * count],
    ] as const) {
      network.links.push([from, network.nodes.length]);
      network.nodes.push({
        x,
        y,
        label: label + (options.walls ? " gate" : " road"),
      });
    }
  }
  return {
    kind: "map",
    atlas: options,
    network,
    theme: options.scale,
    layout: "Connected",
    width: city ? 3 : 2,
    seed,
    grid: false,
    lock: true,
  };
}
