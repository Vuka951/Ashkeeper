import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { AudioLines, Download, Square } from "lucide-react";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import type { AudioTake } from "../../lib/types/chat";
import {
  renderTake,
  type RecordTake,
  type StudioState,
  waveform,
} from "../../lib/queries/useStudio";
import { suggestions } from "../../lib/utils/revisions";
import Sheet from "../shared/Sheet";
import { Favourite } from "../shared/HistoryControls";

export type AudioReview = { chat: string; audio: AudioTake[]; reply: string };

function Track({
  id,
  chat,
  title,
  prompt,
  players,
  index,
}: {
  id: number;
  chat?: string;
  title: string;
  prompt: string;
  players: React.RefObject<(HTMLAudioElement | null)[]>;
  index: number;
}) {
  const wav = useQuery({
    queryKey: ["compare-wav", chat, id],
    queryFn: () =>
      chat
        ? invoke<ArrayBuffer>("chat_audio", { chat, id })
        : invoke<ArrayBuffer>("studio_audio", { id }),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const [source, setSource] = useState<{ url: string; peaks: number[] }>();
  useEffect(() => {
    if (!wav.data) return;
    const url = URL.createObjectURL(
      new Blob([wav.data], { type: "audio/wav" }),
    );
    setSource({ url, peaks: waveform(wav.data) });
    return () => URL.revokeObjectURL(url);
  }, [wav.data]);
  return (
    <section aria-label={title} className="min-w-0">
      <h3 className="font-medium">{title}</h3>
      {wav.error ? (
        <p role="alert" className="text-danger">
          {String(wav.error)}
        </p>
      ) : source ? (
        <>
          <div
            aria-hidden
            className="my-2 flex h-16 items-center overflow-hidden rounded-lg bg-sidebar px-1"
          >
            {source.peaks.map((v, i) => (
              <span
                key={i}
                className={index ? "flex-1 bg-ember" : "flex-1 bg-lilac"}
                style={{ height: Math.max(1, v * 95) + "%" }}
              />
            ))}
          </div>
          <audio
            className="w-full"
            aria-label={title}
            controls
            preload="auto"
            src={source.url}
            ref={(el) => {
              players.current[index] = el;
            }}
            onPlay={() => players.current[1 - index]?.pause()}
          />
        </>
      ) : (
        <p role="status">Loading audio…</p>
      )}
      <details className="mt-2 text-muted">
        <summary className="cursor-pointer">Prompt</summary>
        <p className="mt-1 wrap-anywhere">{prompt}</p>
      </details>
    </section>
  );
}

export default function AudioRevision({
  input,
  studio,
  close,
}: {
  input: AudioReview;
  studio: StudioState;
  close: () => void;
}) {
  const [index, select] = useState(0);
  const take = input.audio[index];
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [versions, setVersions] = useState<Record<number, RecordTake>>({});
  const [options] = useState(() =>
    suggestions(input.reply, true).filter(
      (o) => !o.image || o.image <= input.audio.length,
    ),
  );
  const players = useRef<(HTMLAudioElement | null)[]>([]);
  const [editing, setEditing] = useState(false);
  const [playError, setPlayError] = useState("");
  const result = versions[index];
  const text =
    drafts[index] ??
    options.find((o) => o.image === index + 1)?.text ??
    options.filter((o) => !o.image)[index]?.text ??
    (options.length ? "" : input.reply);
  const edit = (value: string) => setDrafts({ ...drafts, [index]: value });
  function pause() {
    players.current.forEach((p) => p?.pause());
  }
  function audition(i: number) {
    const next = players.current[i];
    const other = players.current[1 - i];
    if (!next) return;
    setPlayError("");
    if (other && !other.paused) {
      next.currentTime = other.currentTime;
      other.pause();
    }
    if (next.ended) next.currentTime = 0;
    void next.play().catch((e) => {
      if (e.name !== "AbortError")
        setPlayError("Use the player controls to start playback.");
    });
  }
  const generate = useMutation({
    mutationFn: () =>
      renderTake({
        kind: take.kind,
        seconds: take.seconds,
        seed: take.seed,
        prompt: text.trim(),
      }),
    onSuccess: (version) => {
      if (version) {
        setVersions((old) => ({ ...old, [index]: version }));
        setEditing(false);
        void studio.history.refetch();
      }
    },
  });
  const save = useMutation({
    mutationFn: () => invoke<boolean>("studio_save", { id: result.id }),
  });
  const stop = useMutation({ mutationFn: studio.cancel });
  const working = generate.isPending;
  const busy = working || save.isPending;
  const status = studio.status.data;
  const installed =
    status?.supported && status.runtime && status[take.kind] === 0;
  const error =
    playError ||
    save.error ||
    generate.error ||
    stop.error ||
    studio.status.error;
  const preview = result && !editing;
  return (
    <Sheet
      wide
      title="Studio comparison"
      description="Keep the model, duration and seed fixed. Switch between versions while playing to hear the same moment."
      close={() => {
        if (!busy) {
          pause();
          close();
        }
      }}
    >
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-3 items-center">
          {input.audio.length > 1 &&
            input.audio.map((item, i) => (
              <button
                key={item.id}
                className={
                  BUTTON +
                  " min-h-control px-3 " +
                  (i === index ? "bg-hover text-ember" : "text-muted")
                }
                aria-pressed={i === index}
                disabled={busy}
                onClick={() => {
                  pause();
                  select(i);
                  setEditing(false);
                  generate.reset();
                  save.reset();
                  stop.reset();
                  setPlayError("");
                }}
              >
                Take {i + 1}
              </button>
            ))}
          <span className="text-muted">
            Stable Audio 3 · Small-{take.kind === "music" ? "Music" : "SFX"} ·{" "}
            {take.seconds} s · Seed {take.seed}
          </span>
        </div>
        <div className="grid gap-4 min-[500px]:grid-cols-2">
          <Track
            key={"a" + take.id}
            title="A · Original"
            id={take.id}
            prompt={take.prompt}
            chat={input.chat}
            players={players}
            index={0}
          />
          {result ? (
            <Track
              key={"b" + result.id}
              title="B · Revision"
              id={result.id}
              prompt={result.prompt}
              players={players}
              index={1}
            />
          ) : (
            <p
              role="status"
              className="grid place-items-center rounded-lg border border-edge p-4 text-muted"
            >
              {working ? "Generating…" : "The new take will appear here."}
            </p>
          )}
        </div>
        {result && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              className={BUTTON + " bg-hover px-3 min-h-control"}
              onClick={() => audition(0)}
            >
              Listen to A
            </button>
            <button
              className={BUTTON + " bg-hover px-3 min-h-control"}
              onClick={() => audition(1)}
            >
              Listen to B
            </button>
            <span className="ml-auto text-caption text-muted">
              Saved in Studio history
            </span>
            <Favourite
              id={result.id}
              settings={studio.settings}
              disabled={busy}
            />
            <button
              className={BUTTON + " min-h-control text-ember"}
              disabled={busy}
              onClick={() => save.mutate()}
            >
              <Download size={15} />
              {save.data ? "Saved · Save again" : "Save WAV"}
            </button>
          </div>
        )}
        {!preview && (
          <>
            {(options.length > 1 || (!text && options.length > 0)) && (
              <label className="block">
                Suggestion
                <select
                  className={LABELED_FIELD}
                  disabled={busy}
                  value={options.findIndex((o) => o.text === text)}
                  onChange={(e) => edit(options[Number(e.target.value)].text)}
                >
                  <option disabled value={-1}>
                    Edited prompt
                  </option>
                  {options.map((o, i) => (
                    <option value={i} key={i}>
                      {i + 1} · {o.text.slice(0, 60)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block">
              Revised prompt
              <textarea
                className={LABELED_FIELD}
                value={text}
                disabled={busy}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
          </>
        )}
        {status && !installed && (
          <p role="alert">
            Install the original model in Studio on an Apple silicon Mac first.
          </p>
        )}
        {generate.data === null && <p role="status">Generation stopped.</p>}
        {error && (
          <p role="alert" className="text-danger">
            {String(error)}
          </p>
        )}
        <div className="flex justify-end">
          {working ? (
            <button
              className={ACTION}
              disabled={stop.isPending}
              onClick={() => stop.mutate()}
            >
              <Square size={15} />
              Stop generating
            </button>
          ) : preview ? (
            <button
              className={ACTION}
              disabled={busy}
              onClick={() => setEditing(true)}
            >
              Edit prompt
            </button>
          ) : (
            <button
              className={ACTION}
              disabled={
                busy || !installed || !text.trim() || studio.settings.saving
              }
              onClick={() => {
                pause();
                save.reset();
                stop.reset();
                generate.mutate();
              }}
            >
              <AudioLines size={17} />
              {result ? "Generate again" : "Generate comparison"}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
