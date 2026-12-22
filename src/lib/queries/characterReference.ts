import { invoke } from "@tauri-apps/api/core";
import { readWork } from "./work";
import type { Entry } from "../../components/projects/World";

export function referencedCharacter(entries: Entry[], refs: { id: string }[]) {
  const characters = entries.filter(
    (e) => e.type === "Character" && refs.some((r) => r.id === e.id),
  );
  // Mixing several portraits into one makes their identities ambiguous.
  return characters.length === 1 ? characters[0] : undefined;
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
    const source =
      entry.art ??
      (entry.image
        ? "data:image/png;base64," +
          (await invoke<string>("canvas_image", { id: entry.image }))
        : "");
    if (!/^data:image\/(?:png|jpeg|webp);base64,/.test(source)) return;
    const picture = new Image();
    picture.src = source;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#bbb";
    c.fillRect(0, 0, width, height);
    const scale = Math.min(
      width / picture.naturalWidth,
      height / picture.naturalHeight,
    );
    const w = picture.naturalWidth * scale,
      h = picture.naturalHeight * scale;
    c.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h);
    return canvas.toDataURL().split(",")[1];
  } catch {
    // Removed or unreadable artwork still has the text appearance as fallback.
    return undefined;
  }
}
