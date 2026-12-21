import { readWork, writeWork } from "./work";
let drafts: Record<string, string> | undefined;
let saving = Promise.resolve();
let scheduled: number | undefined;
const valid = (key: string) =>
  key.startsWith("ashkeeper.draft.") || key === "ashkeeper.unsaved";
export async function protectDrafts() {
  if (drafts) return;
  const encrypted =
    (await readWork<Record<string, string>>("", "private-drafts")) ?? {};
  const names = Object.keys(localStorage).filter(valid);
  for (const name of names) encrypted[name] = localStorage.getItem(name)!;
  if (names.length) {
    await writeWork("", "private-drafts", encrypted);
    for (const name of names) localStorage.removeItem(name);
  }
  drafts = encrypted;
}
export async function releaseDrafts() {
  await flushDrafts();
  if (!drafts) return;
  for (const [name, value] of Object.entries(drafts))
    if (valid(name)) localStorage.setItem(name, value);
  await writeWork("", "private-drafts", {});
  drafts = undefined;
}
export function flushDrafts() {
  window.clearTimeout(scheduled);
  if (drafts) saving = writeWork("", "private-drafts", drafts);
  return saving;
}
function schedule() {
  window.clearTimeout(scheduled);
  scheduled = window.setTimeout(
    () =>
      void flushDrafts().catch((e) =>
        window.dispatchEvent(
          new CustomEvent("draft-error", { detail: String(e) }),
        ),
      ),
    250,
  );
}
export const draftStorage = {
  getItem: (key: string) =>
    drafts ? (drafts[key] ?? null) : localStorage.getItem(key),
  setItem: (key: string, value: string) => {
    if (!drafts) return localStorage.setItem(key, value);
    drafts[key] = value;
    schedule();
  },
  removeItem: (key: string) => {
    if (!drafts) return localStorage.removeItem(key);
    delete drafts[key];
    schedule();
  },
};
