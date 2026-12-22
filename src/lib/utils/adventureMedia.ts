export type LinkedMedia = {
  id: string;
  name: string;
  image?: number;
  art?: string;
  music?: number;
  ambience?: number;
  cues?: number[];
  fog?: number[];
};
export type ProjectMedia = { images: number[]; audio: number[] };
export type MediaLink = {
  entry: string;
  role: string;
  file?: string;
  omitted?: string;
};

// Project references may be stale or may have arrived in an imported world.
// Resolve numeric IDs only against the filtered Workspace library. Never
// follow arbitrary links or include the raw entry, GM notes, pins or fields.
export async function collectAdventureMedia(
  entries: LinkedMedia[],
  seen: Set<string>,
  project: ProjectMedia,
  read: {
    image: (id: number) => Promise<string>;
    audio: (id: number) => Promise<ArrayBuffer>;
    prepare: (src: string, fog: number[]) => Promise<Uint8Array>;
  },
) {
  const files: Record<string, Uint8Array> = {};
  const links: MediaLink[] = [];
  const audio = new Set(project.audio),
    images = new Set(project.images);
  let size = 0;
  function add(path: string, data: Uint8Array) {
    size += data.byteLength;
    if (size > 73_000_000)
      throw Error(
        "Session media exceeds 73 MB. Export the adventure without media.",
      );
    files[path] = data;
  }
  let index = 0;
  for (const item of entries) {
    if (!seen.has(item.id)) continue;
    const entry = item.id;
    index++;
    if (item.art || item.image != null) {
      const role = "Artwork";
      const file = "art/scene-" + index + ".png";
      let data: Uint8Array | undefined;
      try {
        const src =
          item.art ??
          (item.image != null && images.has(item.image)
            ? "data:image/png;base64," + (await read.image(item.image))
            : undefined);
        if (src && /^data:image\/(png|jpeg|webp);base64,/i.test(src)) {
          const fog = item.fog ?? [];
          if (
            !Array.isArray(fog) ||
            fog.some((n) => !Number.isInteger(n) || n < 0 || n > 99)
          )
            throw Error("Unknown visibility");
          data = await read.prepare(src, fog);
        }
      } catch {
        /* Deleted assets remain listed as unavailable. */
      }
      if (data) {
        add(file, data);
        links.push({ entry, role, file });
      } else links.push({ entry, role, omitted: "Unavailable artwork" });
    }
    const references: [string, number | undefined][] = [
      ["Music", item.music],
      ["Ambience", item.ambience],
      ...(item.cues ?? []).map((id, i): [string, number] => [
        "Cue " + (i + 1),
        id,
      ]),
    ];
    for (const [role, id] of references) {
      if (id == null) continue;
      if (!Number.isSafeInteger(id) || !audio.has(id)) {
        links.push({ entry, role, omitted: "Unavailable recording" });
        continue;
      }
      const file = "audio/track-" + id + ".wav";
      if (!files[file]) {
        const result = await read.audio(id).catch(() => undefined);
        if (
          !result ||
          result.byteLength < 44 ||
          new DataView(result).getUint32(0) !== 0x52494646
        ) {
          links.push({ entry, role, omitted: "Unavailable recording" });
          continue;
        }
        add(file, new Uint8Array(result));
      }
      links.push({ entry, role, file });
    }
  }
  return { files, links };
}

export async function playerArtwork(src: string, fog: number[]) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  const { naturalWidth: w, naturalHeight: h } = image;
  if (!w || !h || w * h > 16777216) throw Error("Invalid image dimensions.");
  canvas.width = w;
  canvas.height = h;
  const draw = canvas.getContext("2d");
  if (!draw) throw Error("Artwork unavailable.");
  draw.drawImage(image, 0, 0);
  draw.fillStyle = "#000";
  for (const n of fog) {
    const x = n % 10,
      y = Math.floor(n / 10);
    const left = Math.floor((w * x) / 10),
      top = Math.floor((h * y) / 10);
    draw.fillRect(
      left,
      top,
      Math.ceil((w * (x + 1)) / 10) - left,
      Math.ceil((h * (y + 1)) / 10) - top,
    );
  }
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("Image unavailable."))),
      "image/png",
    ),
  );
  return new Uint8Array(await png.arrayBuffer());
}
