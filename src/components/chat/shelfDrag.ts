import type { Attachment } from "../../lib/types/chat";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";

// A drag carries an opaque handle. Only a source in this window can supply media.
export const shelfType = "application/x-ashkeeper-shelf";
export type Asset = Artwork | RecordTake;
let active:
  { key: string; load: () => Promise<Attachment>; asset?: Asset } | undefined;
const listeners = new Set<() => void>();
export function observeDrag(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
export function dragAsset() {
  return active?.asset;
}
export function beginDrag(
  transfer: DataTransfer,
  load: () => Promise<Attachment>,
  asset?: Asset,
) {
  const key = crypto.randomUUID();
  transfer.setData(shelfType, key);
  active = { key, load, asset };
  // WebKit can cancel the drag if its source moves during dragstart.
  requestAnimationFrame(() => {
    if (active?.key === key) listeners.forEach((fn) => fn());
  });
}
export function clearDrag() {
  active = undefined;
  listeners.forEach((fn) => fn());
}
export function takeDrag(transfer: DataTransfer) {
  if (active && transfer.getData(shelfType) === active.key) return active.load;
}

// Validate before resolving the lazy attachment. A rejected drop should never
// run local audio analysis or replace another attachment.
export async function mergeMedia(
  file: Attachment | null,
  load: () => Promise<Attachment>,
  allowed: boolean,
  asset?: Asset,
): Promise<Attachment> {
  if (!allowed) throw Error("Disconnect Library before adding media.");
  const mismatch =
    "Finish your current attachment before adding another kind of media.";
  if (file && (file.asText || (!file.images && !file.audio)))
    throw Error(mismatch);
  if (file && asset && ("request" in asset ? !file.images : !file.audio))
    throw Error(mismatch);
  if ((file?.images?.length ?? 0) >= 4)
    throw Error("Chat holds four images. Remove one first.");
  if ((file?.audio?.length ?? 0) >= 2)
    throw Error("Chat holds two takes. Remove one first.");
  if (
    asset &&
    !("request" in asset) &&
    file?.audio?.some((t) => t.id === asset.id)
  )
    throw Error("This take is already in chat.");
  const item = await load();
  if (item.images?.length && (!file || file.images)) {
    const images = [...(file?.images ?? []), ...item.images];
    if (images.length > 4)
      throw Error("Chat holds four images. Remove one first.");
    if (new Set(images.map((im) => im.id)).size !== images.length)
      throw Error("This image is already in chat.");
    return { ...item, images };
  }
  if (item.audio?.length && (!file || file.audio)) {
    const audio = [...(file?.audio ?? []), ...item.audio];
    if (audio.length > 2)
      throw Error("Chat holds two takes. Remove one first.");
    if (new Set(audio.map((t) => t.id)).size !== audio.length)
      throw Error("This take is already in chat.");
    return { ...item, audio };
  }
  throw Error(mismatch);
}

// External files are only accepted on the composer. Validate the entire batch
// before reading any document or decoding an image.
export function checkFileDrop(
  files: File[],
  current: Attachment | null,
  allowed: boolean,
) {
  if (!allowed) throw Error("Disconnect Library before adding files.");
  if (!files.length || files.some((f) => !f.size))
    throw Error("Drop individual, non-empty files.");
  if (files.some((f) => f.size > 20_000_000))
    throw Error("Choose a file smaller than 20 MB.");
  if (
    files.some(
      (f) =>
        /^(audio|video)\//i.test(f.type) ||
        /\.(wav|mp3|mov|mp4|ogg|flac|m4a|webm)$/i.test(f.name),
    )
  )
    throw Error("For audio, drag a saved take from Studio.");
  const images = files.filter(
    (f) =>
      /^image\/(png|jpeg|webp)$/i.test(f.type) ||
      /\.(png|jpe?g|webp)$/i.test(f.name),
  );
  if (files.some((f) => /^image\//i.test(f.type) && !images.includes(f)))
    throw Error("Use PNG, JPEG or WebP images.");
  if (images.length && images.length !== files.length)
    throw Error("Drop images and documents separately.");
  if (current && (!images.length || !current.images || current.asText))
    throw Error("Remove the current attachment before dropping these files.");
  if (files.length + (current?.images?.length ?? 0) > 4)
    throw Error("Chat holds four images or four documents.");
}

// Project links only reference entries already in this project's collection.
// Canvas and Studio share numeric IDs, so include the asset kind.
export function boardLink(
  asset: Asset,
  images: Artwork[],
  audio: RecordTake[],
  board: string[],
) {
  const id = ("request" in asset ? "image:" : "audio:") + asset.id;
  if (board.includes(id)) return;
  if ("request" in asset) {
    if (
      !images.some(
        (i) => i.id === asset.id && i.request.seed === asset.request.seed,
      )
    )
      return;
  } else if (
    asset.transient ||
    !audio.some((t) => t.id === asset.id && t.seed === asset.seed)
  )
    return;
  return id;
}
