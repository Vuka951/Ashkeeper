import { useState } from "react";
import {
  Flame,
  Bookmark,
  FolderKanban,
  BookOpen,
  Music2,
  Paintbrush,
  AudioLines,
  Search,
  SquarePen,
  Boxes,
  PanelLeft,
  MessageSquare,
  Trash2,
} from "lucide-react";
import { ICON, ROW } from "../../lib/constants/styles";
import type { Chat, Panel } from "../../lib/types/chat";
export default function Sidebar({
  chats,
  projectName,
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
  active?: string;
  open: boolean;
  panel: (p: Panel) => void;
  select: (chat?: Chat) => void;
  collapse: () => void;
  busy: boolean;
  remove: (chat: Chat) => void;
}) {
  const [search, setSearch] = useState("");
  const list = chats.filter((chat) =>
    [chat.title, ...chat.messages.map((m) => m.content)]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  if (!open) return null;
  return (
    <>
      <button
        aria-label="Dismiss sidebar"
        className="absolute inset-0 z-10 bg-black/50 md:hidden"
        onClick={collapse}
      />
      <aside className="absolute inset-y-0 z-20 flex w-64 shrink-0 flex-col overflow-y-auto border-r border-line bg-sidebar p-3 md:static">
        <div className="mb-6 flex h-10 [@media(max-height:620px)]:mb-2 items-center gap-2 pl-2">
          <img alt="" className="size-8" src="/keeper.png" />
          <span className="flex-1 font-display text-xl font-semibold tracking-tight">
            Ashkeeper
          </span>
          <button
            className={ICON}
            title="Hide sidebar"
            aria-label="Hide sidebar"
            onClick={collapse}
          >
            <PanelLeft size={18} />
          </button>
        </div>
        <button
          disabled={busy}
          onClick={() => {
            setSearch("");
            select();
          }}
          className={ROW + " bg-hover"}
        >
          <SquarePen size={17} className="text-ember" />
          New chat
          <kbd className="ml-auto font-sans text-caption text-muted">
            {navigator.platform.includes("Mac") ? "⌘ N" : "Ctrl N"}
          </kbd>
        </button>
        <button
          className={ROW + " mt-1"}
          aria-label="Projects"
          disabled={busy}
          onClick={() => panel("projects")}
        >
          <FolderKanban size={17} className="shrink-0 text-ember" />
          <span className="truncate">{projectName || "Projects"}</span>
        </button>
        <button className={ROW} disabled={busy} onClick={() => panel("canvas")}>
          <Paintbrush size={17} className="text-ember" />
          Canvas
        </button>
        <button className={ROW} disabled={busy} onClick={() => panel("studio")}>
          <Music2 size={17} className="text-ember" />
          Studio
        </button>
        <button
          className={ROW}
          disabled={busy}
          onClick={() => panel("library")}
        >
          <BookOpen size={17} className="text-ember" />
          Library
        </button>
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
        <h2 className="mt-7 mb-2 [@media(max-height:620px)]:mt-2 px-3 text-caption font-medium text-muted">
          {search ? "Results" : "Recent chats"}
        </h2>
        <nav className="min-h-control flex-1 overflow-y-auto">
          {list.length === 0 && (
            <p className="px-3 py-1 text-sm text-muted">
              {search
                ? "No matching chats."
                : "Your first chat will appear here."}
            </p>
          )}
          {list.map((c) => (
            <div
              key={c.id}
              className={
                "group flex items-center rounded-lg hover:bg-raised " +
                (active === c.id ? "bg-raised" : "")
              }
            >
              <button
                disabled={busy}
                className={ROW + " min-w-0 flex-1 hover:bg-transparent!"}
                aria-current={active === c.id}
                onClick={() => select(c)}
              >
                <MessageSquare size={15} className="shrink-0 text-muted" />
                <span className="truncate">{c.title}</span>
              </button>
              <button
                className={
                  ICON +
                  " opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-danger!"
                }
                disabled={busy}
                title="Delete chat"
                aria-label={"Delete " + c.title}
                onClick={() => remove(c)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </nav>
        <div className="mt-3 space-y-1 border-t border-line pt-3 [@media(max-height:620px)]:mt-1 [@media(max-height:620px)]:space-y-0 [@media(max-height:620px)]:pt-1">
          <button
            className={ROW}
            disabled={busy}
            onClick={() => panel("memories")}
          >
            <Bookmark size={17} className="text-lilac" />
            Memories
          </button>
          <button
            className={ROW}
            disabled={busy}
            onClick={() => panel("cinders")}
          >
            <Flame size={18} className="text-ember" />
            Cinders
          </button>
          <button
            className={ROW}
            disabled={busy}
            onClick={() => panel("voice")}
          >
            <AudioLines size={18} className="text-muted" />
            Voice
          </button>
          <button
            className={ROW}
            disabled={busy}
            onClick={() => panel("models")}
          >
            <Boxes size={18} className="text-muted" />
            Model library
          </button>
        </div>
      </aside>
    </>
  );
}
