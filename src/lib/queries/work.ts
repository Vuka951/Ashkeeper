import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
const commits = new Set<() => void>();
const retries = new Map<string, () => Promise<void>>();
export async function flushWork() {
  for (const save of commits) save();
  for (const retry of [...retries.values()]) await retry();
  while (pending.size) await Promise.all([...pending.values()]);
}
const pending = new Map<string, Promise<void>>();
export async function readWork<T>(
  scope: string,
  kind: string,
): Promise<T | null> {
  await pending.get(JSON.stringify([scope, kind]));
  const data = await invoke<string | null>("workspace_record", {
    scope,
    kind,
    data: null,
  });
  return data ? JSON.parse(data) : null;
}
export function writeWork(scope: string, kind: string, value: unknown) {
  const key = JSON.stringify([scope, kind]);
  const data = JSON.stringify(value);
  const save = async () => {
    await invoke("workspace_record", { scope, kind, data });
  };
  const current = (pending.get(key) ?? Promise.resolve()).then(save, save);
  pending.set(key, current);
  retries.delete(key);
  function finish() {
    if (pending.get(key) === current) pending.delete(key);
  }
  void current.then(finish, () => {
    if (pending.get(key) === current)
      retries.set(key, () => writeWork(scope, kind, value));
    finish();
  });
  return current;
}
export function useSession<T>(
  scope: string,
  kind: string,
  enabled: boolean,
  value: T,
  apply: (d: T | null) => void,
) {
  const key = JSON.stringify([scope, kind]);
  const [ready, set] = useState(""),
    [error, fail] = useState("");
  const last = useRef("");
  const flush = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      flush.current?.();
      flush.current = null;
    },
    [key],
  );
  useEffect(() => {
    if (!enabled || ready === key) return;
    let alive = true;
    readWork<T>(scope, kind)
      .then((d) => {
        if (!alive) return;
        fail("");
        last.current = JSON.stringify(d ?? value);
        apply(d);
        set(key);
      })
      .catch((e) => {
        if (alive) fail("Could not restore " + kind + " — " + String(e));
      });
    return () => {
      alive = false;
    };
  }, [key, enabled, ready]);
  useEffect(() => {
    if (ready !== key) return;
    const data = JSON.stringify(value);
    if (data === last.current) {
      flush.current = null;
      return;
    }
    const save = () => {
      flush.current = null;
      last.current = data;
      void writeWork(scope, kind, value).then(
        () => fail(""),
        (e) => fail("Could not save " + kind + " — " + String(e)),
      );
    };
    flush.current = save;
    const commit = () => flush.current?.();
    commits.add(commit);
    // A manual flush can save before this timer, including before a restore.
    const timer = setTimeout(commit, 300);
    return () => {
      commits.delete(commit);
      clearTimeout(timer);
    };
  }, [key, ready, ...Object.values(value as object)]);
  return { ready: ready === key, error };
}
export function useRecord<T>(scope: string, kind: string, initial: T) {
  const [value, set] = useState(initial);
  const session = useSession(scope, kind, true, { value }, (d) =>
    set(d?.value ?? initial),
  );
  return { value, set, ...session };
}
