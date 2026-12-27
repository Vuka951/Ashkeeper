import { inspectSource } from "./codeInspection";
import type { Source } from "./codeSource";

self.onmessage = async (event: MessageEvent<Source>) => {
  try {
    self.postMessage(await inspectSource(event.data));
  } catch {
    self.postMessage(null);
  }
};
