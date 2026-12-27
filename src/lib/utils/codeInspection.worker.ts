import { inspectSource, type InspectionRequest } from "./codeInspection";

self.onmessage = async (event: MessageEvent<InspectionRequest>) => {
  try {
    self.postMessage(await inspectSource(event.data));
  } catch {
    self.postMessage(null);
  }
};
