import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Save, FilePlus2, RefreshCcw } from "lucide-react";
import {
  ACTION,
  BUTTON,
  ICON,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import type { Page } from "../../lib/queries/projects";

export type Notes = {
  name: string;
  revision: string | null;
  notes: string;
  pages: Page[];
};
export function noteFor(book: Notes, id: string) {
  return id
    ? book.pages.find((p) => p.id === id)
    : { id: "", title: "Project notes", text: book.notes };
}
export function changed(book: Notes, page: Page) {
  const original = noteFor(book, page.id);
  return (
    !original || original.text !== page.text || original.title !== page.title
  );
}

export default function DetachedNotes() {
  const [book, setBook] = useState<Notes>();
  const [page, setPage] = useState<Page>();
  const [locked, lock] = useState(false),
    [busy, wait] = useState(false),
    [leaving, closing] = useState(false);
  const [error, warn] = useState("");
  const [refreshing, reload] = useState(false);
  const [attempt, retry] = useState(0);
  const draft = useRef<Page | undefined>(undefined),
    saved = useRef<Notes | undefined>(undefined);
  const saving = useRef<Promise<void> | undefined>(undefined),
    exit = useRef(false);
  function edit(value: Page) {
    draft.current = value;
    setPage(value);
    warn("");
  }
  function show(value: Notes) {
    saved.current = value;
    setBook(value);
  }
  async function refresh() {
    if (saving.current || exit.current) return;
    reload(true);
    warn("");
    try {
      const latest = await invoke<Notes>("notepad_data", { change: null });
      show(latest);
      edit(noteFor(latest, draft.current?.id ?? "") ?? noteFor(latest, "")!);
    } catch (e) {
      warn(String(e));
    } finally {
      reload(false);
    }
  }
  async function save() {
    if (saving.current) await saving.current;
    const value = draft.current,
      initial = saved.current;
    if (!value || !initial || !changed(initial, value)) return;
    if (!value.title.trim()) throw Error("Name your page before saving.");
    wait(true);
    warn("");
    const task = invoke<Notes>("notepad_data", {
      change: {
        revision: initial.revision,
        page: value,
        new: !noteFor(initial, value.id),
      },
    }).then(show);
    saving.current = task;
    try {
      await task;
    } finally {
      saving.current = undefined;
      wait(false);
    }
  }
  async function finish(quit: boolean) {
    if (exit.current) return;
    exit.current = true;
    closing(true);
    try {
      await save();
      await invoke("finish_notepad", { quit });
    } catch (e) {
      warn(String(e));
      closing(false);
      exit.current = false;
    }
  }
  useEffect(() => {
    let live = true,
      last = 0;
    const listeners = [
      listen<boolean>("notepad-close", (e) => {
        if (live) void finish(e.payload);
      }),
      listen<boolean>("notepad-lock", (e) => {
        if (live) lock(e.payload);
      }),
    ];
    // Register the close listener before enabling edits or the close guard.
    void Promise.all(listeners)
      .then(() => {
        if (live) void refresh();
      })
      .catch((e) => {
        if (live) warn(String(e));
      });
    const activity = () => {
      if (Date.now() - last < 5000) return;
      last = Date.now();
      void invoke("notepad_activity").catch(() => lock(true));
    };
    const events = ["pointerdown", "keydown", "wheel"];
    events.forEach((name) => window.addEventListener(name, activity));
    return () => {
      live = false;
      events.forEach((name) => window.removeEventListener(name, activity));
      listeners.forEach(
        (unlisten) => void unlisten.then((fn) => fn()).catch(() => {}),
      );
    };
  }, [attempt]);
  const dirty = !!book && !!page && changed(book, page);
  useEffect(() => {
    if (!dirty || busy || locked || error || leaving || !page?.title.trim())
      return;
    const timer = setTimeout(
      () => void save().catch((e) => warn(String(e))),
      900,
    );
    return () => clearTimeout(timer);
  }, [dirty, busy, locked, page, error, leaving]);
  useEffect(() => {
    if (!dirty || leaving) return;
    const prevent = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty, leaving]);
  if (locked)
    return (
      <p role="status" className="p-5">
        Unlock Ashkeeper in the main window.
      </p>
    );
  const message = error && <p role="alert">{error}</p>;
  if (!book || !page)
    return (
      <main className="p-5">
        {message || "Opening notes…"}
        {error && (
          <button
            className={BUTTON + " min-h-control"}
            onClick={() => retry(attempt + 1)}
          >
            Retry
          </button>
        )}
      </main>
    );
  return (
    <main className="h-dvh overflow-auto p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-xl truncate" title={book.name}>
          {book.name}
        </h1>
        <button
          className={ICON}
          disabled={dirty || busy || leaving || refreshing}
          title="Reload project notes and pages"
          aria-label="Refresh notes"
          onClick={refresh}
        >
          <RefreshCcw size={16} />
        </button>
        <button
          className={BUTTON + " text-ember min-h-control shrink-0"}
          disabled={dirty || busy || leaving || refreshing}
          onClick={() => edit({ id: crypto.randomUUID(), title: "", text: "" })}
        >
          <FilePlus2 size={16} />
          New page
        </button>
      </div>
      <fieldset className="min-w-0 space-y-3" disabled={leaving || refreshing}>
        <label className="block">
          Notebook
          <select
            className={LABELED_FIELD}
            value={page.id}
            disabled={dirty || busy}
            onChange={(e) => edit(noteFor(book, e.target.value)!)}
          >
            <option value="">Project notes</option>
            {book.pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
            {!noteFor(book, page.id) && (
              <option value={page.id}>New page</option>
            )}
          </select>
        </label>
        {page.id && (
          <label className="block">
            Page title
            <input
              className={LABELED_FIELD}
              value={page.title}
              maxLength={100}
              onChange={(e) => edit({ ...page, title: e.target.value })}
            />
          </label>
        )}
        <label className="block">
          {page.id ? "Page text" : "Project notes"}
          <textarea
            className={LABELED_FIELD}
            maxLength={20000}
            value={page.text}
            onChange={(e) => edit({ ...page, text: e.target.value })}
          />
        </label>
        {message}
        <div className="flex flex-wrap gap-3 items-center">
          <button
            className={ACTION}
            disabled={!dirty || busy || !page.title.trim()}
            onClick={() => void save().catch((e) => warn(String(e)))}
          >
            <Save size={16} />
            Save
          </button>
          {dirty && (
            <button
              className={BUTTON + " min-h-control"}
              disabled={busy}
              onClick={() => edit(noteFor(book, page.id) ?? noteFor(book, "")!)}
            >
              Discard edits
            </button>
          )}
          <span className="text-sm text-muted" role="status">
            {busy ? "Saving…" : dirty ? "Unsaved" : "Saved locally"}
          </span>
        </div>
      </fieldset>
    </main>
  );
}
