import { preference } from "../shared/Appearance";
import { version } from "../../../package.json";
import { invoke } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import * as Menu from "@radix-ui/react-dropdown-menu";
import ExportChat from "./ExportChat";

import {
  memo,
  useMemo,
  useRef,
  useLayoutEffect,
  useEffect,
  useState,
  type RefObject,
} from "react";
import {
  Command,
  ChevronDown,
  ChevronUp,
  PanelsTopLeft,
  X,
  Settings,
  FolderKanban,
  BookOpen,
  Music2,
  Paintbrush,
  Search,
  SquarePen,
  PanelLeft,
  MessageSquare,
  Trash2,
  Pin,
  Ellipsis,
  Ghost,
  Archive,
} from "lucide-react";
import { ACTION, LABELED_FIELD, ICON, ROW } from "../../lib/constants/styles";
import type { ChatSummary as Chat, Panel } from "../../lib/types/chat";
export default function Sidebar({
  chats,
  projectName,
  projectId,
  organize,
  temporary,
  active,
  open,
  panel,
  select,
  collapse,
  busy,
  remove,
}: {
  chats: Chat[];
  projectName?: string;
  projectId?: string;
  temporary: () => void;
  organize: (chat: Chat) => Promise<unknown>;
  active?: string;
  open: boolean;
  panel: (p: Panel) => void;
  select: (chat?: Chat) => void;
  collapse: () => void;
  busy: boolean;
  remove: (chat: Chat) => void;
}) {
  const [check] = useState(
    () => localStorage.getItem("check-release") === "yes",
  );
  const update = useQuery({
    enabled: check,
    queryKey: ["latest-release"],
    queryFn: () =>
      invoke<{ version: string; signed: boolean }>("latest_release"),
  });
  const [exporting, exportChat] = useState<string>();
  const [limit, setLimit] = useState(40);
  const [search, setSearch] = useState("");
  const [archived, archive] = useState(false);
  const [renaming, rename] = useState<Chat>();
  const [error, fail] = useState("");
  const [query, request] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => request(search.trim()), 150);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    setSearch("");
    request("");
    archive(false);
  }, [projectId]);
  useEffect(() => {
    setLimit(40);
    rename(undefined);
    fail("");
  }, [projectId, archived, query, open]);
  const [order, reorder] = useState(() => preference("order"));
  useEffect(() => {
    const update = () => reorder(preference("order"));
    window.addEventListener("appearance", update);
    return () => window.removeEventListener("appearance", update);
  }, []);
  const hits = useQuery({
    queryKey: ["history", "search", query],
    enabled: !!query && open,
    queryFn: () => invoke<Chat[]>("history", { query }),
    gcTime: 0,
    staleTime: 0,
  });
  const pending = query !== search.trim() || (!!query && hits.isPending);
  const source = query ? hits.data : chats;
  const list = useMemo(() => {
    const rows: Chat[] = [];
    if (!pending && open && source) {
      for (const c of source) {
        if (c.project === projectId && !!c.archived === archived) rows.push(c);
        if (rows.length > limit) break;
      }
    }
    return rows;
  }, [pending, open, source, projectId, archived, limit]);
  // The parent receives every streamed token. Keep the current callbacks
  // without invalidating all the unchanged menu trees on each render.
  const actions = useRef({ change, select, remove, exportChat, rename, fail });
  useLayoutEffect(() => {
    actions.current = { change, select, remove, exportChat, rename, fail };
  });
  async function change(item: Chat) {
    fail("");
    try {
      await organize(item);
      rename(undefined);
    } catch (e) {
      fail(String(e));
    }
  }
  const [simple, simplify] = useState(
    () => localStorage.getItem("compact.navigation") !== "no",
  );
  if (!open) return null;
  return (
    <>
      <button
        aria-label="Dismiss sidebar"
        className="absolute inset-0 z-10 bg-black/50 md:hidden"
        onClick={collapse}
      />
      <aside className="app-side absolute inset-y-0 z-20 flex w-64 shrink-0 flex-col overflow-y-auto border-r border-line bg-sidebar p-3 md:static">
        <div className="mb-6 flex h-10 [@media(max-height:620px)]:mb-2 items-center gap-1">
          <button
            className={ROW + " @container flex-1 min-w-0 px-0!"}
            aria-label="Home"
            title="Home · recent projects and tools"
            disabled={busy}
            onClick={() => panel("home")}
          >
            <img
              alt=""
              className="hidden @min-[8.75rem]:block size-8 shrink-0"
              src="/keeper.png"
            />
            <span className="font-display text-lg font-semibold tracking-tight">
              Ashkeeper
            </span>
          </button>
          <button
            className={ICON}
            aria-label="Command palette"
            title={
              "Find a command · " +
              (navigator.platform.includes("Mac") ? "⌘ " : "Ctrl ") +
              preference("commands")
            }
            disabled={busy}
            onClick={() => panel("palette")}
          >
            <Command size={16} />
          </button>
          <button
            className={ICON}
            title="Hide sidebar"
            aria-label="Hide sidebar"
            onClick={collapse}
          >
            <PanelLeft size={18} />
          </button>
        </div>
        <div className="flex gap-1">
          <button
            disabled={busy}
            onClick={() => {
              archive(false);
              setSearch("");
              select();
            }}
            title="Start a new chat"
            className={ROW + " bg-ember/10"}
          >
            <SquarePen size={17} className="text-ember" />
            New chat
            <kbd className="ml-auto font-sans text-caption text-muted">
              {(navigator.platform.includes("Mac") ? "⌘ " : "Ctrl ") +
                preference("create")}
            </kbd>
          </button>
          <button
            className={ICON}
            title="Temporary chat · chat clears when you leave, generated media may stay in history"
            aria-label="Temporary chat"
            disabled={busy}
            onClick={temporary}
          >
            <Ghost size={17} />
          </button>
        </div>
        <div className="mt-1">
          {(
            [
              ["projects", FolderKanban, "Projects"],
              ["canvas", Paintbrush, "Canvas"],
              ["studio", Music2, "Studio"],
              ["library", BookOpen, "Library"],
            ] as const
          )
            .filter(([id]) => !simple || id === "library" || id === "projects")
            .sort(
              (a, b) =>
                Number(order.startsWith(b[2])) - Number(order.startsWith(a[2])),
            )
            .map(([id, Icon, label]) => (
              <button
                key={id}
                className={ROW}
                disabled={busy}
                aria-label={label}
                title={"Open " + label}
                onClick={() => panel(id)}
              >
                <Icon size={17} className="shrink-0 text-ember" />
                <span className="truncate">
                  {id === "projects"
                    ? projectName
                      ? "Projects · " + projectName
                      : label
                    : label}
                </span>
              </button>
            ))}
        </div>
        {simple && projectName && (
          <button
            disabled={busy}
            className={ROW}
            title="Open notes and assets for this project"
            onClick={() => panel("workspace")}
          >
            <PanelsTopLeft size={17} className="text-ember" />
            Workspace
          </button>
        )}
        <label className="mt-2 flex h-control items-center gap-2 rounded-lg px-3 text-muted focus-within:bg-raised focus-within:ring-1 focus-within:ring-edge">
          <Search size={17} />
          <input
            aria-label="Search chats"
            className="min-w-0 flex-1 text-sm text-ink outline-none placeholder:text-muted"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats"
          />
        </label>
        <div className="mt-2 flex items-center justify-between pl-3">
          <h2 className="text-caption font-medium text-muted">
            {archived ? "Archived chats" : search ? "Results" : "Recent chats"}
          </h2>
          <button
            disabled={busy}
            className={ICON}
            title={archived ? "Show recent chats" : "Show archived chats"}
            aria-label={archived ? "Show recent chats" : "Show archived chats"}
            aria-pressed={archived}
            onClick={() => archive(!archived)}
          >
            <Archive size={16} />
          </button>
        </div>
        {(hits.error || (error && !renaming)) && (
          <p role="alert" className="text-sm text-danger">
            {String(hits.error ?? error)}
          </p>
        )}
        <nav
          className="min-h-control flex-1 overflow-y-auto"
          onScroll={(e) => {
            const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
            if (
              limit < list.length &&
              scrollHeight - clientHeight - scrollTop < 120
            )
              setLimit(limit + 40);
          }}
        >
          {pending && (
            <p role="status" className="px-3 text-sm text-muted">
              Searching…
            </p>
          )}
          {!pending && list.length === 0 && !hits.isFetching && (
            <p className="px-3 py-1 text-sm text-muted">
              {search
                ? "No matching chats."
                : archived
                  ? "No archived chats."
                  : "Your first chat will appear here."}
            </p>
          )}
          {list.slice(0, limit).map((c) =>
            renaming?.id === c.id ? (
              <form
                key={c.id}
                role="dialog"
                aria-label="Rename chat"
                className="rounded-lg bg-raised p-2 text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    fail("");
                    rename(undefined);
                  }
                }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (renaming.title.trim())
                    void change({ ...renaming, title: renaming.title.trim() });
                }}
              >
                <label className="block">
                  Chat title
                  <input
                    autoFocus
                    onFocus={(e) => e.currentTarget.select()}
                    className={LABELED_FIELD}
                    maxLength={160}
                    value={renaming.title}
                    onChange={(e) =>
                      rename({ ...renaming, title: e.target.value })
                    }
                  />
                </label>
                {error && (
                  <p role="alert" className="text-danger wrap-anywhere">
                    {error}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-1">
                  <button
                    className={ACTION + " flex-1"}
                    disabled={busy || !renaming.title.trim()}
                  >
                    Save title
                  </button>
                  <button
                    type="button"
                    className={ICON}
                    title="Cancel rename"
                    aria-label="Cancel rename"
                    onClick={() => {
                      fail("");
                      rename(undefined);
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              </form>
            ) : (
              <HistoryRow
                key={c.id}
                c={c}
                active={active === c.id}
                busy={busy}
                actions={actions}
              />
            ),
          )}
          {list.length > limit && (
            <button className={ROW} onClick={() => setLimit(limit + 40)}>
              Show more chats
            </button>
          )}
        </nav>
        {update.data &&
          update.data.version.localeCompare(version, undefined, {
            numeric: true,
          }) > 0 && (
            <button
              className={ROW}
              disabled={busy}
              onClick={() => panel("settings")}
            >
              Update available · v{update.data.version}
            </button>
          )}
        <div className="mt-1 flex items-center gap-1 border-t border-line pt-1">
          <button
            className={ICON + " text-muted"}
            aria-expanded={!simple}
            title={
              simple
                ? "Show Canvas and Studio here"
                : "Keep Canvas and Studio under + in chat"
            }
            onClick={() => {
              localStorage.setItem("compact.navigation", simple ? "no" : "yes");
              simplify(!simple);
            }}
          >
            {simple ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            <span className="sr-only">
              {simple ? "Show creative tools" : "Simplify sidebar"}
            </span>
          </button>

          <button
            className={ROW}
            disabled={busy}
            title="Models, appearance, privacy and system tools"
            onClick={() => panel("settings")}
          >
            <Settings size={18} className="text-muted" />
            Settings
          </button>
          <button
            className={ROW + " text-caption text-muted tabular-nums"}
            title="Ashkeeper version"
            disabled={busy}
            onClick={() => panel("news")}
          >
            v{version}
          </button>
        </div>
      </aside>
      <div className="relative hidden w-0 md:block">
        <button
          aria-label="Resize sidebar"
          title="Resize sidebar"
          className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize hover:bg-ember/25"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const size = Math.min(390, Math.max(220, e.clientX));
              document.documentElement.style.setProperty(
                "--sidebar-size",
                size + "px",
              );
              localStorage.setItem("side.width", String(size));
            }
          }}
          onKeyDown={(e) => {
            if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
              const size = Math.min(
                390,
                Math.max(
                  220,
                  (Number(localStorage.getItem("side.width")) || 256) +
                    (e.key === "ArrowLeft" ? -12 : 12),
                ),
              );
              document.documentElement.style.setProperty(
                "--sidebar-size",
                size + "px",
              );
              localStorage.setItem("side.width", String(size));
            }
          }}
        />
      </div>
      {exporting && (
        <ExportChat id={exporting} close={() => exportChat(undefined)} />
      )}
    </>
  );
}

