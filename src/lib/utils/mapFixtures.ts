import type { Feature, MapRecipe, Network, Node } from "./maps";

function canonical(label: string) {
  return label.trim().toLowerCase().replace(/^the /, "");
}

// Match exact room names or their unique furnishing on this floor. Never
// silently select one of several bedrooms or reveal an unnamed secret point.
function point(net: Network, floor: number, name: string) {
  let target = canonical(name).replace(/^t[- ]?(\d+)$/, "t $1");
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
    const label = canonical(n.label);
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

function roomLabel(name: string) {
  return name.replace(/(?:^|[ -])\p{L}/gu, (part) => part.toUpperCase());
}

// Resolve a named branch on one floor. If the requested side is full,
// do not clamp the new room onto its parent or create an accidental shortcut.
function branch(source: MapRecipe, floor: number, match: RegExpMatchArray) {
  if (!source.network || source.layout !== "Connected") return;
  const net = source.network,
    { nodes, links } = net;
  if (nodes.length >= 64 || links.length >= 256) return;
  const [, secret, name, direction, origin] = match;
  const from = point(net, floor, origin);
  if (from === undefined || nodes[from].inlineFixture) return;
  const parent = nodes[from];
  const label = name
    ? roomLabel(name)
    : (secret ? "Secret room " : "Room ") + (nodes.length + 1);
  if (
    point(net, floor, label.toLowerCase()) !== undefined ||
    nodes.some(
      (n) =>
        (n.level ?? 0) === floor && canonical(n.label) === canonical(label),
    )
  )
    return;
  const dx = direction === "east" ? 1 : direction === "west" ? -1 : 0;
  const dy = direction === "south" ? 1 : direction === "north" ? -1 : 0;
  const margin = corridorSpan(source.width, net) / 2;
  const onFloor = (n: Node) => (n.level ?? 0) === floor;
  const distance = (x: number, y: number, a: Node, b: Node) => {
    const vx = b.x - a.x,
      vy = b.y - a.y;
    const t = Math.max(
      0,
      Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy || 1)),
    );
    return Math.hypot(x - a.x - vx * t, y - a.y - vy * t);
  };
  const radius = 7;
  for (let length = 30; length >= (parent.radius ?? 0) + radius + 3; length--) {
    const x = parent.x + length * dx,
      y = parent.y + length * dy;
    if (Math.min(x, y, 100 - x, 100 - y) < radius + 1) continue;
    const room: Node = { x, y, label, level: floor, radius, secret: !!secret };
    if (
      nodes.some(
        (n) =>
          onFloor(n) &&
          n !== parent &&
          (Math.hypot(x - n.x, y - n.y) < radius + (n.radius ?? margin) + 1 ||
            distance(n.x, n.y, parent, room) < (n.radius ?? margin) + margin),
      )
    )
      continue;
    let split = -1;
    if (
      links.some(([i, j], edge) => {
        const a = nodes[i],
          b = nodes[j];
        if (!onFloor(a) || !onFloor(b)) return false;
        // When the requested bearing follows a corridor, insert the room
        // into that corridor. Never create a parallel edge or hide a route.
        const end = a === parent ? b : b === parent ? a : undefined;
        const gap = distance(x, y, a, b);
        if (
          gap < 0.001 &&
          !secret &&
          end &&
          !end.secret &&
          !end.inlineFixture &&
          split < 0
        ) {
          split = edge;
          return false;
        }
        if (gap < radius + margin) return true;
        if (a === parent || b === parent) return false;
        // Include corridor crossings between the endpoints.
        for (let k = 1; k < length; k++)
          if (distance(parent.x + dx * k, parent.y + dy * k, a, b) < 2 * margin)
            return true;
        return false;
      })
    )
      continue;
    const next = structuredClone(net);
    const id = next.nodes.push(room) - 1;
    if (split >= 0) {
      const [a, b] = next.links[split];
      next.links[split] = [id, a === from ? b : a];
    }
    next.links.push([from, id]);
    return { ...source, floor, network: next };
  }
}

