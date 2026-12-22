// Each turn owns its own display buffer. The authoritative text and voice
// callbacks stay in useChat and never have to wait for a browser paint.
export function replyPreview(
  read: () => string,
  firstFrame: () => void,
  cancelled: () => boolean,
) {
  let snapshot = "";
  let frame: number | undefined;
  let closed = false;
  const listeners = new Set<() => void>();
  const store = {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return {
    store,
    schedule() {
      if (frame !== undefined || closed || cancelled()) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (closed || cancelled()) return;
        const next = read();
        if (snapshot === next) return;
        const initial = !snapshot;
        snapshot = next;
        if (initial) firstFrame();
        else for (const listener of listeners) listener();
      });
    },
    close() {
      closed = true;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
    },
  };
}
export type ReplyPreview = ReturnType<typeof replyPreview>["store"];
