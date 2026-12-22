import { enqueue } from "../../lib/queries/downloads";
import Reader from "./Reader";
import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Channel, invoke } from "@tauri-apps/api/core";
import {
  BookOpen,
  Plus,
  Search,
  Trash2,
  Download,
  RefreshCw,
} from "lucide-react";
import Guide from "./Guide";
import Sheet from "../shared/Sheet";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  FIELD,
  ICON,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import { readAttachment } from "../../lib/utils/files";
import {
  searchLibrary,
  type Passage,
  location,
} from "../../lib/queries/library";
import { stop } from "../../lib/queries/desktop";
import { bookOptions } from "../../lib/queries/projects";
export default function Library({
  initial,
  apply,
  close,
  removed,
}: {
  initial: number[];
  apply: (ids: number[], query: string) => void;
  close: () => void;
  removed: (id: number) => void;
}) {
  const [guide, readGuide] = useState(false);
  const { data, error, refetch } = useQuery({
    ...bookOptions,
    retry: false,
    staleTime: 0,
  });
  const [selection, select] = useState(initial);
  const [shelf, setShelf] = useState("");
  const [collection, setCollection] = useState("General");
  const [adding, add] = useState(false);
  const [busy, status] = useState("");
  const [failure, fail] = useState("");
  const [query, write] = useState("");
  const [hits, show] = useState<Passage[]>();
  const [confirm, ask] = useState<number>();
  const files = useRef<HTMLInputElement>(null);
  const books = data?.books ?? [];
  const groups = [...new Set(books.map((b) => b.shelf))];
  const visible = books.filter((b) => !shelf || shelf === b.shelf);
  const ids = books.filter((b) => selection.includes(b.id)).map((b) => b.id);
  const scope = ids.length ? ids : visible.map((b) => b.id);
  async function run(label: string, action: () => Promise<void>) {
    fail("");
    status(label);
    show(undefined);
    try {
      await action();
    } catch (e) {
      fail(String(e));
    } finally {
      await refetch();
      status("");
    }
  }
  function install() {
    return enqueue(
      "install_encoder",
      {},
      "Qwen3 Embedding 0.6B",
      639150592,
      (n) => status("Downloading " + Math.round(n / 1e6) + " of 639 MB"),
    );
  }
  type Item = { name: string; digest: string };
  const [folder, link] = useState<{
    shelf: string;
    items: Item[];
    watch: boolean;
    missing?: string[];
  }>();
  const [automatic, automate] = useState(false);
  const lastSync = useRef("");
  const [watch, watchId] = useState<number>();
  const watches = useQuery({
    queryKey: ["watches"],
    queryFn: () =>
      invoke<{ id: number; shelf: string; root: string }[]>("watches"),
    staleTime: 0,
  });
  const [pinned, pin] = useState(
    localStorage.getItem("linked-folder") === "yes",
  );
  useEffect(() => {
    if (!pinned) return;
    let current = true;
    invoke<{ shelf: string; items: Item[]; missing: string[] } | null>(
      "linked_folder",
      { activate: true, watch },
    )
      .then((f) => {
        if (f && current) {
          hasFolder.current = true;
          link({ ...f, watch: true });
        }
      })
      .catch((e) => {
        if (current) fail(String(e));
      });
    return () => {
      current = false;
    };
  }, [pinned, watch]);
  useEffect(() => {
    automate(false);
    lastSync.current = "";
  }, [watch, pinned]);
  async function rememberFolder(on: boolean) {
    await invoke("pin_folder", {
      watch,
      shelf: on ? folder?.shelf : null,
      names: on ? folder?.items.map((i) => i.name) : [],
    });
    const list = (await watches.refetch()).data ?? [];
    if (on || list.length) localStorage.setItem("linked-folder", "yes");
    else localStorage.removeItem("linked-folder");
    if (!on) watchId(undefined);
    pin(on || list.length > 0);
    if (!on) {
      link(undefined);
      if (list.length) watchId(list[0].id);
    }
  }
  const [reader, read] = useState<number>();
  const [notice, report] = useState("");
  const cancelled = useRef(false);
  const oldBook = (item: Item) =>
    books.find((b) => b.shelf === folder?.shelf && b.name === item.name);
  const changed =
    folder?.items.filter((f) => oldBook(f)?.digest !== f.digest) ?? [];
  async function scan(choose: boolean) {
    if (!choose && pinned) {
      const f = await invoke<{
        shelf: string;
        items: Item[];
        missing: string[];
      } | null>("linked_folder", { activate: true, watch });
      if (f) link({ ...f, watch: true });
      return;
    }
    const items = await invoke<Item[] | null>("scan_folder", { choose });
    if (!items) return;
    if (choose) {
      watchId(undefined);
      pin(false);
    }
    hasFolder.current = true;
    link({
      shelf: choose ? collection.trim() : folder!.shelf,
      items,
      watch: choose ? true : folder!.watch,
    });
  }
  useEffect(() => {
    if (!folder?.watch || busy) return;
    const timer = setTimeout(() => {
      void scan(false).catch((e) => {
        fail(String(e));
        link({ ...folder, watch: false });
      });
    }, 60000);
    return () => clearTimeout(timer);
  }, [folder, busy]);
  useEffect(
    () => () => {
      if (hasFolder.current) void invoke("forget_folder").catch(() => {});
    },
    [],
  );
  const hasFolder = useRef(false);
  useEffect(() => {
    if (
      !automatic ||
      !pinned ||
      !folder?.watch ||
      busy ||
      !data?.installed ||
      !changed.length
    )
      return;
    const signature = JSON.stringify(changed);
    if (signature === lastSync.current) return;
    const timer = setTimeout(() => {
      lastSync.current = signature;
      void run("Indexing changes…", sync);
    }, 1200);
    return () => clearTimeout(timer);
  }, [folder, automatic, pinned, busy, data, changed.length]);
  async function sync() {
    if (!folder) return;
    cancelled.current = false;
    const selected: number[] = [];
    const skipped: string[] = [];
    const hashes = new Set(
      books
        .filter((b) => b.shelf === folder.shelf)
        .map((b) => b.digest)
        .filter(Boolean),
    );
    for (const [i, item] of changed.entries()) {
      if (cancelled.current) break;
      const prev = oldBook(item);
      if (!prev && hashes.has(item.digest)) {
        skipped.push(item.name);
        continue;
      }
      const buffer = await invoke<ArrayBuffer>("folder_file", item);
      const file = new File([buffer], item.name);
      const id = await indexFile(
        file,
        folder.shelf,
        prev?.id,
        item.digest,
        i + 1 + " / " + changed.length + " · ",
      );
      hashes.add(item.digest);
      selected.push(id);
    }
    if (pinned && !cancelled.current) await rememberFolder(true);
    if (selected.length) {
      setShelf(folder.shelf);
      select(selected);
      add(false);
    }
    report(
      selected.length +
        " indexed. " +
        (skipped.length
          ? "Duplicate content skipped: " + skipped.join(", ")
          : ""),
    );
  }
  async function indexFile(
    file: File,
    group: string,
    replace?: number,
    digest?: string,
    prefix = "",
  ) {
    status(prefix + "Reading " + file.name);
    const pages: { page: number; text: string }[] = [];
    const a = await readAttachment(file, pages);
    if (!a.text) throw Error("Choose a supported document.");
    const progress = new Channel<[number, number]>();
    progress.onmessage = ([n, total]) =>
      status(prefix + file.name + " · " + n + " of " + total + " passages");
    return invoke<number>("import_document", {
      name: file.name,
      replace,
      digest,
      shelf: group,
      pages: pages.length ? pages : [{ text: a.text }],
      progress,
    });
  }
  async function ingest(
    list: File[],
    replace?: { name: string; shelf: string; id: number },
  ) {
    const group = replace?.shelf ?? collection.trim();
    if (!replace) {
      setShelf("");
      select([]);
    } else if (list[0]?.name !== replace.name)
      throw Error(
        "Choose a newer copy of " + replace.name + " with the same filename.",
      );
    cancelled.current = false;
    const hashes = new Set(
      books
        .filter((b) => b.shelf === group)
        .map((b) => b.digest)
        .filter(Boolean),
    );
    const duplicates = [];
    for (const file of list) {
      if (cancelled.current) break;
      if (file.size > 20_000_000)
        throw Error("Choose a file smaller than 20 MB.");
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
        ),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      if (!replace && hashes.has(digest)) {
        duplicates.push(file.name);
        continue;
      }
      const id = await indexFile(file, group, replace?.id, digest);
      hashes.add(digest);
      if (!replace) select((old) => [...old, id]);
    }
    report(
      duplicates.length
        ? "Duplicate content skipped: " + duplicates.join(", ")
        : "",
    );
    add(false);
  }
  return (
    <Sheet
      title="Library"
      wide
      close={() => {
        if (!busy) close();
      }}
      description="Search your documents offline. Choose which ones Ashkeeper can use in this chat."
    >
      <button
        className={BUTTON + " text-ember min-h-control mb-2"}
        onClick={() => readGuide(true)}
      >
        <BookOpen size={16} />
        Read Ashkeeper guide
      </button>
      {reader != null && <Reader book={reader} close={() => read(undefined)} />}
      {notice && (
        <p role="status" className="mb-2 text-sm text-muted">
          {notice}
        </p>
      )}
      {!!watches.data?.length && (
        <div className="mb-3 text-sm">
          Watched folders
          {watches.data.map((w) => (
            <button
              disabled={!!busy}
              key={w.id}
              className={BUTTON + " block wrap-anywhere"}
              onClick={() => {
                if (pinned && watch === w.id) return;
                link(undefined);
                watchId(w.id);
                pin(true);
                fail("");
              }}
            >
              {w.shelf} · {w.root}
            </button>
          ))}
        </div>
      )}
      {books
        .filter(
          (b, i) =>
            b.digest && books.slice(0, i).some((n) => n.digest === b.digest),
        )
        .map((b) => (
          <p key={b.id} className="text-sm text-ember">
            Identical content · {b.name} and{" "}
            {books.find((n) => n.digest === b.digest)?.name}
          </p>
        ))}
      {pinned && !folder && (
        <button
          className={BUTTON}
          onClick={() => run("Disconnecting…", () => rememberFolder(false))}
        >
          Disconnect unavailable folder
        </button>
      )}
      {folder && (
        <div className="mb-3 rounded-lg bg-sidebar p-3 text-sm">
          <p>
            {folder.shelf} · {folder.items.length} files · {changed.length} new
            or changed
          </p>
          <label className="my-2 flex items-center gap-2">
            <input
              className={CHECKBOX}
              type="checkbox"
              checked={pinned}
              disabled={!!busy}
              onChange={(e) => {
                const on = e.target.checked;
                void run("Updating…", () => rememberFolder(on));
              }}
            />
            Remember this folder and check while Ashkeeper is open
          </label>
          {pinned && folder.watch && (
            <label className="flex items-center gap-2">
              <input
                className={CHECKBOX}
                type="checkbox"
                checked={automatic}
                disabled={!data?.installed || !!busy}
                onChange={(e) => {
                  lastSync.current = "";
                  automate(e.target.checked);
                }}
              />
              Automatically index new and changed files in this folder while
              Library stays open. Matching indexed copies will be replaced.
            </label>
          )}
          {folder.missing?.map((name) => (
            <p key={name}>
              Missing · {name}
              {changed.some(
                (f) =>
                  f.digest ===
                  books.find((b) => b.shelf === folder.shelf && b.name === name)
                    ?.digest,
              )
                ? " · Possible move or rename"
                : ""}
            </p>
          ))}
          <details>
            <summary className="cursor-pointer text-muted">
              Review changes
            </summary>
            <ul className="max-h-28 overflow-auto">
              {changed.map((f) => (
                <li key={f.name} className="wrap-anywhere">
                  {oldBook(f) ? "Replace" : "Add"} · {f.name}
                </li>
              ))}
            </ul>
          </details>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button
              className={ACTION}
              disabled={!!busy || !changed.length}
              onClick={() => run("Indexing…", sync)}
            >
              Index changes
            </button>
            <button
              className={BUTTON}
              disabled={!!busy}
              onClick={() => run("Checking…", () => scan(false))}
            >
              Refresh folder
            </button>
            <button
              className={BUTTON}
              disabled={!!busy}
              onClick={() => {
                if (pinned)
                  void run("Disconnecting…", () => rememberFolder(false));
                link(undefined);
                void invoke("forget_folder");
              }}
            >
              Disconnect
            </button>
          </div>
          <p className="mt-2 text-caption text-muted">
            Checks once a minute while connected. Removed files keep their
            indexed copy.
          </p>
        </div>
      )}
      {guide && <Guide close={() => readGuide(false)} />}
      {(failure || error) && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {failure || String(error)}
        </p>
      )}
      {busy && (
        <div
          role="status"
          className="mb-3 flex items-center justify-between gap-3 text-sm text-ember"
        >
          <span className="wrap-anywhere">{busy}</span>
          {(busy.includes("passages") || busy === "Searching…") && (
            <button
              className={BUTTON}
              onClick={() => {
                cancelled.current = true;
                void stop();
              }}
            >
              Stop
            </button>
          )}
        </div>
      )}
      {!data && !error && <p>Loading documents…</p>}
      {data && !data.installed && (
        <div className="border-t border-line pt-4">
          <h3 className="font-medium">Qwen3 Embedding · 0.6B</h3>
          <p className="my-3 text-sm text-muted">
            Find passages by meaning, even across languages. Download the search
            model once from Hugging Face. Your files stay on this computer.
          </p>
          <button
            disabled={!!busy}
            className={ACTION}
            onClick={() => run("Downloading…", install)}
          >
            <Download size={16} />
            Download · 639 MB
          </button>
        </div>
      )}
      {data?.installed && (
        <fieldset className="min-w-0 space-y-4" disabled={!!busy}>
          {adding || !books.length ? (
            <div>
              <label className="block text-sm">
                Collection
                <input
                  list="collections"
                  className={LABELED_FIELD}
                  value={collection}
                  maxLength={70}
                  onChange={(e) => setCollection(e.target.value)}
                />
              </label>
              <datalist id="collections">
                {groups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
              <p className="my-3 text-sm text-muted">
                Choose PDFs, DOCX, EPUB, XLSX, PPTX, ODT, HTML, CSV, Markdown,
                code or plain text. Up to 20 MB per file and 100 pages per PDF,
                including 10 scanned pages. Library keeps a local copy of the
                text.
              </p>
              <input
                hidden
                ref={files}
                type="file"
                multiple
                aria-label="Import documents"
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (list.length) void run("Reading…", () => ingest(list));
                }}
              />
              <div className="flex flex-wrap gap-4">
                <button
                  className={ACTION}
                  disabled={!collection.trim()}
                  onClick={() => files.current?.click()}
                >
                  <Plus size={16} />
                  Choose files
                </button>
                <button
                  className={BUTTON + " min-h-control"}
                  disabled={!collection.trim()}
                  onClick={() => run("Checking folder…", () => scan(true))}
                >
                  Choose folder
                </button>
                {!!books.length && (
                  <button className={BUTTON} onClick={() => add(false)}>
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <select
                    aria-label="Collection"
                    value={shelf}
                    className={FIELD}
                    onChange={(e) => {
                      setShelf(e.target.value);
                      show(undefined);
                      ask(undefined);
                    }}
                  >
                    <option value="">All collections</option>
                    {groups.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <button
                  className={BUTTON + " text-ember"}
                  onClick={() => {
                    setCollection(shelf || "General");
                    add(true);
                    show(undefined);
                  }}
                >
                  <Plus size={16} />
                  Add files
                </button>
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (query.trim())
                    void run("Searching…", async () =>
                      show(await searchLibrary(scope, query)),
                    );
                }}
              >
                <input
                  type="search"
                  aria-label="Search passages"
                  placeholder="Find a passage by meaning…"
                  className={FIELD + " min-w-0"}
                  value={query}
                  onChange={(e) => {
                    write(e.target.value);
                    show(undefined);
                  }}
                />
                <button className={ACTION} disabled={!query.trim()}>
                  <Search size={16} />
                  Search
                </button>
              </form>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-muted">
                  {ids.length ? "Selected" : "In view"} · {scope.length}{" "}
                  {scope.length === 1 ? "document" : "documents"}
                </span>
                <button
                  className={BUTTON + " text-ember"}
                  onClick={() => apply(scope, query.trim())}
                >
                  <BookOpen size={16} />
                  {ids.length
                    ? "Use in chat"
                    : "Use all " + scope.length + " in chat"}
                </button>
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer text-muted">
                  Study selected sources
                </summary>
                <div className="mt-2 flex flex-wrap gap-3">
                  {[
                    "Summarise the main points",
                    "Compare the selected documents side by side",
                    "Suggest categories and tags",
                    "Create five question and answer flashcards",
                    "Write a short quiz with an answer key",
                  ].map((task) => (
                    <button
                      key={task}
                      className={BUTTON + " min-h-control text-ember"}
                      onClick={() =>
                        apply(
                          scope,
                          task +
                            " using the retrieved passages. Cite each source.",
                        )
                      }
                    >
                      {task}
                    </button>
                  ))}
                </div>
              </details>
              {hits ? (
                <>
                  <button
                    className={BUTTON + " text-muted"}
                    onClick={() => show(undefined)}
                  >
                    Back to documents
                  </button>
                  <div className="max-h-[42dvh] divide-y divide-line overflow-auto">
                    {hits.map((h, i) => (
                      <div key={i} className="py-3 text-sm wrap-anywhere">
                        <p className="mb-1 text-lilac">{location(h)}</p>
                        {h.text}
                        {h.book && (
                          <button
                            className={BUTTON + " ml-2 text-ember"}
                            onClick={() => read(h.book)}
                          >
                            Read source
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="max-h-[42dvh] divide-y divide-line overflow-auto">
                  {visible.map((b) => (
                    <div key={b.id} className="py-1">
                      <div className="flex items-center gap-2">
                        <label className="flex min-h-control min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            className={CHECKBOX}
                            checked={ids.includes(b.id)}
                            onChange={(e) =>
                              select(
                                e.target.checked
                                  ? [...selection, b.id]
                                  : selection.filter((i) => i !== b.id),
                              )
                            }
                          />
                          <span className="min-w-0 wrap-anywhere text-sm">
                            {b.name}
                            <span className="block text-caption text-muted">
                              {b.shelf} · {b.parts}{" "}
                              {b.parts === 1 ? "passage" : "passages"}
                            </span>
                          </span>
                        </label>
                        <button
                          className={ICON}
                          aria-label={"Read " + b.name}
                          onClick={() => read(b.id)}
                        >
                          <BookOpen size={16} />
                        </button>
                        <label
                          className={ICON}
                          title={"Replace " + b.name + " with an updated copy"}
                        >
                          <input
                            type="file"
                            className="sr-only peer"
                            aria-label={"Replace " + b.name}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file)
                                void run("Reading…", () => ingest([file], b));
                            }}
                          />
                          <RefreshCw
                            size={16}
                            className="peer-focus-visible:outline-2 peer-focus-visible:outline-ember"
                          />
                        </label>
                        <button
                          className={ICON}
                          aria-label={"Remove " + b.name}
                          onClick={() => ask(b.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      {confirm === b.id && (
                        <div className="flex flex-wrap gap-3 py-2 text-sm">
                          <p>
                            Remove from Library? Original files and excerpts in
                            chats stay.
                          </p>
                          <button
                            className={BUTTON + " text-danger"}
                            onClick={() =>
                              run("Removing…", async () => {
                                await invoke("remove_document", { id: b.id });
                                removed(b.id);
                                ask(undefined);
                                setShelf("");
                                select([]);
                              })
                            }
                          >
                            Remove document
                          </button>
                          <button
                            className={BUTTON}
                            onClick={() => ask(undefined)}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </fieldset>
      )}
    </Sheet>
  );
}
