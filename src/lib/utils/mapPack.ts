import { doorAngle, corridorSpan } from "./mapFixtures";
import { marksFor } from "./mapMarks";
import { floorNetwork, type MapRecipe } from "./maps";

// Trace the player mask in grid units. Merge collinear runs to keep wall counts down.
export function battlemap(
  m: MapRecipe,
  image: string,
  side: number,
  mask: Uint8ClampedArray,
  size: number,
) {
  const columns = m.columns || 16;
  const walls = [];
  for (const vertical of [false, true]) {
    const floor = (x: number, y: number) =>
      mask[4 * (vertical ? x * size + y : y * size + x)] > 127;
    const point = (x: number, y: number) => ({
      x: ((vertical ? y : x) * columns) / size,
      y: ((vertical ? x : y) * columns) / size,
    });
    for (let y = 1; y < size; y++) {
      let start = -1;
      for (let x = 0; x <= size; x++) {
        const wall = x < size && floor(x, y - 1) !== floor(x, y);
        if (wall && start < 0) start = x;
        if (!wall && start >= 0) {
          walls.push([point(start, y), point(x, y)]);
          start = -1;
        }
      }
    }
  }
  const network =
    m.network && m.layout === "Connected"
      ? floorNetwork(m.network, m.floor ?? 0)
      : undefined;
  const nodes = network?.nodes.filter((n) => !n.secret) ?? [];
  const pos = (n: { x: number; y: number }) => ({
    x: (n.x * columns) / 100,
    y: (n.y * columns) / 100,
  });
  const marks = marksFor(m);
  if (!m.hideWalls)
    for (const item of marks)
      if (item.kind === "Wall")
        walls.push(item.points.map(([x, y]) => pos({ x, y })));
  const fixtures = [
    ...nodes,
    ...marks
      .filter((p) => p.kind === "Door" || p.kind === "Torch")
      .map(({ kind, points: [[x, y]] }) => ({ x, y, feature: kind })),
  ];
  const clip = (value: number) => Math.min(columns, Math.max(0, value));
  const portals = fixtures
    .filter(
      (n) =>
        (!m.hideObjects && n.feature?.endsWith("Door")) ||
        (!m.hideObjects && n.feature === "Locked door"),
    )
    .map((n) => {
      const position = pos(n),
        h =
          (columns *
            (network && "label" in n ? corridorSpan(m.width, network) : 6)) /
          200,
        angle = network && "label" in n ? doorAngle(network, n) : 0,
        x = Math.sin(angle) * h,
        y = Math.cos(angle) * h;
      return {
        position,
        bounds: [
          { x: clip(position.x + x), y: clip(position.y - y) },
          { x: clip(position.x - x), y: clip(position.y + y) },
        ],
        rotation: angle,
        closed: true,
        freestanding: true,
      };
    });
  const lights = fixtures
    .filter((n) => !m.hideLighting && n.feature === "Torch")
    .map((n) => ({
      position: pos(n),
      range: columns / 10,
      intensity: 1,
      color: "ffffc078",
      shadows: true,
    }));
  return {
    format: 0.2,
    resolution: {
      map_origin: { x: 0, y: 0 },
      map_size: { x: columns, y: columns },
      pixels_per_grid: side / columns,
    },
    line_of_sight: walls,
    objects_line_of_sight: [],
    portals,
    lights,
    environment: { baked_lighting: true, ambient_light: "ffffffff" },
    image,
  };
}