const HistoryRow = memo(function HistoryRow({
  c,
  active,
  busy,
  actions,
}: {
  c: Chat;
  active: boolean;
  busy: boolean;
  actions: RefObject<{
    change: (item: Chat) => Promise<void>;
    select: (item: Chat) => void;
    remove: (item: Chat) => void;
    exportChat: (id: string) => void;
    rename: (item: Chat) => void;
    fail: (text: string) => void;
  }>;
}) {
  return (
    <div
      className={
        "group flex items-center rounded-lg hover:bg-raised " +
        (active ? "bg-raised" : "")
      }
    >
      <button
        disabled={busy}
        className={ROW + " min-w-0 flex-1 hover:bg-transparent!"}
        aria-current={active}
        title={c.title}
        onClick={() => actions.current.select(c)}
      >
        {c.pinned ? (
          <Pin size={15} className="shrink-0 text-ember" />
        ) : (
          <MessageSquare size={15} className="shrink-0 text-muted" />
        )}
        <span className="min-w-0 text-left">
          <span className="block truncate">{c.title}</span>
          {c.preview && (
            <span className="block truncate text-caption text-muted">
              {c.preview}
            </span>
          )}
        </span>
      </button>
      <Menu.Root>
        <Menu.Trigger
          disabled={busy}
          title="Rename, pin, archive, export or delete"
          aria-label={"Options for " + c.title}
          className={ICON}
        >
          <Ellipsis size={16} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            sideOffset={4}
            className="z-30 w-44 rounded-xl border border-edge bg-raised p-1 shadow-xl"
          >
            <Menu.Item
              className={ROW}
              onSelect={() => {
                actions.current.fail("");
                actions.current.rename(c);
              }}
            >
              Rename
            </Menu.Item>
            <Menu.Item
              className={ROW}
              onSelect={() =>
                actions.current.change({ ...c, pinned: !c.pinned })
              }
            >
              {c.pinned ? "Unpin" : "Pin"}
            </Menu.Item>
            <Menu.Item
              className={ROW}
              onSelect={() =>
                actions.current.change({ ...c, archived: !c.archived })
              }
            >
              {c.archived ? "Unarchive" : "Archive"}
            </Menu.Item>
            <Menu.Item
              className={ROW}
              onSelect={() => actions.current.exportChat(c.id)}
            >
              Export chat
            </Menu.Item>
            <Menu.Item
              className={ROW + " text-danger!"}
              onSelect={() => actions.current.remove(c)}
            >
              <Trash2 size={15} />
              Delete
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
});
