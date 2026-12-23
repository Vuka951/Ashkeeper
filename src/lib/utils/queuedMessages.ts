export type QueuedMessage = { key: string; text: string };

export const queueKey = (chat: string) => "ashkeeper.draft.queue." + chat;

// Chat ownership comes from the draft key, never from untrusted saved items.
// Restored messages always wait for an explicit resume.
export function readQueued(value: string | null): QueuedMessage[] {
  if (!value) return [];
  const data: unknown = JSON.parse(value);
  if (!Array.isArray(data)) throw Error("Invalid saved queue.");
  const seen = new Set<string>();
  return data.map((item) => {
    if (
      typeof item?.key !== "string" ||
      !item.key ||
      seen.has(item.key) ||
      typeof item.text !== "string" ||
      !item.text.trim()
    )
      throw Error("Invalid saved queue.");
    seen.add(item.key);
    return { key: item.key, text: item.text };
  });
}

export function followupKey(
  scope: string,
  chat: string | undefined,
  temporary: boolean,
) {
  if (temporary) return;
  return chat ? queueKey(chat) : "ashkeeper.draft.awaiting." + scope;
}

// Unsent follow-ups belong to the same draft as the first request. Assign
// them to the new chat only after history confirms its first successful save.
export function openQueue(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  key?: string,
) {
  let items: QueuedMessage[] = [];
  let warning = "";
  try {
    if (key) items = readQueued(storage.getItem(key));
  } catch {
    warning = "Could not read the saved queue.";
  }
  let previous = items;
  function persist(next: QueuedMessage[], target?: string) {
    if (!key || !target || (target === key && previous === next)) return;
    if (next.length) {
      // Write the destination first. A quota error must leave the unsaved
      // draft recoverable, even if the chat itself has just been saved.
      storage.setItem(target, JSON.stringify(next));
    } else if (target === key && previous.length) storage.removeItem(key);
    if (target !== key && previous.length) storage.removeItem(key);
    key = target;
    previous = next;
  }
  return { items, warning, persist };
}
