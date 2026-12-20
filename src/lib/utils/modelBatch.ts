import type { Step } from "./setup";

export type BatchItem = {
  id: string;
  name: string;
  bytes: number;
  installed: boolean;
  blocked?: string;
  installId?: Step["id"];
  removeId?: string;
  disk?: number;
  model?: string;
  python?: number;
};
type Storage = {
  shared: number;
  sharedMissing: number;
  studioRuntime: boolean;
  linked: string[];
};
const studio = (item: BatchItem) =>
  item.installId === "music" || item.installId === "sfx";

export function planBatch(
  selected: BatchItem[],
  all: BatchItem[],
  files: Storage,
  remove: boolean,
) {
  const audio = selected.filter(studio);
  if (remove) {
    const last =
      audio.length > 0 &&
      !all.some(
        (item) =>
          studio(item) &&
          (item.disk || item.installed) &&
          !selected.some((s) => s.id === item.id),
      );
    const shared = last ? files.shared : 0;
    const bytes = selected.reduce(
      (sum, item) =>
        sum +
        (files.linked.includes(item.removeId ?? "")
          ? 0
          : (item.disk ?? item.bytes)),
      shared,
    );
    return { bytes, space: 0, python: 0, shared, allowance: 0 };
  }
  const python = Math.max(0, ...selected.map((item) => item.python ?? 0));
  // The Studio installer reports the same missing decoder and encoder for both models.
  const shared = audio.length ? files.sharedMissing : 0;
  const bytes =
    selected.reduce((sum, item) => sum + item.bytes, python) -
    (audio.length > 1 ? shared : 0);
  const runtimes =
    Number(audio.length > 0 && !files.studioRuntime) +
    Number(selected.some((m) => m.installId === "kokoro"));
  // Allow for extracted voice files, runtime packages and installer scratch space.
  const allowance = runtimes
    ? 1_500_000_000 * runtimes
    : selected.length
      ? 150_000_000
      : 0;
  return { bytes, space: bytes + allowance, python, shared, allowance };
}
