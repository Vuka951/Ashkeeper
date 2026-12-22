import { useEffect, useRef, useState } from "react";
import type { Panel } from "../../lib/types/chat";

type Context = {
  draft: number;
  project: string;
  chat?: string;
  model?: string;
};
type Pending = Context & {
  resolve: (resume: boolean) => void;
  expires: number;
};

export function followupState(
  pending: Omit<Pending, "resolve"> & { done: boolean },
  context: Context,
  panel: Panel,
  invalid: boolean,
  saving: boolean,
  now: number,
) {
  if (
    invalid ||
    pending.expires <= now ||
    pending.draft !== context.draft ||
    pending.project !== context.project ||
    pending.model !== context.model ||
    (pending.chat !== context.chat && (pending.chat || !pending.done))
  )
    return "end";
  if (!pending.done) return panel === "action" ? "wait" : "end";
  if (panel !== null || !context.chat) return "end";
  return saving ? "wait" : "resume";
}

// Only the already-running conversation can wait here. Nothing persisted
// in a project, queue or draft is allowed to start a microphone session.
export function useVoiceFollowup(
  context: Context,
  panel: Panel,
  invalid: boolean,
  saving: boolean,
  resume: () => void,
) {
  const ref = useRef<Pending | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [done, setDone] = useState(false);
  const [saved, setSaved] = useState(false);
  function settle(ok: boolean) {
    const current = ref.current;
    if (!current) return;
    ref.current = null;
    setWaiting(false);
    setSaved(false);
    setDone(false);
    current.resolve(ok);
  }
  function hold() {
    return new Promise<boolean>((resolve) => {
      ref.current = {
        ...context,
        resolve,
        expires: Date.now() + 180_000,
      };
      setWaiting(true);
    });
  }
  function complete() {
    const pending = ref.current;
    if (!pending) return;
    setDone(true);
    return () => {
      if (ref.current === pending) setSaved(true);
    };
  }
  function cancel() {
    settle(false);
  }
  useEffect(() => {
    if (!waiting) return;
    const pending = ref.current;
    if (!pending) return;
    const timer = window.setTimeout(
      () => {
        if (ref.current === pending) cancel();
      },
      Math.max(0, pending.expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [waiting]);
  useEffect(
    () => () => {
      ref.current?.resolve(false);
      ref.current = null;
    },
    [],
  );
  useEffect(() => {
    if (!waiting || !ref.current) return;
    const state = followupState(
      { ...ref.current, done },
      context,
      panel,
      invalid || document.hidden || !document.hasFocus(),
      saving || !saved,
      Date.now(),
    );
    if (state === "wait") return;
    if (state === "resume") resume();
    settle(state === "resume");
  });
  return { waiting, hold, complete, cancel };
}
