import { expect, test } from "vitest";
import { planBatch, type BatchItem } from "../src/lib/utils/modelBatch";
const files = {
  shared: 786,
  sharedMissing: 0,
  studioRuntime: true,
  linked: ["external"],
};
const audio: BatchItem[] = (["music", "sfx"] as const).map((kind) => ({
  id: kind,
  name: kind,
  installId: kind,
  bytes: 919,
  installed: true,
}));
test("only the last Studio removal recovers shared files", () => {
  expect(planBatch(audio.slice(0, 1), audio, files, true).bytes).toBe(919);
  expect(planBatch(audio, audio, files, true).bytes).toBe(2 * 919 + 786);
  expect(planBatch([audio[1]], [audio[1]], files, true).bytes).toBe(919 + 786);
});
test("shared weights and Python download once, even with multiple runtimes", () => {
  const items: BatchItem[] = audio.map((item) => ({
    ...item,
    installed: false,
    bytes: 919 + 786,
    python: 23,
  }));
  items.push({
    id: "voice",
    name: "voice",
    installed: false,
    bytes: 350,
    python: 23,
    installId: "kokoro",
  });
  const plan = planBatch(
    items,
    items,
    { ...files, shared: 0, sharedMissing: 786, studioRuntime: false },
    false,
  );
  expect(plan.bytes).toBe(2 * 919 + 786 + 350 + 23);
  expect(plan.space).toBe(plan.bytes + 3e9);
});
test("unlinking never counts as recovered storage", () => {
  const item = {
    id: "4B",
    name: "linked",
    bytes: 500,
    removeId: "external",
    installed: true,
  };
  expect(planBatch([item], [item], files, true).bytes).toBe(0);
});
