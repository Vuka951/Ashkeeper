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
