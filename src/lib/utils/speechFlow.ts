import { invoke } from "@tauri-apps/api/core";
import { spokenText } from "./speech";

// Wait for whitespace after punctuation so split decimals and URLs stay intact.
export function sentenceBuffer(send: (sentence: string) => void) {
  let pending = "";
  return (chunk: string, final = false) => {
    pending += chunk;
    const fence = pending.lastIndexOf("\x60\x60\x60");
    const safe =
      !final && pending.split("\x60\x60\x60").length % 2 === 0
        ? fence
        : pending.length;
    let start = 0;
    for (const hit of pending
      .slice(0, safe)
      .matchAll(/[.!?。！？]+["’”)]*(?=\s)|[。！？]|\n+/gu)) {
      const end = hit.index! + hit[0].length;
      const part = pending.slice(start, end);
      if (
        part.split("\x60\x60\x60").length % 2 === 0 ||
        /\b(Mr|Ms|Dr|Mrs|Prof|St|e\.g|i\.e)\.$/i.test(part)
      )
        continue;
      const clean = spokenText(part);
      if (clean) send(clean);
      start = end;
    }
    pending = pending.slice(start);
    if (final) {
      const clean = spokenText(pending);
      if (clean) send(clean);
      pending = "";
    }
  };
}

export function speechFlow(
  play: (id: string) => Promise<void>,
  onError: (error: unknown) => void,
) {
  const id = crypto.randomUUID();
  let started = false,
    closed = false;
  let queue = Promise.resolve(),
    playback = Promise.resolve();
  const push = sentenceBuffer((text) => {
    if (closed) return;
    queue = queue
      .then(async () => {
        if (!started) {
          await invoke("speech_begin", { id });
          started = true;
          if (!closed) playback = play(id).catch(onError);
        }
        if (!closed) await invoke("speech_append", { id, text });
      })
      .catch(onError);
  });
  return {
    push,
    async finish(cancel = false) {
      if (cancel) closed = true;
      else push("", true);
      await queue;
      closed = true;
      if (started) await invoke("speech_append", { id, text: null });
      await playback;
    },
  };
}
