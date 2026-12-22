export type EditHistory<T> = {
  past: T[];
  present: T;
  future: T[];
  coalesce?: string;
  at?: number;
};
export function start<T>(present: T): EditHistory<T> {
  return { past: [], present, future: [] };
}
// Keep nearby keystrokes in one field together. Discrete edits (adding a
// room, changing the date, deleting an entry) always start their own step.
export function record<T>(
  state: EditHistory<T>,
  present: T,
  coalesce?: string,
  at = Date.now(),
  limit = 12,
): EditHistory<T> {
  const merge =
    coalesce && coalesce === state.coalesce && at - (state.at ?? 0) < 800;
  const past = merge ? state.past : [...state.past, state.present];
  return { past: past.slice(-limit), present, future: [], coalesce, at };
}
export function step<T>(state: EditHistory<T>, redo: boolean): EditHistory<T> {
  const { past, present, future } = state;
  if (redo)
    return future.length
      ? {
          past: [...past, present],
          present: future[0],
          future: future.slice(1),
        }
      : state;
  return past.length
    ? {
        past: past.slice(0, -1),
        present: past[past.length - 1],
        future: [present, ...future],
      }
    : state;
}
