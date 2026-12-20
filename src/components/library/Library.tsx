import { enqueue } from "../../lib/queries/downloads";
import { useState, useRef } from "react";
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
  const ids = visible.filter((b) => selection.includes(b.id)).map((b) => b.id);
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
    for (const file of list) {
      status("Reading " + file.name);
      const pages: { page: number; text: string }[] = [];
      const a = await readAttachment(file, pages);
      if (!a.text) throw Error("Choose a PDF, text or code file.");
      const progress = new Channel<[number, number]>();
      progress.onmessage = ([n, total]) =>
        status(file.name + " · " + n + " of " + total + " passages");
      const id = await invoke<number>("import_document", {
        name: file.name,
        replace: replace?.id,
        shelf: group,
        pages: pages.length ? pages : [{ text: a.text }],
        progress,
      });
      if (!replace) select((old) => [...old, id]);
    }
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
            <button className={BUTTON} onClick={() => void stop()}>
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
                Choose PDFs, Markdown, code or plain text. Up to 20 MB per file
                and 100 pages per PDF, including 10 scanned pages. Library keeps
                a local copy of the text.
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
              <div className="flex gap-4">
                <button
                  className={ACTION}
                  disabled={!collection.trim()}
                  onClick={() => files.current?.click()}
                >
                  <Plus size={16} />
                  Choose files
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
                      select([]);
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
                                  ? [...ids, b.id]
                                  : ids.filter((i) => i !== b.id),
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
