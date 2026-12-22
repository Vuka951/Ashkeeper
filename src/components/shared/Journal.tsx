import { recallEnabled, setRecall } from "../../lib/utils/creationRecall";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import {
  Map as MapIcon,
  Feather,
  MessagesSquare,
  FolderOpen,
  Music2,
  Paintbrush,
  Search,
  X,
  Sparkles,
  Brain,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { ROW, ICON, BUTTON, FIELD } from "../../lib/constants/styles";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";
import type { Navigation } from "./Home";

const sections = ["Chats", "Projects", "Creations"] as const;
const icons = [MessagesSquare, FolderOpen, Sparkles];
const kinds = ["Maps", "Pictures", "Audio"] as const;
type Link = {
  id: string;
  title: string;
  archived: boolean;
  caption: string;
  hit: number | null;
};
type Item = Link | { id: string; name: string } | Artwork | RecordTake;
type Page = { items: Item[]; more: boolean };

export function Journal({
  nav,
  close,
  project,
  disabled,
}: {
  nav: Navigation;
  close: () => void;
  project?: string;
  disabled: boolean;
}) {
  const [section, select] = useState<(typeof sections)[number]>("Chats");
  const [recall, changeRecall] = useState(() => recallEnabled(project));
  const [kind, pick] = useState<(typeof kinds)[number]>("Maps");
  const [text, search] = useState("");
  const [index, turn] = useState(0);
  const [query, settle] = useState("");
  const creations = section === "Creations";
  const shelf = section === "Creations" ? kind : section;
  const waiting = query !== text.trim();
  useEffect(() => {
    const timer = setTimeout(() => settle(text.trim()), 180);
    return () => clearTimeout(timer);
  }, [text]);
  const result = useQuery({
    queryKey: ["journal", shelf, query, index],
    enabled: !waiting,
    gcTime: 0,
    retry: false,
    queryFn: () => invoke<Page>("journal_page", { shelf, query, index }),
  });
  const page = waiting ? undefined : result.data;
  return (
    <section aria-label="Journal" className="camp-journal">
      <div className="flex items-center gap-2">
        <Feather className="text-ember" size={21} />
        <h1 className="mr-auto text-xl font-display">Journal</h1>
        <button
          className={ICON}
          title="Search everything"
          aria-label="Search everything"
          disabled={disabled}
          onClick={() => nav.open("explore")}
        >
          <Search size={17} />
        </button>
        <button
          className={ICON}
          autoFocus
          title="Back to the fire (Esc)"
          aria-label="Close journal"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <div
        role="group"
        aria-label="Journal pages"
        className="flex gap-2 border-b border-edge"
      >
        {sections.map((s, i) => {
          const Symbol = icons[i];
          return (
            <button
              key={s}
              onClick={() => {
                select(s);
                turn(0);
              }}
              className={BUTTON + " min-h-control flex-1 text-sm"}
              aria-pressed={section === s}
              aria-label={s}
              title={s}
            >
              <Symbol size={16} />
              <span>{s}</span>
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <input
            type="search"
            aria-label="Search journal"
            placeholder={"Search " + shelf.toLowerCase()}
            maxLength={256}
            className={FIELD}
            value={text}
            onChange={(event) => {
              search(event.target.value);
              turn(0);
            }}
          />
        </div>
        {creations && (
          <div className="w-32 max-w-[46%]">
            <select
              className={FIELD}
              aria-label="Creation type"
              value={kind}
              onChange={(event) => {
                pick(kinds[event.target.selectedIndex]);
                turn(0);
              }}
            >
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div
        key={JSON.stringify([shelf, query, index])}
        className="overflow-auto min-h-0"
        inert={disabled}
        aria-busy={waiting || result.isFetching}
      >
        {waiting || result.isPending ? (
          <p role="status" className="text-sm text-muted">
            Searching…
          </p>
        ) : result.isError ? (
          <div role="alert">
            Couldn’t load the journal.{" "}
            <button
              className={BUTTON + " text-ember min-h-control"}
              onClick={() => void result.refetch()}
            >
              Try again
            </button>
          </div>
        ) : !page?.items.length ? (
          <p role="status" className="text-sm text-muted">
            {query
              ? "No matches in " + shelf.toLowerCase() + "."
              : shelf === "Pictures"
                ? "No pictures in Canvas history."
                : shelf === "Audio"
                  ? "No recordings in Studio history."
                  : "No " + shelf.toLowerCase() + " on this page."}
          </p>
        ) : (
          <div
            className={
              shelf === "Pictures" ? "grid grid-cols-3 gap-2" : undefined
            }
          >
            {page.items.map((item) => {
              if ("request" in item) {
                const description =
                  item.request.description ||
                  item.request.prompt ||
                  "Saved picture";
                return (
                  <button
                    className="rounded-lg overflow-hidden focus-visible:outline-2 focus-visible:outline-ember"
                    key={item.id}
                    onClick={() => nav.image(item)}
                    title={description}
                  >
                    <img
                      loading="lazy"
                      className="aspect-square object-cover w-full"
                      src={"data:image/png;base64," + item.thumbnail}
                      alt={description}
                    />
                  </button>
                );
              }
              if ("prompt" in item)
                return (
                  <button
                    key={item.id}
                    title={item.prompt}
                    className={ROW}
                    onClick={() => nav.sound(item)}
                  >
                    <Music2 size={16} className="shrink-0 text-ember" />
                    <span className="truncate">
                      {item.prompt || "Saved audio"}
                    </span>
                  </button>
                );
              if ("name" in item)
                return (
                  <button
                    key={item.id}
                    title={item.name}
                    className={ROW}
                    onClick={() =>
                      item.id === project
                        ? nav.open("workspace")
                        : nav.project(item.id)
                    }
                  >
                    <FolderOpen size={16} className="shrink-0 text-ember" />
                    <span className="truncate">{item.name}</span>
                  </button>
                );
              const Symbol = shelf === "Maps" ? MapIcon : MessagesSquare;
              const title =
                (shelf === "Maps" ? (item.caption || "Map") + " · " : "") +
                (item.title || "New chat");
              const chat = nav.chats.find((c) => c.id === item.id);
              return (
                <button
                  key={item.id + ":" + item.hit}
                  title={title}
                  className={ROW}
                  disabled={!chat}
                  onClick={() => chat && nav.chat({ ...chat, hit: item.hit })}
                >
                  <Symbol size={16} className="shrink-0 text-ember" />
                  <span className="truncate">{title}</span>
                  {item.archived && (
                    <span className="text-muted text-caption">Archived</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {(index > 0 || page?.more) && (
        <div className="flex items-center justify-between">
          <button
            className={ICON}
            aria-label="Previous page"
            title="Previous page"
            disabled={!index || waiting}
            onClick={() => turn(index - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <span role="status" className="text-sm text-muted">
            Page {index + 1}
          </span>
          <button
            className={ICON}
            aria-label="Next page"
            title="Next page"
            disabled={!page?.more}
            onClick={() => turn(index + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      )}
      {section === "Projects" && (
        <button
          className={ROW + " text-ember"}
          disabled={disabled}
          onClick={() => nav.open("projects")}
        >
          Manage projects
        </button>
      )}
      {creations && (
        <div
          inert={disabled}
          className="flex flex-wrap gap-x-3 items-center justify-between"
        >
          <button
            className={BUTTON + " min-h-control text-ember"}
            onClick={() => nav.open("canvas")}
          >
            <Paintbrush size={16} />
            Open Canvas
          </button>
          <button
            className={BUTTON + " min-h-control text-ember"}
            onClick={() => nav.open("studio")}
          >
            <Music2 size={16} />
            Open Studio
          </button>
          <button
            type="button"
            className={
              BUTTON +
              " min-h-control text-muted hover:text-ink aria-pressed:text-ember"
            }
            title="Remember new creations in future chats here. Temporary chats and chats without memory stay separate."
            aria-label={"Remember new creations · " + (recall ? "On" : "Off")}
            aria-pressed={recall}
            onClick={() => {
              setRecall(project, !recall);
              changeRecall(!recall);
            }}
          >
            <Brain size={16} />
            <span className="text-caption">{recall ? "On" : "Off"}</span>
          </button>
        </div>
      )}
    </section>
  );
}
