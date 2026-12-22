import type { Attachment } from "../../lib/types/chat";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";

// A drag carries an opaque handle. Only a source in this window can supply media.
export const shelfType = "application/x-ashkeeper-shelf";
type Asset = Artwork | RecordTake;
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
