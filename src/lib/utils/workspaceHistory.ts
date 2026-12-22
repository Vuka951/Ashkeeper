import { type EditHistory } from "./editHistory";

// Most recently edited first. Bound aggregate snapshots even when the editor
// alternates between large notebooks. Cache the cost once per modified stack.
export type Sessions<T> = {
  id: string;
  history: EditHistory<T>;
  size: number;
}[];
export function retain<T>(
  sessions: Sessions<T>,
  id: string,
  history: EditHistory<T>,
  budget = 1_000_000,
): Sessions<T> {
  let size = JSON.stringify(history).length;
  while (size > budget && history.past.length + history.future.length > 1) {
    history =
      history.past.length > history.future.length
        ? { ...history, past: history.past.slice(1) }
        : { ...history, future: history.future.slice(0, -1) };
    size = JSON.stringify(history).length;
  }
  const result: Sessions<T> = [];
  if (size <= budget) {
    result.push({ id, history, size });
    budget -= size;
  }
  for (const item of sessions) {
    if (item.id === id || item.size > budget) continue;
    result.push(item);
    budget -= item.size;
    if (result.length >= 8) break;
  }
  return result;
}
export function moveLink(ids: string[], from: string, to: string) {
  const source = ids.indexOf(from),
    target = ids.indexOf(to);
  if (source < 0 || target < 0 || target === source) return;
  const copy = ids.slice();
  copy.splice(target, 0, ...copy.splice(source, 1));
  return copy;
}
