import { version } from "../../../package.json";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import {
  BookOpen,
  SquarePen,
  Paintbrush,
  Music2,
  FolderKanban,
  Search,
  Star,
} from "lucide-react";
import { ROW, BUTTON, LABELED_FIELD, ICON } from "../../lib/constants/styles";
import { bookOptions, type Project } from "../../lib/queries/projects";
import type { ChatSummary, Cinder, Model, Panel } from "../../lib/types/chat";
import { cinders } from "../../lib/constants/cinders";
import { useCinders } from "../../lib/queries/useCinders";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";
import Sheet from "./Sheet";

export type Navigation = {
  chats: ChatSummary[];
  projects: Project[];
  models: Model[];
  model?: Model;
  open: (p: Panel) => void;
  chat: (c?: ChatSummary) => void;
  project: (id: string) => void;
  select: (id: string) => void;
  use: (c: Cinder) => void;
  focus: () => void;
  image: (i: Artwork) => void;
  sound: (t: RecordTake) => void;
  read: (id: number) => void;
};
export default function Home({
  nav: n,
  palette,
}: {
  nav: Navigation;
  palette: boolean;
}) {
  const [q, set] = useState("");
  const [pins, pin] = useState<string[]>(
    () =>
      localStorage.getItem("home.commands")?.split("|").filter(Boolean) ?? [],
  );
  function toggle(label: string) {
    const next = pins.includes(label)
      ? pins.filter((x) => x !== label)
      : [...pins, label];
    localStorage.setItem("home.commands", next.join("|"));
    pin(next);
  }

  const [news, showNews] = useState(
    localStorage.getItem("home.news") !== version,
  );
  const books = useQuery(bookOptions);
  const images = useQuery({
    enabled: !palette,
    queryKey: ["home-images"],
    staleTime: 0,
    queryFn: () => invoke<Artwork[]>("canvas_history", { limit: 6 }),
  });
  const sounds = useQuery({
    enabled: !palette,
    queryKey: ["home-audio"],
    staleTime: 0,
    queryFn: () => invoke<RecordTake[]>("studio_history", { limit: 3 }),
  });
  const storage = useQuery({
    enabled: !palette,
    queryKey: ["home-storage"],
    staleTime: 0,
    queryFn: () => invoke<{ database: number; free?: number }>("storage_info"),
  });
  const { items } = useCinders();
  const all = [...items, ...cinders];
  const [stars, mark] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem("home.stars") ?? "[]"),
  );
  const actions: [string, () => void, typeof SquarePen][] = [
    ["New chat", () => n.chat(), SquarePen],
    ["Projects", () => n.open("projects"), FolderKanban],
    ["Library", () => n.open("library"), BookOpen],
    ["Canvas", () => n.open("canvas"), Paintbrush],
    ["Studio", () => n.open("studio"), Music2],
    ["Explore", () => n.open("explore"), Search],
  ];
  actions.sort(
    ([a], [b]) => Number(pins.includes(b)) - Number(pins.includes(a)),
  );
  if (palette) {
    const options: [string, () => void][] = [
      ...actions.map(([label, run]): [string, () => void] => [label, run]),
      ["Home", () => n.open("home")],
      ["Project workspace", () => n.open("workspace")],
      ["Toggle focus mode", n.focus],
      ...(
        [
          ["settings", "Settings"],
          ["appearance", "Appearance and shortcuts"],
          ["voice", "Voice"],
          ["data", "Data and storage"],
          ["controls", "Model controls"],
          ["memories", "Memories"],
          ["models", "Model library"],
          ["guide", "Guide"],
          ["offline", "Offline readiness"],
          ["cinders", "Cinders · Assistants"],
          ["setup", "Setup"],
        ] as const
      ).map(([id, label]): [string, () => void] => [
        "Settings · " + label,
        () => n.open(id),
      ]),
      ...n.projects.map((p): [string, () => void] => [
        "Project · " + p.name,
        () => n.project(p.id),
      ]),
      ...n.models.map((m): [string, () => void] => [
        "Model · " + m.name,
        () => n.select(m.id),
      ]),
      ...all.map((c): [string, () => void] => [
        "Cinder · " + c.name,
        () => n.use(c),
      ]),
      ...(books.data?.books ?? []).map((d): [string, () => void] => [
        "Document · " + d.name,
        () => n.read(d.id),
      ]),
      ...n.chats.map((c): [string, () => void] => [
        "Chat · " + c.title,
        () => n.chat(c),
      ]),
    ];
    const matches = options
      .filter(([name]) => name.toLowerCase().includes(q.trim().toLowerCase()))
      .slice(0, 60);
    return (
      <Sheet
        title="Command palette"
        description="Search actions, projects, models, documents and conversations."
        close={() => n.open(null)}
      >
        <label className="block text-sm">
          Find a command
          <input
            autoFocus
            className={LABELED_FIELD}
            value={q}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.stopPropagation();
                matches[0]?.[1]();
              }
            }}
          />
        </label>
        <div className="mt-3 max-h-[50dvh] overflow-auto">
          {matches.map(([label, run], i) => (
            <div className="flex items-center gap-2" key={i}>
              <button className={ROW + " min-w-0 text-left"} onClick={run}>
                <span className="truncate">{label}</span>
              </button>
              {actions.some(([v]) => label === v) && (
                <button
                  aria-label={"Pin command " + label}
                  aria-pressed={pins.includes(label)}
                  className={ICON + " aria-pressed:text-ember"}
                  onClick={() => toggle(label)}
                >
                  <Star
                    fill={pins.includes(label) ? "currentColor" : "none"}
                    size={16}
                  />
                </button>
              )}
            </div>
          ))}
          {!matches.length && <p>No matches</p>}
        </div>
      </Sheet>
    );
  }
  const list = n.chats.filter((c) => !c.archived);
  const error = images.error || sounds.error || storage.error || books.error;
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-5 text-sm md:p-9">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-4xl">Home</h1>
          <p className="mt-2 text-muted">
            {n.model?.name ?? "No chat model selected"} ·{" "}
            {storage.data
              ? Math.ceil(storage.data.database / 1e6) + " MB local data"
              : "Checking storage"}
          </p>
        </div>
        <button
          className={BUTTON + " text-ember"}
          onClick={() => n.open("palette")}
        >
          Commands
        </button>
      </header>
      {news && (
        <section className="rounded-xl bg-raised p-4">
          <div className="flex items-center justify-between">
            <h2>What’s new · {version}</h2>
            <button
              className={BUTTON}
              onClick={() => {
                localStorage.setItem("home.news", version);
                showNews(false);
              }}
            >
              Dismiss
            </button>
          </div>
          <p className="mt-2 text-muted">
            Create a cave junction in Canvas → Paint reference → Top-down map.
            Play a story in Scene Builder, send a scene to a separate audience
            window or mix audio with Studio’s master effects.
          </p>
        </section>
      )}
      {error && <p role="alert">{String(error)}</p>}
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-6">
        {actions.map(([label, run, Icon]) => (
          <button
            key={label}
            className={ROW + " flex-col bg-raised py-4 hover:bg-hover"}
            onClick={run}
          >
            <Icon size={20} className="text-ember" />
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-6 sm:grid-cols-2 [&_h2]:mb-2 [&_h2]:font-display [&_h2]:text-xl [&_section]:min-w-0">
        <section>
          <h2>Continue working</h2>
          {list.slice(0, 6).map((c) => (
            <button className={ROW} key={c.id} onClick={() => n.chat(c)}>
              {c.pinned && <Star size={15} />}
              <span className="truncate">{c.title}</span>
            </button>
          ))}
          {!list.length && <p>New conversations appear here.</p>}
        </section>
        <section>
          <h2>Projects</h2>
          {n.projects.slice(0, 6).map((p) => (
            <button className={ROW} key={p.id} onClick={() => n.project(p.id)}>
              <FolderKanban size={16} />
              <span className="truncate">{p.name}</span>
            </button>
          ))}
          <button
            className={BUTTON + " text-ember"}
            onClick={() => n.open("projects")}
          >
            Manage projects
          </button>
        </section>
        <section>
          <h2>Recent creations</h2>
          <div className="grid grid-cols-3 gap-2">
            {images.data?.slice(0, 6).map((i) => (
              <button key={i.id} onClick={() => n.image(i)} className={BUTTON}>
                <img
                  className="aspect-square w-full rounded-lg object-cover"
                  alt={i.request.description}
                  src={"data:image/png;base64," + i.thumbnail}
                />
              </button>
            ))}
          </div>
          {sounds.data?.slice(0, 3).map((t) => (
            <button className={ROW} key={t.id} onClick={() => n.sound(t)}>
              <Music2 size={16} />
              <span className="truncate">{t.prompt}</span>
            </button>
          ))}
        </section>
        <section>
          <h2>Documents</h2>
          {books.data?.books
            .slice()
            .sort((a, b) => b.id - a.id)
            .slice(0, 5)
            .map((b) => (
              <button className={ROW} key={b.id} onClick={() => n.read(b.id)}>
                <BookOpen size={16} />
                <span className="truncate">{b.name}</span>
              </button>
            ))}
          <button
            className={BUTTON + " text-ember"}
            onClick={() => n.open("library")}
          >
            Browse Library
          </button>
        </section>
        <section>
          <h2>Favourite Cinders</h2>
          {all
            .sort(
              (a, b) =>
                Number(stars.includes(b.name)) - Number(stars.includes(a.name)),
            )
            .slice(0, 8)
            .map((c) => (
              <div key={c.name} className="flex items-center">
                <button
                  className={ICON + " aria-pressed:text-ember"}
                  aria-label={"Favourite " + c.name}
                  aria-pressed={stars.includes(c.name)}
                  onClick={() => {
                    const next = stars.includes(c.name)
                      ? stars.filter((v) => v !== c.name)
                      : [...stars, c.name];
                    mark(next);
                    localStorage.setItem("home.stars", JSON.stringify(next));
                  }}
                >
                  <Star size={16} />
                </button>
                <button className={ROW + " min-w-0"} onClick={() => n.use(c)}>
                  {c.name}
                </button>
              </div>
            ))}
        </section>
      </div>
    </div>
  );
}
