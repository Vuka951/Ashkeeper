import type { Attachment } from "../../lib/types/chat";

// A drag carries an opaque handle. Only a source in this window can supply media.
export const shelfType = "application/x-ashkeeper-shelf";
let active: { key: string; load: () => Promise<Attachment> } | undefined;
export function beginDrag(
  transfer: DataTransfer,
  load: () => Promise<Attachment>,
) {
  active = { key: crypto.randomUUID(), load };
  transfer.setData(shelfType, active.key);
}
export function clearDrag() {
  active = undefined;
}
export function takeDrag(transfer: DataTransfer) {
  if (active && transfer.getData(shelfType) === active.key) return active.load;
}