// Resolve a pronoun only when this very request just added one visible
// room. The last point in an arbitrary saved map is not a reliable target.
export function afterBranch(
  text: string,
  before: MapRecipe | undefined,
  after: MapRecipe | undefined,
) {
  const net = after?.network;
  const room = net?.nodes.at(-1);
  if (
    !net ||
    !before?.network ||
    before.network.nodes.length + 1 !== net.nodes.length ||
    !room?.radius ||
    room.secret
  )
    return text;
  return text
    .replace(
      /^(.*?) there([.!?]*)$/i,
      (_, action, punctuation) => action + " in " + room.label + punctuation,
    )
    .replace(/\b(?:it|that room|the new room)\b/i, () => room.label);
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
  // Named room operations must resolve exactly once. Never fall through to
  // a generic edit of the last room, or to a theme change ("Ice cave").
  const rename = request.match(
    /^rename (.+?) to ([\p{L}\d][\p{L}\d '-]{0,36})$/u,
  );
  const resize = request.match(/^make (.+?) (larger|bigger|smaller)$/);
  const shift = request.match(
    /^move (.+?) (?:further )?(north|south|east|west)$/,
  );
  if (rename || (resize && !/^(?:the )?room$/.test(resize[1])) || shift) {
    if (!source.network) return;
    const net = source.network;
    const index = point(net, floor, (rename ?? resize ?? shift)![1]);
    if (index === undefined) return;
    const n = net.nodes[index];
    if (n.inlineFixture || n.feature === "Stairs") return;
    const next = structuredClone(net);
    const target = next.nodes[index];
    if (rename) {
      if (
        !n.radius ||
        point(net, floor, rename[2]) !== undefined ||
        net.nodes.some(
          (other) =>
            (other.level ?? 0) === floor &&
            canonical(other.label) === canonical(rename[2]),
        )
      )
        return;
      target.label = roomLabel(rename[2]);
    } else {
      if (resize && n.radius)
        target.radius = Math.min(
          22,
          Math.max(4, n.radius * (resize[2] === "smaller" ? 0.65 : 1.5)),
        );
      else if (shift) {
        const d = shift[2];
        target.x += d === "east" ? 10 : d === "west" ? -10 : 0;
        target.y += d === "south" ? 10 : d === "north" ? -10 : 0;
      } else return;
      const { x, y, radius = 1 } = target;
      if (
        Math.min(x, y, 100 - x, 100 - y) < radius ||
        net.nodes.some(
          (other) =>
            other !== n &&
            (other.level ?? 0) === floor &&
            Math.hypot(x - other.x, y - other.y) < radius + (other.radius ?? 1),
        )
      )
        return;
    }
    return { ...source, floor, network: next };
  }
  // Accept both "a room called Vault east of T 2" and "a room east
  // of T 2 called Vault". Resolve the origin before creating anything.
  const sideRoom = request
    .replace(
      /^((?:add|put|place) (?:a |another |a new )?(?:secret )?)side (room|chamber)\b/,
      "$1$2",
    )
    .replace(
      /^((?:add|put|place) (?:a |another |a new )?(?:secret )?(?:room|chamber)) ((?:to the )?(?:north|south|west|east) (?:of|from) .+?) (?:called|named) (.+)$/,
      "$1 called $3 $2",
    )
    .match(
      /^(?:add|put|place) (?:a |another |a new )?(secret )?(?:room|chamber)(?: (?:called|named) ([\p{L}\d][\p{L}\d '-]{0,36}?))? (?:to the )?(north|south|west|east) (?:of|from) (.+)$/u,
    );
  if (sideRoom) return branch(source, floor, sideRoom);
  if (/^(?:add|put|place) .*(?:room|chamber) (?:named|called) /.test(request))
    return;
  const join = request.match(/^connect (.+?) (?:to|with) (.+)$/);
  const door = request.match(
    /^(?:add|put|place) (?:a |the )?(locked door|door|bridge) between (.+?) and (.+)$/,
  );
  const adjust = request.match(
    /^(lock|unlock|remove) (?:a |the )?(locked door|door|bridge)(?: between (.+?) and (.+))?$/,
  );
  const move = request.match(
    /^move (?:a |an |the )?([a-z ]+?)(?: from (.+?))? (?:to|into) (.+)$/,
  );
  const place = request.match(
    /^(add|put|place|remove) (?:a |an |the )?([a-z ]+?) (in|at|from|to) (.+)$/,
  );
  const feature = features.find((f) => f.toLowerCase() === place?.[2]);
  const moving = features.find((f) => f.toLowerCase() === move?.[1]);
  if (!join && !door && !feature && !adjust && !moving) return null;
  if (source.layout !== "Connected" || !source.network) return;
  const net = structuredClone(source.network);
  const { nodes, links } = net;
  const visible = (n: Node) => !n.secret && (n.level ?? 0) === floor;
  const neighbors = (id: number) =>
    links.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
  if (adjust) {
    const [, action, kind, from, to] = adjust;
    if (kind === "bridge" && action !== "remove") return;
    const a = from ? point(net, floor, from) : undefined;
    const b = to ? point(net, floor, to) : undefined;
    if (from && (a === undefined || b === undefined || a === b)) return;
    const found = nodes.flatMap((n, i) => {
      if (
        !visible(n) ||
        !n.feature ||
        (n.feature.toLowerCase() !== kind &&
          !(kind === "door" && n.feature === "Locked door"))
      )
        return [];
      if (
        a !== undefined &&
        b !== undefined &&
        (!n.inlineFixture ||
          !neighbors(i).includes(a) ||
          !neighbors(i).includes(b))
      )
        return [];
      return [i];
    });
    if (found.length !== 1) return;
    const id = found[0],
      n = nodes[id];
    if (action !== "remove") {
      const next = action === "lock" ? "Locked door" : "Door";
      if (n.feature === next) return;
      n.feature = next;
      if (n.inlineFixture)
        n.label = n.label.replace(/^(Locked door|Door) (?=\d+$)/, next + " ");
    } else if (n.inlineFixture) {
      // Restore just this corridor, preserving all other node indices in links.
      const adjacent = neighbors(id);
      if (
        adjacent.length !== 2 ||
        adjacent[0] === adjacent[1] ||
        !adjacent.every((i) => visible(nodes[i]))
      )
        return;
      const [u, v] = adjacent;
      if (neighbors(u).includes(v)) return;
      nodes.splice(id, 1);
      const shift = (i: number) => (i > id ? i - 1 : i);
      net.links = links
        .filter(([i, j]) => i !== id && j !== id)
        .map(([i, j]) => [shift(i), shift(j)]);
      net.links.push([shift(u), shift(v)]);
    } else n.feature = "Plain";
  } else if (move && moving) {
    if (moving === "Stairs" || moving === "Plain") return;
    const matches = nodes.flatMap((n, i) =>
      visible(n) && n.feature === moving ? [i] : [],
    );
    const from = move[2]
      ? point(net, floor, move[2])
      : matches.length === 1
        ? matches[0]
        : undefined;
    const to = point(net, floor, move[3]);
    if (
      from === undefined ||
      to === undefined ||
      from === to ||
      nodes[from].feature !== moving ||
      nodes[from].inlineFixture ||
      nodes[to].inlineFixture ||
      (nodes[to].feature ?? "Plain") !== "Plain"
    )
      return;
    nodes[from].feature = "Plain";
    nodes[to].feature = moving;
  } else if (join || door) {
    const a = point(net, floor, join?.[1] ?? door![2]);
    const b = point(net, floor, join?.[2] ?? door![3]);
    if (a === undefined || b === undefined || a === b || links.length >= 256)
      return;
    const edge = links.findIndex(
      ([i, j]) => (i === a && j === b) || (i === b && j === a),
    );
    if (nodes[a].inlineFixture || nodes[b].inlineFixture) return;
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
      if (
        edge >= 0 ||
        neighbors(a).some(
          (i) => nodes[i].inlineFixture && neighbors(i).includes(b),
        )
      )
        return;
      links.push([a, b]);
    }
  } else if (place && feature) {
    if (feature === "Stairs" || feature === "Plain") return;
    const i = point(net, floor, place[4]);
    if (i === undefined || nodes[i].inlineFixture) return;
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
