import Restore from "../shared/Restore";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Channel, invoke } from "@tauri-apps/api/core";
import {
  clip,
  span,
  duration,
  renderTracks,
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
type Mix = { name: string; tracks: Track[] };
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
  function save(data: Partial<Mix>) {
    listen("");
    library.set(mixes.map((m, i) => (i === index ? { ...m, ...data } : m)));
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
      const rendered = await renderTracks(
        cmd === "stem" ? [{ ...active, muted: false }] : tracks,
        read,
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
    key: Exclude<keyof Track, "id" | "muted">,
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
              library.set([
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
                library.set(mixes.filter((_, i) => i !== index));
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
        <div className="rounded-lg bg-sidebar p-2 space-y-1">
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
                <span className="truncate">
                  {i + 1} ·{" "}
                  {list.find((n) => n.id === t.id)?.prompt ?? "Missing source"}
                </span>
              </button>
            </div>
          ))}
        </div>
        {active && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {number("Start (s)", "start", 0, 350)}
              {number("Source offset (s)", "offset", 0, 120)}
              {number("Clip length (s)", "length", 0.1, 120)}
              {number("Level %", "gain", 0, 200, 1)}
              {number("Pan", "pan", -100, 100, 1)}
              {number("Repeat", "repeat", 1, 16, 1)}
              {number("Fade in (s)", "fadeIn", 0, 120)}
              {number("Fade out (s)", "fadeOut", 0, 120)}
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
                disabled={!current.name.trim() || length > 120}
                onClick={() => action.mutate("bounce")}
              >
                Save mix to Studio
              </button>
            </div>
          </>
        )}
      </fieldset>
      {url && (
        <audio key={url} controls autoPlay className="w-full" src={url} />
      )}
      <p className="text-muted">
        Mixes link to source takes. Star them to keep them. Drag a clip within
        its row or edit Start. Studio saves up to two minutes, WAV exports up to
        six.
      </p>
      <Restore<{ value: Mix[] }>
        scope={s.scope}
        kind="mixes"
        apply={(v) => {
          listen("");
          open(0);
          select(0);
          library.set(v.value);
        }}
      />
      {(library.error || action.error) && (
        <p role="alert">{String(library.error || action.error)}</p>
      )}
    </div>
  );
}
