import Restore from "../shared/Restore";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Channel, invoke } from "@tauri-apps/api/core";
import {
  clip,
  span,
  duration,
  renderTracks,
  type Master,
  type Track,
} from "../../lib/utils/timeline";
import { useRecord } from "../../lib/queries/work";
import { exportFile } from "../../lib/utils/export";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import type { StudioState } from "../../lib/queries/useStudio";
const read = (id: number) => invoke<ArrayBuffer>("studio_audio", { id });
function Wave({ track }: { track: Track }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    if (track.id > 0)
      void read(track.id)
        .then((data) => {
          if (!alive || !ref.current || data.byteLength <= 44) return;
          const pcm = new Int16Array(data, 44),
            ctx = ref.current.getContext("2d")!;
          ctx.clearRect(0, 0, 500, 40);
          ctx.fillStyle = "#cf8953";
          const step = (track.length * 44100 * track.repeat) / 500;
          for (let x = 0; x < 500; x++) {
            let v = 0;
            for (let j = 0; j < 64; j++) {
              const i =
                2 *
                Math.floor(
                  track.offset * 44100 +
                    (((x + j / 64) * step) % (track.length * 44100)),
                );
              v = Math.max(v, Math.abs(pcm[i] ?? 0), Math.abs(pcm[i + 1] ?? 0));
            }
            const h = (v / 32768) * 20;
            ctx.fillRect(x, 20 - h, 1, Math.max(1, h * 2));
          }
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [track.id, track.offset, track.length, track.repeat]);
  return (
    <canvas
      aria-hidden="true"
      ref={ref}
      width={500}
      height={40}
      className="h-8 w-full"
    />
  );
}
type Mix = { fx?: Master; name: string; tracks: Track[] };
export default function Timeline({ s }: { s: StudioState }) {
  const library = useRecord<Mix[]>(s.scope, "mixes", [
    { name: "First mix", tracks: [] },
  ]);
  const [index, open] = useState(0),
    [selected, select] = useState(0),
    [url, listen] = useState(""),
    [take, pick] = useState(0);
  const mixes = library.value,
    current = mixes[index] ?? mixes[0],
    tracks = current?.tracks ?? [];
  const list = s.history.data ?? [],
    source = list.find((t) => t.id === take) ?? list[0],
    active = tracks[selected];
  const [cut, at] = useState("1");
  const recording = useRef(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(
    () => () => {
      if (recording.current) void invoke("voice_control", { cancel: true });
    },
    [],
  );
  const [past, undo] = useState<Mix[][]>([]),
    [future, redo] = useState<Mix[][]>([]),
    [zoom, scale] = useState(1),
    [solo, isolate] = useState(false);
  function commit(next: Mix[]) {
    undo([...past.slice(-29), mixes]);
    redo([]);
    library.set(next);
  }
  function travel(back: boolean) {
    const old = (back ? past : future).at(-1);
    if (!old) return;
    if (back) {
      undo(past.slice(0, -1));
      redo([...future, mixes]);
    } else {
      redo(future.slice(0, -1));
      undo([...past, mixes]);
    }
    library.set(old);
    open(Math.min(index, old.length - 1));
    select(0);
    isolate(false);
    listen("");
  }
  function save(data: Partial<Mix>) {
    listen("");
    commit(mixes.map((m, i) => (i === index ? { ...m, ...data } : m)));
  }
  function edit(change: Partial<Track>) {
    save({
      tracks: tracks.map((t, i) => (i === selected ? { ...t, ...change } : t)),
    });
  }
  const action = useMutation({
    mutationFn: async (cmd: string) => {
      if (cmd === "record") {
        recording.current = true;
        try {
          await invoke("record_take", {
            project: s.scope || null,
            notify: new Channel<string>(),
          });
          await s.history.refetch();
        } finally {
          recording.current = false;
        }
        return;
      }
      if (cmd.startsWith("stream-")) {
        await invoke("stream_mix", {
          clips: tracks,
          seconds: Number(cmd.slice(7)) * 60,
        });
        return;
      }
      const rendered = await renderTracks(
        cmd === "stem" || (cmd === "preview" && solo && active)
          ? [{ ...active, muted: false }]
          : tracks,
        read,
        cmd === "stem" ? {} : current.fx,
      );
      if (cmd === "preview") listen(URL.createObjectURL(rendered));
      else if (cmd === "bounce") {
        const encoded = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = reject;
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.readAsDataURL(rendered);
        });
        await invoke("save_mix", {
          project: s.scope || null,
          data: encoded,
          name: current.name,
        });
        await s.history.refetch();
      } else await exportFile("wav", rendered);
    },
  });
  function number(
    label: string,
    key: Exclude<keyof Track, "id" | "muted" | "occasional">,
    min: number,
    max: number,
    step = 0.1,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={Number(active[key].toFixed(3))}
          className={LABELED_FIELD}
          onChange={(e) => {
            const n = e.target.valueAsNumber;
            if (Number.isFinite(n))
              edit({ [key]: Math.min(max, Math.max(min, n)) });
          }}
        />
      </label>
    );
  }
  const length = Math.max(1, span(tracks));
  return (
    <div className="space-y-3 text-sm">
      {action.isPending && action.variables === "record" && (
        <div className="flex items-center gap-3 text-ember">
          Microphone · up to 120 seconds
          <button
            className={ACTION}
            onClick={() => void invoke("voice_control", { cancel: false })}
          >
            Finish recording
          </button>
          <button
            className={BUTTON}
            onClick={() => void invoke("voice_control", { cancel: true })}
          >
            Discard
          </button>
        </div>
      )}
      <fieldset
        className="min-w-0 space-y-3"
        disabled={!library.ready || action.isPending}
      >
        <div className="grid gap-3 grid-cols-2">
          <label>
            Mix
            <select
              className={LABELED_FIELD}
              value={index}
              onChange={(e) => {
                open(+e.target.value);
                select(0);
                listen("");
              }}
            >
              {mixes.map((m, i) => (
                <option key={i} value={i}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Mix name
            <input
              className={LABELED_FIELD}
              value={current.name}
              maxLength={70}
              onChange={(e) => save({ name: e.target.value })}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            className={BUTTON}
            onClick={() => {
              commit([
                ...mixes,
                { name: "Mix " + (mixes.length + 1), tracks: [] },
              ]);
              open(mixes.length);
              select(0);
              listen("");
            }}
          >
            New mix
          </button>
          <button
            className={BUTTON}
            disabled={mixes.length === 1}
            onClick={() => {
              if (window.confirm("Delete this mix?")) {
                commit(mixes.filter((_, i) => i !== index));
                open(0);
                select(0);
                listen("");
              }
            }}
          >
            Delete mix
          </button>
          <button
            className={BUTTON + " text-ember"}
            onClick={() => action.mutate("record")}
          >
            Record microphone
          </button>
        </div>
        <label className="block">
          Source recording
          <select
            className={LABELED_FIELD}
            value={source?.id ?? ""}
            onChange={(e) => pick(+e.target.value)}
          >
            {list.map((t) => (
              <option key={t.id} value={t.id}>
                {t.prompt} · {t.seconds}s
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center justify-between">
          <button
            className={ACTION}
            disabled={!source || tracks.length >= 16}
            onClick={() => {
              select(tracks.length);
              save({ tracks: [...tracks, clip(source!.id, source!.seconds)] });
            }}
          >
            Add track
          </button>
          <span>
            {tracks.length} / 16 · {length.toFixed(1)} s
          </span>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            className={BUTTON}
            disabled={!past.length}
            onClick={() => travel(true)}
          >
            Undo mix
          </button>
          <button
            className={BUTTON}
            disabled={!future.length}
            onClick={() => travel(false)}
          >
            Redo mix
          </button>
          <label>
            Timeline zoom
            <select
              className={LABELED_FIELD}
              value={zoom}
              onChange={(e) => scale(+e.target.value)}
            >
              {[1, 2, 4, 8].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
          </label>
        </div>
        <details>
          <summary className="text-ember cursor-pointer">
            Master effects
          </summary>
          <div className="grid grid-cols-2 gap-3">
            {(["bass", "treble", "echo", "room", "gate"] as const).map(
              (field) => (
                <label key={field} className="capitalize">
                  {field} %
                  <select
                    className={LABELED_FIELD}
                    value={current.fx?.[field] ?? 0}
                    onChange={(e) =>
                      save({ fx: { ...current.fx, [field]: +e.target.value } })
                    }
                  >
                    {[
                      ...(field === "bass" || field === "treble"
                        ? [-100, -50, -25]
                        : []),
                      0,
                      10,
                      25,
                      50,
                      75,
                      100,
                    ].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              ),
            )}
            {(["normalize", "compress"] as const).map((field) => (
              <label key={field} className="capitalize">
                <input
                  type="checkbox"
                  className={CHECKBOX}
                  checked={!!current.fx?.[field]}
                  onChange={(e) =>
                    save({ fx: { ...current.fx, [field]: e.target.checked } })
                  }
                />{" "}
                {field}
              </label>
            ))}
          </div>
        </details>
        <div className="overflow-x-auto">
          <div
            style={{ width: zoom * 100 + "%" }}
            className="rounded-lg bg-sidebar p-2 space-y-1"
          >
            <div className="flex justify-between text-muted">
              {[0, 1, 2, 3, 4].map((t) => (
                <span key={t}>{((t * length) / 4).toFixed(1)}</span>
              ))}
            </div>
            {s.history.data &&
              tracks.map((t, i) =>
                list.some((l) => l.id === t.id) ? null : (
                  <p key={i} role="alert">
                    Clip {i + 1} is missing. Choose a source recording above.{" "}
                    <button
                      className={BUTTON}
                      disabled={!source}
                      onClick={() =>
                        source &&
                        save({
                          tracks: tracks.map((v, j) =>
                            j === i
                              ? {
                                  ...v,
                                  id: source.id,
                                  offset: 0,
                                  length: Math.min(v.length, source.seconds),
                                  muted: false,
                                }
                              : v,
                          ),
                        })
                      }
                    >
                      Relink clip {i + 1}
                    </button>
                  </p>
                ),
              )}
            {tracks.map((t, i) => (
              <div
                className="bg-hover rounded-md"
                key={i}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const bounds = e.currentTarget.getBoundingClientRect();
                  save({
                    tracks: tracks.map((u, j) =>
                      j === i
                        ? {
                            ...u,
                            start:
                              Math.round(
                                ((e.clientX - bounds.left) / bounds.width) *
                                  length *
                                  10,
                              ) / 10,
                          }
                        : u,
                    ),
                  });
                }}
              >
                <button
                  draggable
                  onDragStart={(e) => {
                    select(i);
                    e.dataTransfer.setData("text/plain", String(i));
                  }}
                  onClick={() => select(i)}
                  aria-pressed={i === selected}
                  style={{
                    width: (100 * duration(t)) / length + "%",
                    marginLeft: (100 * t.start) / length + "%",
                  }}
                  className={
                    BUTTON +
                    " bg-edge aria-pressed:bg-ember aria-pressed:text-coal min-h-control truncate"
                  }
                >
                  <Wave track={t} />
                  <span className="truncate">
                    {i + 1} ·{" "}
                    {list.find((n) => n.id === t.id)?.prompt ??
                      "Missing source"}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </div>
        {active && (
          <>
            <label>
              <input
                className={CHECKBOX}
                type="checkbox"
                checked={solo}
                onChange={(e) => {
                  isolate(e.target.checked);
                  listen("");
                }}
              />{" "}
              Solo selected clip in preview
            </label>
            <button
              className={BUTTON}
              disabled={selected < 1}
              onClick={() => {
                const prev = tracks[selected - 1],
                  seconds = Math.min(
                    1,
                    duration(prev) / 2,
                    duration(active) / 2,
                  );
                save({
                  tracks: tracks.map((t, i) =>
                    i === selected
                      ? {
                          ...t,
                          start: prev.start + duration(prev) - seconds,
                          fadeIn: seconds,
                        }
                      : i === selected - 1
                        ? { ...t, fadeOut: seconds }
                        : t,
                  ),
                });
              }}
            >
              Crossfade with previous
            </button>
            <button
              className={BUTTON}
              aria-pressed={!!active.occasional}
              onClick={() => edit({ occasional: !active.occasional })}
            >
              Long export ·{" "}
              {active.occasional ? "Random gaps (15–90 s)" : "Continuous loop"}
            </button>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {number("Start (s)", "start", 0, 350)}
              {number("Source offset (s)", "offset", 0, 360)}
              {number("Clip length (s)", "length", 0.1, 360)}
              {number("Level %", "gain", 0, 200, 1)}
              {number("Pan", "pan", -100, 100, 1)}
              {number("Repeat", "repeat", 1, 16, 1)}
              {number("Fade in (s)", "fadeIn", 0, 360)}
              {number("Fade out (s)", "fadeOut", 0, 360)}
              {number("Speed", "speed", 0.25, 4, 0.05)}
              {number("Pitch (semitones)", "pitch", -12, 12, 1)}
              <label>
                Split after (s)
                <input
                  className={LABELED_FIELD}
                  type="number"
                  min=".05"
                  step=".05"
                  value={cut}
                  onChange={(e) => at(e.target.value)}
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <label>
                <input
                  className={CHECKBOX}
                  type="checkbox"
                  checked={active.muted}
                  onChange={(e) => edit({ muted: e.target.checked })}
                />{" "}
                Mute
              </label>
              <button
                className={BUTTON}
                disabled={
                  active.repeat !== 1 ||
                  tracks.length >= 16 ||
                  !(+cut > 0 && +cut * active.speed < active.length)
                }
                onClick={() => {
                  const l = +cut * active.speed;
                  save({
                    tracks: tracks.flatMap((t, i) =>
                      i !== selected
                        ? [t]
                        : [
                            { ...t, length: l, fadeOut: 0 },
                            {
                              ...t,
                              start: t.start + Number(cut),
                              offset: t.offset + l,
                              length: t.length - l,
                              fadeIn: 0,
                            },
                          ],
                    ),
                  });
                }}
              >
                Split
              </button>
              <button
                className={BUTTON}
                disabled={tracks.length >= 16}
                onClick={() => {
                  save({
                    tracks: [
                      ...tracks,
                      { ...active, start: active.start + duration(active) },
                    ],
                  });
                  select(tracks.length);
                }}
              >
                Duplicate clip
              </button>
              <button
                className={BUTTON}
                onClick={() => {
                  save({ tracks: tracks.filter((_, i) => i !== selected) });
                  select(0);
                }}
              >
                Remove clip
              </button>
              <button className={BUTTON} onClick={() => action.mutate("stem")}>
                Export stem
              </button>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                className={ACTION}
                onClick={() => action.mutate("preview")}
              >
                Preview mix
              </button>
              <button
                className={BUTTON}
                onClick={() => action.mutate("export")}
              >
                Export mix WAV
              </button>
              <button
                className={BUTTON}
                disabled={!current.name.trim() || length > 360}
                onClick={() => action.mutate("bounce")}
              >
                Save mix to Studio
              </button>
            </div>
            <details>
              <summary className="cursor-pointer">
                Export long soundscape
              </summary>
              <p>
                Repeat each audible track with its own start, speed, pitch, pan,
                level and fades. Random gaps apply only here. Bypasses master
                effects and repeat counts. Allow 636 MB for one hour.
              </p>
              <div className="flex flex-wrap gap-3">
                {[10, 30, 60].map((minutes) => (
                  <button
                    key={minutes}
                    className={BUTTON}
                    onClick={() => action.mutate("stream-" + minutes)}
                  >
                    WAV · {minutes} min
                  </button>
                ))}
              </div>
            </details>
          </>
        )}
      </fieldset>
      {url && (
        <audio key={url} controls autoPlay className="w-full" src={url} />
      )}
      <p className="text-muted">
        Mixes link to source takes. Star them to keep them. Drag a clip within
        its row or edit Start. Studio saves and exports mixes up to six minutes
        long.
      </p>
      <Restore<{ value: Mix[] }>
        scope={s.scope}
        kind="mixes"
        apply={(v) => {
          listen("");
          open(0);
          select(0);
          commit(v.value);
        }}
      />
      {(library.error || action.error) && (
        <p role="alert">{String(library.error || action.error)}</p>
      )}
    </div>
  );
}
