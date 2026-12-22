import type { Feature, MapRecipe, Network, Node } from "./maps";

// Match exact room names or their unique furnishing on this floor. Never
// silently select one of several bedrooms or reveal an unnamed secret point.
function point(net: Network, floor: number, name: string) {
  let target = name.replace(/^the /, "");
  const t = target.match(
    /^(first|second|third|fourth|fifth|\d+)(?:st|nd|rd|th)? (?:t[- ])?junction$/,
  );
  if (t)
    target =
      "t " +
      (Number(t[1]) ||
        ["", "first", "second", "third", "fourth", "fifth"].indexOf(t[1]));
  const matches = net.nodes.flatMap((n, i) => {
    if ((n.level ?? 0) !== floor || n.secret) return [];
    const label = n.label.toLowerCase();
    return [
      label,
      label.replace(/ · \d+$/, ""),
      n.furnishing?.toLowerCase(),
    ].includes(target)
      ? [i]
      : [];
  });
  return matches.length === 1 ? matches[0] : undefined;
}

// Null means this is not a fixture request. Undefined means we recognised
// one but cannot safely apply it. Avoid falling through to broad edits like
// adding a new room when the user asked to put a key in an existing room.
export function editFixture(
  source: MapRecipe,
  input: string,
  features: readonly Feature[],
): MapRecipe | null | undefined {
  const q = input.replace(/^please /, "").replace(/[.!?]+$/, "");
  const level = q.match(
    / on (?:the )?(?:floor (\d+)|(ground|first|second|third|fourth|fifth|\d+)(?:st|nd|rd|th)? floor)$/,
  );
  const floor = level
    ? (Number(level[1] ?? level[2]) ||
        ["", "first", "second", "third", "fourth", "fifth"].indexOf(
          level[2] === "ground" ? "first" : level[2],
        )) - 1
    : (source.floor ?? 0);
  const request = level ? q.slice(0, level.index) : q;
  const join = request.match(/^connect (.+?) (?:to|with) (.+)$/);
  const door = request.match(
    /^(?:add|put|place) (?:a |the )?(locked door|door|bridge) between (.+?) and (.+)$/,
  );
  const place = request.match(
    /^(add|put|place|remove) (?:a |an |the )?([a-z ]+?) (in|at|from|to) (.+)$/,
  );
  const feature = features.find((f) => f.toLowerCase() === place?.[2]);
  if (!join && !door && !feature) return null;
  if (source.layout !== "Connected" || !source.network) return;
  const net = structuredClone(source.network);
  const { nodes, links } = net;
  if (join || door) {
    const a = point(net, floor, join?.[1] ?? door![2]);
    const b = point(net, floor, join?.[2] ?? door![3]);
    if (a === undefined || b === undefined || a === b || links.length >= 256)
      return;
    const edge = links.findIndex(
      ([i, j]) => (i === a && j === b) || (i === b && j === a),
    );
    if (door) {
      // Split an existing corridor rather than adding a second parallel route.
      if (edge < 0 || nodes.length >= 64) return;
      const u = nodes[a],
        v = nodes[b];
      const length = Math.hypot(u.x - v.x, u.y - v.y);
      const start = u.radius ?? 0,
        end = v.radius ?? 0;
      if (length - start - end < 3) return;
      const t = (length + start - end) / (2 * length);
      const x = u.x + (v.x - u.x) * t,
        y = u.y + (v.y - u.y) * t;
      if (
        nodes.some(
          (n) =>
            (n.level ?? 0) === floor &&
            Math.hypot(n.x - x, n.y - y) < (n.radius ?? 0) + 1,
        )
      )
        return;
      const fixture = features.find((f) => f.toLowerCase() === door[1])!;
      const id =
        nodes.push({
          label: fixture + " " + (nodes.length + 1),
          level: floor,
          feature: fixture,
          inlineFixture: true,
          x,
          y,
        }) - 1;
      links.splice(edge, 1, [a, id], [id, b]);
    } else {
      if (edge >= 0) return;
      links.push([a, b]);
    }
  } else if (place && feature) {
    if (feature === "Stairs" || feature === "Plain") return;
    const i = point(net, floor, place[4]);
    if (i === undefined) return;
    const old = nodes[i].feature ?? "Plain";
    const remove = place[1] === "remove";
    if (
      remove !== (place[3] === "from") ||
      old !== (remove ? feature : "Plain")
    )
      return;
    nodes[i].feature = remove ? "Plain" : feature;
  }
  return { ...source, floor, network: net };
}

// A door splits one path into two links, without changing its width.
export function corridorSpan(width: number, net: Network) {
  return (
    width * (net.nodes.filter((n) => !n.inlineFixture).length > 8 ? 0.25 : 0.4)
  );
}

// Door art and exported bounds must both span the corridor, even when it
// runs vertically. Never leak a hidden branch via the angle of the portal.
export function doorAngle(net: Network, door: Node) {
  const id = net.nodes.indexOf(door);
  for (const [a, b] of net.links) {
    if (a !== id && b !== id) continue;
    const other = net.nodes[a === id ? b : a];
    if (other.secret || (other.level ?? 0) !== (door.level ?? 0)) continue;
    return Math.atan2(other.y - door.y, other.x - door.x) % Math.PI;
  }
  return 0;
}
