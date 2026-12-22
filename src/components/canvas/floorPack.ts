import { exportFile } from "../../lib/utils/export";
import { battlemap, validateTabletop } from "../../lib/utils/mapPack";
import { validMarks } from "../../lib/utils/mapMarks";
import { validNetwork, type MapRecipe } from "../../lib/utils/maps";
import { renderMap } from "./mapRender";

export function playerTabletop(recipe: MapRecipe, side: number) {
  const floor = recipe.floor ?? 0;
  if (
    !Number.isInteger(side) ||
    side < 1 ||
    side > 2048 ||
    !Number.isInteger(recipe.columns ?? 0) ||
    (recipe.columns ?? 0) < 0 ||
    (recipe.columns ?? 0) > 64 ||
    !Number.isFinite(recipe.width) ||
    recipe.width <= 0 ||
    recipe.width > 100
  )
    throw Error("Choose a valid grid and map size before exporting.");
  if (
    !Number.isInteger(floor) ||
    floor < 0 ||
    floor >= 12 ||
    (recipe.marks !== undefined && !validMarks(recipe.marks)) ||
    (recipe.network !== undefined && !validNetwork(recipe.network))
  )
    throw Error(
      "Check this floor’s connections and drawings before exporting.",
    );
  if (
    recipe.layout === "Connected" &&
    !recipe.network?.nodes.some((n) => !n.secret && (n.level ?? 0) === floor)
  )
    throw Error("Choose a floor with public rooms or passages.");
  const size = 160,
    columns = recipe.columns || 16,
    res = Math.ceil(side / columns) * columns;
  // Leave indices and node counts intact for matching corridor widths. Do
  // not trace hidden rooms or links into the public line-of-sight data.
  const network = recipe.network;
  const plain: MapRecipe = {
    ...recipe,
    grid: false,
    lock: true,
    network: network && {
      nodes: network.nodes.map((n) =>
        n.secret ? { ...n, radius: undefined } : n,
      ),
      links: network.links.filter(
        ([a, b]) => !network.nodes[a].secret && !network.nodes[b].secret,
      ),
    },
  };
  const mask = renderMap(plain, "mask", size)
    .getContext("2d")!
    .getImageData(0, 0, size, size);
  const image = renderMap(plain, "player", res).toDataURL().split(",")[1];
  const page = battlemap(plain, image, res, mask.data, size);
  validateTabletop(page);
  return page;
}

export async function exportFloors(recipe: MapRecipe) {
  const { zipSync, strToU8 } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  let bytes = 0;
  const floors = [
    ...new Set(
      recipe.network?.nodes.filter((n) => !n.secret).map((n) => n.level ?? 0) ??
        [],
    ),
  ].sort((a, b) => a - b);
  if (!floors.length) throw Error("No public floors to export.");
  for (const floor of floors) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const page = playerTabletop(
      { ...recipe, floor },
      Math.min(768, recipe.side ?? 768),
    );
    const name = "floor-" + String(floor + 1).padStart(2, "0");
    const png = Uint8Array.from(atob(page.image), (c) => c.charCodeAt(0)),
      data = strToU8(JSON.stringify(page));
    bytes += png.length + data.length;
    if (bytes > 73000000)
      throw Error("Choose a smaller resolution for this export.");
    files[name + ".png"] = png;
    files[name + ".dd2vtt"] = data;
  }
  return exportFile(
    "zip",
    new Blob([zipSync(files, { level: 0 }).buffer as ArrayBuffer]),
  );
}
