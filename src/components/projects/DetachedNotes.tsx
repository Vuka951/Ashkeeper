import { actions } from "../shared/HistoryActions";
import { retain, type Sessions } from "../../lib/utils/workspaceHistory";
import { record, step, start } from "../../lib/utils/editHistory";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Hearth from "../shared/Hearth";
import { BoardItems, type Card } from "./Board";
import {
  Save,
  FilePlus2,
  RefreshCcw,
  BookOpen,
  PanelsTopLeft,
  MessageSquareText,
} from "lucide-react";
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
  prompts: string;
  board: string[];
};
export function noteFor(book: Notes, id: string) {
  return id
    ? book.pages.find((p) => p.id === id)
    : { id: "", title: "Project notes", text: book.notes };
}
type Draft = { page: Page } | { prompts: string } | { board: string[] };
export function changeFor(book: Notes, draft: Draft) {
  const revision = book.revision;
  if ("board" in draft)
    return draft.board.length !== book.board.length ||
      draft.board.some((id, i) => book.board[i] !== id)
      ? { revision, board: draft.board }
      : undefined;
  if ("prompts" in draft)
    return draft.prompts !== book.prompts
      ? { revision, prompts: draft.prompts }
      : undefined;
  const { page } = draft;
  const original = noteFor(book, page.id);
  return !original ||
    original.text !== page.text ||
    original.title !== page.title
    ? { revision, page, new: !original }
    : undefined;
}
const keyOf = (d: Draft) =>
  "page" in d ? "page:" + d.page.id : "prompts" in d ? "prompts" : "board";
function reset(book: Notes, draft?: Draft): Draft {
  if (draft && "prompts" in draft) return { prompts: book.prompts };
  if (draft && "board" in draft) return { board: book.board };
  return { page: noteFor(book, draft?.page.id ?? "") ?? noteFor(book, "")! };
}

function DetachedBoard({
  book,
  board,
  busy,
  update,
}: {
  book: Notes;
  board: string[];
  busy: boolean;
  update: (ids: string[]) => void;
}) {
  const assets = useQuery({
    queryKey: ["notepad-cards"],
    refetchOnWindowFocus: true,
    queryFn: () => invoke<Card[]>("notepad_cards"),
    staleTime: 0,
    gcTime: 0,
  });
  const prompts = [
    ...new Set(book.prompts.split("\n").filter((t) => t.trim())),
  ];
  if (assets.error) return <p role="alert">{String(assets.error)}</p>;
  if (!assets.data) return <p>Loading cards…</p>;
  const cards: Card[] = [
    ...(book.notes ? [{ id: "notes", kind: "Notes", title: book.notes }] : []),
    ...prompts.map((title) => ({
      id: "prompt:" + title,
      kind: "Prompt",
      title,
    })),
    ...assets.data,
  ];
  return (
    <div className="space-y-2 text-sm">
      {!board.length && (
        <p className="text-muted">
          {cards.length
            ? "Pin a project item to start your board."
            : "Save notes or prompts to start your board."}
        </p>
      )}
      <BoardItems ids={board} cards={cards} busy={busy} update={update} />
    </div>
  );
}

