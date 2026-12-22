import { recallEnabled, setRecall } from "../../lib/utils/creationRecall";
import { useState } from "react";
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
} from "lucide-react";
import { ROW, ICON, BUTTON } from "../../lib/constants/styles";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";
import type { Navigation } from "./Home";

const sections = ["Chats", "Projects", "Creations"] as const;
const icons = [MessagesSquare, FolderOpen, Sparkles];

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
  const creations = section === "Creations";
  const maps = useQuery({
    enabled: creations,
    queryKey: ["journal-maps"],
    gcTime: 0,
    staleTime: 0,
    queryFn: () => invoke<[string, number, string][]>("journal_maps"),
  });
  const pictures = useQuery({
    enabled: creations,
    queryKey: ["journal-images"],
    staleTime: 0,
    gcTime: 0,
    queryFn: () => invoke<Artwork[]>("canvas_history", { limit: 12 }),
  });
  const audio = useQuery({
    enabled: creations,
    queryKey: ["journal-sounds"],
    staleTime: 0,
    gcTime: 0,
    queryFn: () => invoke<RecordTake[]>("studio_history", { limit: 12 }),
  });
  const chats = nav.chats.filter((c) => !c.archived).slice(0, 40);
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
              onClick={() => select(s)}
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
      <div
        key={section}
        className="mt-2 overflow-auto min-h-0"
        inert={disabled}
      >
        {section === "Chats" && (
          <>
            {!chats.length && (
              <p className="text-muted text-sm my-4">
                Saved chats will appear here.
              </p>
            )}
            {chats.map((c) => (
              <button
                key={c.id}
                title={c.title}
                className={ROW}
                onClick={() => nav.chat(c)}
              >
                <MessagesSquare size={16} className="shrink-0 text-ember" />
                <span className="truncate">{c.title || "New chat"}</span>
              </button>
            ))}
            <button
              className={ROW + " text-ember"}
              onClick={() => nav.open("explore")}
            >
              <Search size={16} />
              Find older chats
            </button>
          </>
        )}
        {section === "Projects" && (
          <>
            {nav.projects.slice(0, 40).map((p) => (
              <button
                key={p.id}
                title={p.name}
                className={ROW}
                onClick={() =>
                  p.id === project ? nav.open("workspace") : nav.project(p.id)
                }
              >
                <FolderOpen size={16} className="shrink-0 text-ember" />
                <span className="truncate">{p.name}</span>
              </button>
            ))}
            <button
              className={ROW + " text-ember"}
              onClick={() => nav.open("projects")}
            >
              Manage projects
            </button>
          </>
        )}
        {creations && (
          <>
            <button
              type="button"
              className={ROW + " text-sm aria-pressed:text-ember"}
              title="Use descriptions of new creations in future chats here. Temporary chats and chats without memory stay separate."
              aria-pressed={recall}
              onClick={() => {
                setRecall(project, !recall);
                changeRecall(!recall);
              }}
            >
              <Sparkles size={16} />
              Remember new creations · {recall ? "On" : "Off"}
            </button>
            {maps.isError && <p role="alert">Couldn’t load maps.</p>}
            {maps.data?.map(([id, hit, label]) => {
              const chat = nav.chats.find((c) => c.id === id && !c.archived);
              return (
                chat && (
                  <button
                    className={ROW}
                    key={id + ":" + hit}
                    title={chat.title}
                    onClick={() => nav.chat({ ...chat, hit })}
                  >
                    <MapIcon className="shrink-0 text-ember" size={16} />
                    <span className="truncate">
                      {label || "Map"} · {chat.title}
                    </span>
                  </button>
                )
              );
            })}
            <button
              className={ROW + " text-ember"}
              onClick={() => nav.open("canvas")}
            >
              <Paintbrush size={16} />
              Open Canvas
            </button>
            {pictures.isError ? (
              <p role="alert">Couldn’t load pictures.</p>
            ) : pictures.isPending ? (
              <p role="status">Finding pictures…</p>
            ) : pictures.data.length === 0 ? (
              <p className="text-sm text-muted">No saved pictures yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {pictures.data.slice(0, 12).map((i) => (
                  <button
                    className="rounded-lg overflow-hidden"
                    key={i.id}
                    onClick={() => nav.image(i)}
                    title={i.request.description || i.request.prompt}
                  >
                    <img
                      loading="lazy"
                      className="aspect-square object-cover w-full"
                      src={"data:image/png;base64," + i.thumbnail}
                      alt={
                        i.request.description ||
                        i.request.prompt ||
                        "Saved picture"
                      }
                    />
                  </button>
                ))}
              </div>
            )}
            <button
              className={ROW + " text-ember"}
              onClick={() => nav.open("studio")}
            >
              <Music2 size={16} />
              Open Studio
            </button>
            {audio.isError ? (
              <p role="alert">Couldn’t load audio.</p>
            ) : audio.isPending ? (
              <p role="status">Finding audio…</p>
            ) : audio.data.length === 0 ? (
              <p className="text-sm text-muted">No saved audio yet.</p>
            ) : (
              audio.data.slice(0, 12).map((t) => (
                <button
                  key={t.id}
                  title={t.prompt}
                  className={ROW}
                  onClick={() => nav.sound(t)}
                >
                  <Music2 size={16} className="shrink-0" />
                  <span className="truncate">{t.prompt || "Saved audio"}</span>
                </button>
              ))
            )}
          </>
        )}
      </div>
    </section>
  );
}
