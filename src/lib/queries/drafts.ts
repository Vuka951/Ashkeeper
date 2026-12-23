import { queueKey } from "../utils/queuedMessages";
import { draftStorage } from "./privateDrafts";
import { useRef, useState } from "react";
import type { Chat, Attachment, Cinder } from "../types/chat";

type Selection = {
  file: Attachment | null;
  cinder: Cinder | null;
  books: number[];
  inherit: boolean;
};
const key = (id?: string, project?: string) =>
  "ashkeeper.draft." + (id ? "chat." + id : "new." + (project ?? "general"));

/** Keep file contents in memory. Persist only the user's typed text. */
export function useDrafts() {
  const values = useRef(new Map<string, string>());
  const selections = useRef(new Map<string, Selection>());
  const temporary = useRef(false);
  const current = useRef(
    key(undefined, localStorage.getItem("project") ?? undefined),
  );
  const [text, show] = useState(
    () => draftStorage.getItem(current.current) ?? "",
  );
  const [warning, warn] = useState("");
  function write(k: string, value: string) {
    if (value) values.current.set(k, value);
    else values.current.delete(k);
    try {
      if (value) draftStorage.setItem(k, value);
      else draftStorage.removeItem(k);
    } catch {
      warn("Draft storage is full. Keep this window open or copy your draft.");
    }
  }
  const revision = useRef(0);
  function change(value: string) {
    revision.current++;
    if (!temporary.current) write(current.current, value);
    show(value);
  }
  function switchTo(
    id?: string,
    project?: string,
    selection?: Selection,
    privateMode = false,
  ) {
    if (temporary.current) selection = undefined;
    temporary.current = privateMode;
    if (selection) selections.current.set(current.current, selection);
    if (privateMode) {
      show("");
      return;
    }
    current.current = key(id, project);
    show(
      values.current.get(current.current) ??
        draftStorage.getItem(current.current) ??
        "",
    );
    const saved = selections.current.get(current.current);
    selections.current.delete(current.current);
    return saved;
  }
  function begin(id: string) {
    const from = current.current;
    const original = text;
    const start = revision.current;
    if (temporary.current) {
      show("");
      return (success: boolean) => {
        if (!success && revision.current === start) show(original);
      };
    }
    current.current = key(id);
    show("");
    return (success: boolean) => {
      const edited = start !== revision.current;
      const next = values.current.get(current.current) ?? "";
      if (success) {
        if (from !== current.current) write(from, "");
        change(edited ? next : "");
      } else {
        if (from !== current.current) write(current.current, "");
        current.current = from;
        change(edited ? next : original);
      }
    };
  }
  function forget(id: string) {
    selections.current.delete(key(id));
    write(key(id), "");
    write(queueKey(id), "");
  }
  return { text, change, switchTo, begin, forget, warning };
}
export type Recovery = {
  planScope?: string;
  planId?: string;
  source?: string;
  chat: Chat;
  uploads: { id: string; png: string }[];
};
export const recoveryKey = "ashkeeper.unsaved";
export function recover(): Recovery | undefined {
  try {
    const value = JSON.parse(draftStorage.getItem(recoveryKey) ?? "null");
    if (
      value?.chat?.id &&
      Array.isArray(value.chat.messages) &&
      Array.isArray(value.uploads)
    )
      return value;
  } catch {
    /* Leave unreadable data alone. */
  }
}