export default function DetachedNotes() {
  const client = useQueryClient();
  const [copyStatus, notifyCopy] = useState("");
  const [book, setBook] = useState<Notes>();
  const [current, setDraft] = useState<Draft>();
  const page = current && "page" in current ? current.page : undefined;
  const [locked, lock] = useState(false),
    [busy, wait] = useState(false),
    [leaving, closing] = useState(false);
  const [error, warn] = useState("");
  const [refreshing, reload] = useState(false);
  const [attempt, retry] = useState(0);
  const draft = useRef<Draft | undefined>(undefined),
    saved = useRef<Notes | undefined>(undefined);
  const saving = useRef<Promise<void> | undefined>(undefined),
    exit = useRef(false);
  const edits = useRef<Sessions<Draft>>([]);
  // History is per page or view in this window. Auto-save does not erase
  // the previous step. Refresh and discard cannot keep stale revisions.
  function revise(value: Draft, field?: string) {
    const before = draft.current;
    if (!before || keyOf(before) !== keyOf(value)) return;
    const key = keyOf(before);
    const state =
      edits.current.find((item) => item.id === key)?.history ?? start(before);
    const next = record(state, value, field);
    // A newly created page cannot be restored to an untitled state after save.
    next.past = next.past.filter(
      (v) => !("page" in v) || !!v.page.title.trim(),
    );
    edits.current = retain(edits.current, key, next);
    select(value);
  }
  function select(value: Draft) {
    draft.current = value;
    setDraft(value);
    warn("");
  }
  function edit(value: Page) {
    select({ page: value });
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
      edits.current = [];
      show(latest);
      void client.invalidateQueries({ queryKey: ["notepad-cards"] });
      select(reset(latest, draft.current));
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
    if (!value || !initial) return;
    const change = changeFor(initial, value);
    if (!change) return;
    if ("page" in value && !value.page.title.trim())
      throw Error("Name your page before saving.");
    wait(true);
    warn("");
    const task = invoke<Notes>("notepad_data", {
      change,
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
  const dirty = !!book && !!current && !!changeFor(book, current);
  const needsTitle = !!page && !page.title.trim();
  useEffect(() => {
    if (!dirty || busy || locked || error || leaving || needsTitle) return;
    const timer = setTimeout(
      () => void save().catch((e) => warn(String(e))),
      900,
    );
    return () => clearTimeout(timer);
  }, [dirty, busy, locked, current, error, leaving, needsTitle]);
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
  if (!book || !current)
    return (
      <main className="p-5">
        {message || "Opening workspace…"}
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
  const history = edits.current.find(
    (item) => item.id === keyOf(current),
  )?.history;
  return (
    <main className="h-dvh overflow-auto p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Hearth
          compact
          activity={busy || (dirty && !error && !needsTitle) ? "write" : "rest"}
        />
        <h1 className="flex-1 font-display text-xl truncate" title={book.name}>
          {book.name}
        </h1>
        <button
          className={ICON}
          disabled={dirty || busy || leaving || refreshing}
          title="Reload workspace"
          aria-label="Refresh workspace"
          onClick={refresh}
        >
          <RefreshCcw size={16} />
        </button>
        {page && (
          <button
            className={BUTTON + " text-ember min-h-control shrink-0"}
            disabled={dirty || busy || leaving || refreshing}
            onClick={() =>
              edit({ id: crypto.randomUUID(), title: "", text: "" })
            }
          >
            <FilePlus2 size={16} />
            New page
          </button>
        )}
      </div>
      <nav
        aria-label="Workspace views"
        className="grid grid-cols-3 gap-1 rounded-xl bg-sidebar p-1"
      >
        {(
          [
            ["Notes", BookOpen, { page: noteFor(book, "")! }, !!page],
            [
              "Prompts",
              MessageSquareText,
              { prompts: book.prompts },
              "prompts" in current,
            ],
            ["Board", PanelsTopLeft, { board: book.board }, "board" in current],
          ] as const
        ).map(([label, Icon, next, active]) => (
          <button
            key={label}
            aria-pressed={active}
            className={
              BUTTON +
              " min-h-control aria-pressed:bg-raised aria-pressed:text-ember"
            }
            disabled={dirty || busy || leaving || refreshing}
            onClick={() => {
              if (!active) select(next);
            }}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </nav>
      <fieldset className="min-w-0 space-y-3" disabled={leaving || refreshing}>
        {page && (
          <>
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
                  onChange={(e) =>
                    revise(
                      { page: { ...page, title: e.target.value } },
                      "title",
                    )
                  }
                />
              </label>
            )}
            <label className="block">
              {page.id ? "Page text" : "Project notes"}
              <textarea
                className={LABELED_FIELD}
                maxLength={20000}
                value={page.text}
                onChange={(e) =>
                  revise({ page: { ...page, text: e.target.value } }, "text")
                }
              />
            </label>
          </>
        )}
        {"prompts" in current && (
          <>
            <label className="block">
              Saved prompts (one per line)
              <textarea
                className={LABELED_FIELD}
                maxLength={6000}
                value={current.prompts}
                onChange={(e) => revise({ prompts: e.target.value }, "prompts")}
              />
            </label>
            {current.prompts.trim() && (
              <section className="space-y-1">
                <h2 className="text-caption text-muted">
                  Drag into chat or copy
                </h2>
                <span role="status" className="text-caption text-muted">
                  {copyStatus}
                </span>
                {[
                  ...new Set(
                    current.prompts.split("\n").filter((t) => t.trim()),
                  ),
                ].map((t) => (
                  <div key={t} className="flex items-center gap-2">
                    <p
                      draggable
                      className="flex-1 min-w-0 cursor-grab rounded-lg bg-sidebar p-2 text-sm wrap-anywhere"
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", t)
                      }
                    >
                      {t}
                    </p>
                    <button
                      className={BUTTON + " text-ember min-h-control"}
                      title="Copy prompt"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(t);
                          notifyCopy("Copied");
                        } catch {
                          notifyCopy("Select the text to copy it manually.");
                        }
                      }}
                    >
                      Copy
                    </button>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
        {"board" in current && (
          <DetachedBoard
            book={book}
            board={current.board}
            busy={busy || leaving || refreshing}
            update={(board) => revise({ board })}
          />
        )}
        {message}
        <div className="flex flex-wrap gap-3 items-center">
          <button
            className={ACTION}
            disabled={!dirty || busy || needsTitle}
            onClick={() => void save().catch((e) => warn(String(e)))}
          >
            <Save size={16} />
            Save
          </button>
          {history &&
            actions(
              history,
              page
                ? "note edit"
                : "board" in current
                  ? "board edit"
                  : "prompt edit",
              (redo) => {
                const change = step(history, redo);
                edits.current = retain(edits.current, keyOf(current), change);
                select(change.present);
              },
              busy || !!error,
            )}
          {dirty && (
            <button
              className={BUTTON + " min-h-control"}
              disabled={busy}
              onClick={() => {
                edits.current = edits.current.filter(
                  (item) => item.id !== keyOf(current),
                );
                select(reset(book, current));
              }}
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
