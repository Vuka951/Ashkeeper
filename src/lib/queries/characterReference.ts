import { invoke } from "@tauri-apps/api/core";
import { readWork, writeWork } from "./work";
import type { Entry } from "../../components/projects/World";

export function referencedCharacter(entries: Entry[], refs: { id: string }[]) {
  const characters = entries.filter(
    (e) => e.type === "Character" && refs.some((r) => r.id === e.id),
  );
  // Only use a default Scene Builder image for a single named character.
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
export function portraitSlot(
  width: number,
  height: number,
  count: number,
  index: number,
  w: number,
  h: number,
) {
  const slot = width / count;
  const [x, y, dw, dh] = fitPortrait(slot, height, w, h);
  return [slot * index + x, y, dw, dh] as const;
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
    const entries = world?.value ?? [];
    const single = referencedCharacter(entries, refs);
    const group = single
      ? [single]
      : refs.flatMap((r) =>
          entries.filter((e) => e.id === r.id && e.type === "Character"),
        );
    if (!group.length || group.length !== refs.length || group.length > 3)
      return;
    const pins: Portrait[] = [];
    for (const entry of group) {
      const pin = await getPortrait(project, entry.id);
      if (pin) pins.push(pin);
      else if (single) {
        const source =
          entry.art ||
          (entry.image
            ? "data:image/png;base64," +
              (await invoke<string>("canvas_image", { id: entry.image }))
            : "");
        if (!source) return;
        pins.push({ source, denoise: 0.48 });
      } else {
        // Never substitute one person's picture across a group. Require
        // explicit portraits for everyone or stick to text descriptions.
        return;
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#bbb";
    c.fillRect(0, 0, width, height);
    const frames = [];
    for (const [i, pin] of pins.entries()) {
      const picture = await decode(pin.source);
      const frame = portraitSlot(
        width,
        height,
        pins.length,
        i,
        picture.naturalWidth,
        picture.naturalHeight,
      );
      c.drawImage(picture, ...frame);
      frames.push(frame);
    }
    const reference = canvas.toDataURL().split(",")[1];
    let mask: string | undefined;
    if (pins.some((p) => p.protectedArea)) {
      c.fillStyle = "white";
      c.fillRect(0, 0, width, height);
      for (const [i, pin] of pins.entries()) {
        if (pin.protectedArea)
          c.drawImage(await decode(pin.protectedArea), ...frames[i]);
      }
      mask = canvas.toDataURL().split(",")[1];
    }
    // A generation has a single denoise parameter. Honour the strongest
    // requested resemblance across all subjects.
    const denoise = Math.min(
      ...pins.map((p) =>
        [0.3, 0.48, 0.75].includes(p.denoise) ? p.denoise : 0.48,
      ),
    );
    return { reference, mask, denoise };
  } catch {
    // Removed or unreadable artwork still has the text appearance as fallback.
    return undefined;
  }
}
