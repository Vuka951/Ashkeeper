import { invoke } from "@tauri-apps/api/core";
import { speechLines, spokenText } from "./speech";

// Wait for whitespace after punctuation so split decimals and URLs stay intact.
export function sentenceBuffer(send: (sentence: string) => void) {
  const line = speechLines();
  let pending = "";
  function emit(text: string) {
    const clean = spokenText(text);
    if (clean) send(clean);
  }
  function split(text: string) {
    let start = 0;
    for (const hit of text.matchAll(/[.!?…]+["'’”)]*(?=\s)|[。！？]/gu)) {
      const end = hit.index + hit[0].length;
      const part = text.slice(start, end);
      if (
        /\b(Mr|Ms|Dr|Mrs|Prof|St|e\.g|i\.e)\.$/i.test(part) ||
        /^\s*\d+\.$/.test(part) ||
        part.lastIndexOf("[") > part.lastIndexOf("]")
      )
        continue;
      emit(part);
      start = end;
    }
    return text.slice(start);
  }
  return (chunk: string, final = false) => {
    pending += chunk;
    if (!final && !/[\s。！？]/u.test(chunk)) return;
    const lines = pending.split(/\r?\n/);
    pending = final ? "" : lines.pop()!;
    for (const complete of lines) emit(split(line(complete)));
    // A partial fence must never change the block state.
    if (/^ {0,3}(?:`{3}|~{3})/.test(pending) || !line(pending)) return;
    pending = split(pending);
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
