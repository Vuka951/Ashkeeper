import { invoke } from "@tauri-apps/api/core";
import { readWork, writeWork } from "./work";
import type { Entry } from "../../components/projects/World";

export function referencedCharacter(entries: Entry[], refs: { id: string }[]) {
  const characters = entries.filter(
    (e) => e.type === "Character" && refs.some((r) => r.id === e.id),
  );
  // Mixing several portraits into one makes their identities ambiguous.
  return characters.length === 1 ? characters[0] : undefined;
}
type Portrait = { source: string; protectedArea?: string; denoise: number };
export function getPortrait(project: string, id: string) {
  return readWork<Portrait>(project, "portrait-" + id);
}
export function savePortrait(
  project: string,
  id: string,
  data: Portrait | null,
) {
  if (!project || !id) throw Error("Choose a project character first.");
  return writeWork(project, "portrait-" + id, data);
}
export function fitPortrait(
  width: number,
  height: number,
  w: number,
  h: number,
) {
  const scale = Math.min(width / w, height / h);
  const dw = w * scale,
    dh = h * scale;
  return [(width - dw) / 2, (height - dh) / 2, dw, dh] as const;
}
async function decode(source: string) {
  if (!/^data:image\/(?:png|jpeg|webp);base64,/.test(source))
    throw Error("Unsupported portrait.");
  const picture = new Image();
  picture.src = source;
  await picture.decode();
  return picture;
}
// Only called for a grounded, non-temporary generation. Resolve at runtime
// so project artwork never becomes part of the task or the saved plan.
export async function characterReference(
  project: string,
  refs: { id: string }[],
  [width, height]: [number, number],
) {
  if (!project || !refs.length) return;
  try {
    const world = await readWork<{ value: Entry[] }>(project, "world");
    const entry = referencedCharacter(world?.value ?? [], refs);
    if (!entry) return;
    const saved = await getPortrait(project, entry.id);
    const source =
      saved?.source ??
      entry.art ??
      (entry.image
        ? "data:image/png;base64," +
          (await invoke<string>("canvas_image", { id: entry.image }))
        : "");
    const picture = await decode(source);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#bbb";
    c.fillRect(0, 0, width, height);
    const frame = fitPortrait(
      width,
      height,
      picture.naturalWidth,
      picture.naturalHeight,
    );
    c.drawImage(picture, ...frame);
    const reference = canvas.toDataURL().split(",")[1];
    let mask: string | undefined;
    if (saved?.protectedArea) {
      c.fillStyle = "white";
      c.fillRect(0, 0, width, height);
      c.drawImage(await decode(saved.protectedArea), ...frame);
      mask = canvas.toDataURL().split(",")[1];
    }
    const denoise =
      saved && [0.3, 0.48, 0.75].includes(saved.denoise) ? saved.denoise : 0.48;
    return { reference, mask, denoise };
  } catch {
    // Removed or unreadable artwork still has the text appearance as fallback.
    return undefined;
  }
}
