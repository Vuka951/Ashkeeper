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
    for (const hit of text.matchAll(/[.!?…]+["'’”)]*|[。！？]/gu)) {
      const end = hit.index + hit[0].length;
      // Check the next character separately to keep a long run of
      // punctuation from backtracking when no boundary follows.
      if (!/[。！？]/u.test(hit[0]) && !/\s/.test(text[end] ?? "")) continue;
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
    const boundary =
      final || /[\n。！？]|[.!?…"’'”)]\s/u.test(pending.slice(-1) + chunk);
    pending += chunk;
    if (!boundary) return;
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
  let started = false;
  let cancelled = false;
  let failed = false;
  let finishing: Promise<void> | undefined;
  let queue: Promise<void> | undefined;
  const pending: string[] = [];
  let head = 0;
  let playback = Promise.resolve();
  function fail(error: unknown) {
    if (failed || cancelled) return;
    failed = true;
    onError(error);
  }
  // Keep the first sentence responsive. When generation outruns IPC,
  // combine short subsequent sentences in bounded batches. One pump avoids
  // allocating a promise chain per sentence for long replies and replays.
  async function drain() {
    try {
      if (cancelled || failed) return;
      if (!started) {
        await invoke("speech_begin", { id });
        started = true;
        if (!cancelled) playback = play(id).catch(fail);
      }
      while (head < pending.length && !cancelled && !failed) {
        const text = pending[head];
        pending[head++] = "";
        await invoke("speech_append", { id, text });
      }
    } catch (error) {
      fail(error);
    } finally {
      pending.length = 0;
      head = 0;
      queue = undefined;
    }
  }
  const buffer = sentenceBuffer((text) => {
    if (cancelled || failed) return;
    const tail = pending.length - 1;
    if (tail - head >= 3 && pending[tail].length + 1 + text.length <= 320)
      pending[tail] += " " + text;
    else pending.push(text);
    queue ??= Promise.resolve().then(drain);
  });
  async function close() {
    await queue;
    if (started) await invoke("speech_append", { id, text: null });
    await playback;
  }
  return {
    push(chunk: string) {
      if (!cancelled && !failed && !finishing) buffer(chunk);
    },
    finish(cancel = false) {
      if (cancel) cancelled = true;
      if (!finishing) {
        if (!cancelled && !failed) buffer("", true);
        finishing = close();
      }
      return finishing;
    },
  };
}