// Both the single-floor file and each page of the ZIP pass this local
// preflight. Check the actual canvas PNG dimensions in its IHDR chunk.
export function validateTabletop(page: ReturnType<typeof battlemap>) {
  const { map_size, pixels_per_grid } = page.resolution;
  const side = map_size.x * pixels_per_grid;
  if (
    !Number.isInteger(map_size.x) ||
    map_size.x < 1 ||
    map_size.x !== map_size.y ||
    !Number.isInteger(pixels_per_grid) ||
    pixels_per_grid < 1
  )
    throw Error("Choose a grid that fits the exported image.");
  try {
    const bytes = Uint8Array.from(atob(page.image.slice(0, 32)), (ch) =>
      ch.charCodeAt(0),
    );
    const data = new DataView(bytes.buffer);
    if (
      page.image.length < 60 ||
      data.getUint32(0) !== 0x89504e47 ||
      data.getUint32(4) !== 0x0d0a1a0a ||
      data.getUint32(8) !== 13 ||
      data.getUint32(12) !== 0x49484452 ||
      data.getUint32(16) !== side ||
      data.getUint32(20) !== side
    )
      throw Error();
  } catch {
    throw Error(
      "The map image did not match its grid. Try a smaller export size.",
    );
  }
  type Point = { x: number; y: number };
  const inside = (p: Point) =>
    p.x >= 0 && p.x <= map_size.x && p.y >= 0 && p.y <= map_size.y;
  const path = (points: Point[]) =>
    points.length >= 2 &&
    points.every(
      (p, i) =>
        inside(p) &&
        (i === 0 || p.x !== points[i - 1].x || p.y !== points[i - 1].y),
    );
  if (!page.line_of_sight.every(path))
    throw Error("Check for walls with overlapping or off-map points.");
  if (
    !page.portals.every(
      (p) =>
        inside(p.position) && path(p.bounds) && Number.isFinite(p.rotation),
    )
  )
    throw Error("Move doors inside the map before exporting.");
  if (
    !page.lights.every(
      (l) => inside(l.position) && Number.isFinite(l.range) && l.range > 0,
    )
  )
    throw Error("Check light positions and ranges before exporting.");
}

// A single embedded JPEG shared by all tiles. PDF offsets are byte positions.
export function printMap(
  data: string,
  side: number,
  large: boolean,
  tiles: number,
) {
  const jpeg = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const width = large ? 842 : 595,
    height = large ? 1191 : 842,
    edge = width - 48;
  const parts: BlobPart[] = [],
    offsets = [0];
  let length = 0;
  function add(part: string | Uint8Array<ArrayBuffer>) {
    parts.push(part);
    length += part.length;
  }
  function obj(content: string) {
    offsets.push(length);
    add(offsets.length - 1 + " 0 obj\n" + content);
  }
  add("%PDF-1.4\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  const ids = Array.from({ length: tiles ** 2 }, (_, i) => 4 + 2 * i);
  obj(
    "<< /Type /Pages /Count " +
      ids.length +
      " /Kids [" +
      ids.map((i) => i + " 0 R").join(" ") +
      "] >>\nendobj\n",
  );
  obj(
    "<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width " +
      side +
      " /Height " +
      side +
      " /Filter /DCTDecode /Length " +
      jpeg.length +
      " >>\nstream\n",
  );
  add(jpeg);
  add("\nendstream\nendobj\n");
  ids.forEach((id, i) => {
    const x = 24 - edge * (i % tiles),
      y = height - 24 - edge * (tiles - Math.floor(i / tiles));
    const stream = [
      24,
      height - 24 - edge,
      edge,
      edge,
      "re W n",
      tiles * edge,
      0,
      0,
      tiles * edge,
      x,
      y,
      "cm /Map Do\n",
    ].join(" ");
    obj(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
        width +
        " " +
        height +
        "] /Resources << /XObject << /Map 3 0 R >> >> /Contents " +
        (id + 1) +
        " 0 R >>\nendobj\n",
    );
    obj(
      "<< /Length " +
        stream.length +
        " >>\nstream\n" +
        stream +
        "endstream\nendobj\n",
    );
  });
  const start = length;
  add("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  offsets
    .slice(1)
    .forEach((n) => add(String(n).padStart(10, "0") + " 00000 n \n"));
  add(
    "trailer\n<< /Size " +
      offsets.length +
      " /Root 1 0 R >>\nstartxref\n" +
      start +
      "\n%%EOF\n",
  );
  return new Blob(parts, { type: "application/pdf" });
}
