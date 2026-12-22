import Hearth from "../shared/Hearth";
import Timeline from "./Timeline";
import Load from "../shared/Load";
import { useEffect } from "react";
import Mixer from "./Mixer";
import Playlist from "./Playlist";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import type { Model, AudioTake, Attachment } from "../../lib/types/chat";
import { label } from "../../lib/utils/models";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  Music2,
  Zap,
  AudioLines,
  Download,
  Square,
  WandSparkles,
  ArrowUpRight,
} from "lucide-react";
import {
  FIELD,
  ACTION,
  BUTTON,
  LABELED_FIELD,
  ROW,
} from "../../lib/constants/styles";
import {
  type Kind,
  type StudioState,
  type RecordTake,
} from "../../lib/queries/useStudio";
import { size } from "../../lib/utils/models";
import { groups, scenes } from "../../lib/constants/studio";
import History from "./History";
import Player from "./Player";

export default function Studio({
  writers,
  file,
  attach,
  studio: s,
  close,
}: {
  file: Attachment | null;
  attach: (takes: AudioTake[]) => void;
  writers: Model[];
  studio: StudioState;
  close: () => void;
}) {
  const { status, kind, clip, render, save, install } = s;
  const [tab, setTab] = useState<"presets" | "player" | "history" | "timeline">(
    clip ? "player" : "presets",
  );
  useEffect(() => {
    if (clip) setTab("player");
  }, [clip?.id]);
  const view = tab === "player" && !clip ? "presets" : tab;
  const [writerId, chooseWriter] = useState("");
  const writer = writers.find((m) => m.id === writerId) ?? writers[0];
  const missing = status.data?.[kind] ?? 0;
  const analyze = useMutation({
    mutationFn: async (t: RecordTake) => {
      const takes = file?.audio ?? [];
      if (file && !file.audio)
        throw Error("Finish or remove your chat attachment first.");
      if (takes.some((a) => a.id === t.id))
        throw Error("This take is already in chat.");
      if (takes.length >= 2)
        throw Error("Remove a take in chat before adding another.");
      const analysis = await invoke<string>("listen", { id: t.id });
      const { id, kind, prompt, seed, seconds } = t;
      return [...takes, { id, kind, prompt, seed, seconds, analysis }];
    },
  });
  const send = (t: RecordTake) => analyze.mutate(t, { onSuccess: attach });
  const error = status.error || render.error || save.error || install.error;
  const available = status.data?.supported;
  const historyCount = s.history.data?.length ?? 0;
  function back() {
    if (render.isPending || s.improve.isPending) void s.cancel();
    close();
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) back();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-canvas" />
        <Dialog.Content className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-canvas text-ink outline-none">
          <header className="sticky top-0 z-20 shrink-0 bg-canvas flex flex-wrap items-center justify-between border-b border-line px-5 py-2 md:px-8 md:py-3">
            <button
              className={BUTTON + " min-h-control text-muted hover:text-ink"}
              onClick={back}
            >
              <ArrowLeft size={17} />
              {render.isPending || s.improve.isPending
                ? "Stop and return"
                : "Back to chat"}
            </button>
            <nav
              aria-label="Studio views"
              className="flex gap-4 ml-6 mr-auto md:ml-10"
            >
              {(["presets", "history", "player", "timeline"] as const).map(
                (item) =>
                  item === "player" && !clip ? null : (
                    <button
                      key={item}
                      disabled={s.busy}
                      aria-pressed={item === view}
                      className={
                        BUTTON +
                        " min-h-control capitalize " +
                        (item === view
                          ? "text-ember underline underline-offset-8"
                          : "text-muted")
                      }
                      onClick={(e) => {
                        e.currentTarget
                          .closest('[role="dialog"]')
                          ?.scrollTo(0, 0);
                        setTab(item);
                      }}
                    >
                      {item}
                    </button>
                  ),
              )}
            </nav>
            <Dialog.Title className="font-display text-2xl font-semibold">
              Studio
            </Dialog.Title>
            {render.isPending && (
              <button className={BUTTON} onClick={close}>
                Run in background
              </button>
            )}
            {render.isPending && <Load />}
          </header>
          {s.session.error && <p role="alert">{s.session.error}</p>}
          <Dialog.Description className="sr-only">
            Generate music and sound effects on this device.
          </Dialog.Description>
          {view === "timeline" ? (
            <div className="mx-auto w-full max-w-4xl p-5">
              <Timeline s={s} />
            </div>
          ) : (
            <div className="mx-auto grid w-full max-w-6xl items-start gap-8 p-5 md:grid-cols-[minmax(0,1.15fr)_minmax(20rem,1fr)] md:p-8 lg:gap-16 lg:p-12">
              <div className="min-w-0">
                {analyze.isPending && (
                  <p role="status" className="mb-2 text-sm text-muted">
                    Listening on this Mac…
                  </p>
                )}
                {analyze.error && (
                  <p role="alert" className="mb-2 text-sm text-danger">
                    {String(analyze.error)}
                  </p>
                )}
                {view === "history" && historyCount > 0 && (
                  <p className="mb-3 text-caption text-muted">
                    Drag a take to chat or use the chat icon.
                  </p>
                )}
                {view === "history" ? (
                  <History
                    send={send}
                    listening={analyze.isPending}
                    studio={s}
                    close={() => setTab("player")}
                  />
                ) : view === "player" && clip ? (
                  <>
                    <Player key={clip.url} clip={clip} studio={s} />
                    <Mixer key={clip.id} clip={clip} studio={s} />
                    <Playlist s={s} />
                    <button
                      className={BUTTON + " min-h-control text-ember"}
                      disabled={s.busy || analyze.isPending}
                      onClick={() => send(clip)}
                    >
                      <AudioLines size={16} />
                      Send to chat
                    </button>
                  </>
                ) : (
                  <>
                    <div className="mb-5 flex items-center gap-3">
                      <img src="/keeper.png" alt="" className="size-12" />
                      <h2 className="font-display text-3xl font-semibold">
                        What do you hear?
                      </h2>
                    </div>
                    <p className="mb-4 text-sm text-muted">
                      Choose a scene to load its model, prompt, duration and
                      seed.
                    </p>
                    {groups.map((group) => (
                      <section key={group} className="mb-3">
                        <h3 className="mb-1 text-caption text-muted">
                          {group}
                        </h3>
                        {scenes
                          .filter((scene) => scene.group === group)
                          .map((scene) => (
                            <button
                              key={scene.name}
                              className={
                                ROW + " text-left border-t border-line"
                              }
                              disabled={s.busy}
                              onClick={() => s.example(scene)}
                            >
                              {scene.kind === "music" ? (
                                <Music2 size={19} className="text-ember" />
                              ) : scene.group === "Game effects" ? (
                                <Zap size={18} className="text-lilac" />
                              ) : (
                                <AudioLines size={19} className="text-lilac" />
                              )}
                              <span className="flex-1">{scene.name}</span>
                              <span className="text-caption text-muted">
                                {scene.seconds} s
                              </span>
                              <ArrowUpRight size={15} className="text-muted" />
                            </button>
                          ))}
                      </section>
                    ))}
                  </>
                )}
              </div>
              <form
                className="min-w-0 text-sm"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    available &&
                    status.data?.runtime &&
                    !missing &&
                    !s.improve.data
                  ) {
                    setTab("player");
                    s.generate();
                  }
                }}
              >
                <fieldset
                  className="min-w-0 space-y-4"
                  disabled={s.busy || analyze.isPending || available === false}
                >
                  <label className="block">
                    Audio model
                    <select
                      className={LABELED_FIELD}
                      value={kind}
                      onChange={(e) => {
                        s.improve.reset();
                        s.setKind(e.target.value as Kind);
                        install.reset();
                        render.reset();
                      }}
                    >
                      <option value="music">
                        Stable Audio 3 · Small-Music
                      </option>
                      <option value="sfx">Stable Audio 3 · Small-SFX</option>
                    </select>
                  </label>
                  <label className="block">
                    Prompt
                    <textarea
                      className={LABELED_FIELD + " resize-y"}
                      rows={3}
                      maxLength={1000}
                      value={s.prompt}
                      onChange={(e) => s.setPrompt(e.target.value)}
                      placeholder={
                        kind === "music"
                          ? "Describe the instruments, mood and tempo…"
                          : "Describe the sound, setting and distance…"
                      }
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label>
                      Seconds
                      <input
                        className={LABELED_FIELD}
                        inputMode="numeric"
                        value={s.duration}
                        aria-invalid={!s.validDuration}
                        onChange={(e) => {
                          s.improve.reset();
                          s.setDuration(e.target.value.trim());
                        }}
                      />
                    </label>
                    <label>
                      Seed
                      <input
                        className={LABELED_FIELD}
                        inputMode="numeric"
                        value={s.seed}
                        placeholder="Random"
                        aria-invalid={!s.validSeed}
                        onChange={(e) => s.setSeed(e.target.value.trim())}
                      />
                    </label>
                  </div>
                </fieldset>
                {writer && available && (
                  <div className="mt-3">
                    <div className="flex items-center gap-3">
                      <select
                        aria-label="Prompt writer"
                        className={FIELD + " min-w-0 flex-1"}
                        disabled={s.busy}
                        value={writer.id}
                        onChange={(e) => {
                          chooseWriter(e.target.value);
                          s.improve.reset();
                        }}
                      >
                        {writers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {label(m.name)}
                          </option>
                        ))}
                      </select>
                      {s.improve.isPending ? (
                        <button
                          type="button"
                          className={BUTTON + " text-ember min-h-control"}
                          onClick={() => void s.cancel()}
                        >
                          <Square size={14} />
                          Stop improving
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            s.busy || !s.prompt.trim() || !s.validDuration
                          }
                          className={BUTTON + " text-ember min-h-control"}
                          onClick={() => s.improve.mutate(writer)}
                        >
                          <WandSparkles size={16} />
                          Improve prompt
                        </button>
                      )}
                    </div>
                    {s.improve.error && (
                      <p role="alert" className="mt-2 text-danger">
                        {String(s.improve.error)}
                      </p>
                    )}
                    {s.improve.data && (
                      <div className="mt-3 border-l-2 border-ember pl-3">
                        <p className="wrap-anywhere">{s.improve.data}</p>
                        <div className="flex gap-4">
                          <button
                            type="button"
                            className={BUTTON + " min-h-control text-ember"}
                            onClick={() => s.setPrompt(s.improve.data!)}
                          >
                            Use suggestion
                          </button>
                          <button
                            type="button"
                            className={BUTTON + " min-h-control text-muted"}
                            onClick={() => s.improve.reset()}
                          >
                            Keep original
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <div className="mt-4">
                  <details className="mb-3 text-sm">
                    <summary className="cursor-pointer text-ember">
                      Batch and saved settings
                    </summary>
                    <fieldset disabled={s.busy} className="mt-2 space-y-2">
                      <label className="block">
                        Takes with consecutive seeds
                        <select
                          className={LABELED_FIELD}
                          value={s.count}
                          onChange={(e) => s.batch(+e.target.value)}
                        >
                          {[1, 2, 3, 4].map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className={BUTTON}
                        disabled={
                          !s.prompt.trim() || !s.validDuration || !s.validSeed
                        }
                        onClick={s.saveTemplate}
                      >
                        Save audio settings
                      </button>
                      {s.saved.map((t, i) => (
                        <div key={i} className="flex gap-2">
                          <button
                            type="button"
                            className={BUTTON + " min-w-0"}
                            onClick={() => s.useTemplate(t)}
                          >
                            <span className="truncate">{t.prompt}</span>
                          </button>
                          <button
                            type="button"
                            className={BUTTON}
                            onClick={() => s.removeTemplate(i)}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </fieldset>
                  </details>
                  {s.render.isPending && s.count > 1 && (
                    <p>
                      Take {s.position} of {s.count}
                    </p>
                  )}
                  {!s.validDuration && (
                    <p className="mb-2 text-danger">
                      Choose 1 to 120 whole seconds.
                    </p>
                  )}
                  {!s.validSeed && (
                    <p className="mb-2 text-danger">
                      Use a whole number from 0 to 2147483647.
                    </p>
                  )}
                  {status.isPending ? (
                    <p role="status">Checking audio models…</p>
                  ) : status.isError ? (
                    <button
                      type="button"
                      className={ROW}
                      onClick={() => void status.refetch()}
                    >
                      Check again
                    </button>
                  ) : !available ? (
                    <p>Studio currently requires a Mac with Apple silicon.</p>
                  ) : install.isPending ? (
                    <p role="status">
                      Installing Studio and the selected model. Keep Ashkeeper
                      open.
                    </p>
                  ) : !status.data.runtime || missing > 0 ? (
                    <>
                      <button
                        type="button"
                        className={ACTION + " w-full"}
                        onClick={() => install.mutate(kind)}
                      >
                        <Download size={16} />
                        Install {kind === "music" ? "Small-Music" : "Small-SFX"}
                        {missing > 0 ? " · " + size(missing) : ""}
                      </button>
                      <p className="mt-2 text-caption text-muted">
                        Model weights come from Stability AI on Hugging Face.{" "}
                        {!status.data.runtime &&
                          "Use Settings → Setup to get Python automatically. Studio downloads code from GitHub and PyPI."}
                      </p>
                    </>
                  ) : render.isPending ? (
                    <>
                      <Hearth compact activity="music" />
                      <button
                        type="button"
                        className={ACTION + " w-full"}
                        onClick={() => void s.cancel()}
                      >
                        <Square size={15} />
                        Stop generating
                      </button>
                    </>
                  ) : (
                    <button
                      className={ACTION + " w-full"}
                      type="submit"
                      disabled={
                        !s.validDuration ||
                        !s.validSeed ||
                        !!s.improve.data ||
                        !s.prompt.trim() ||
                        s.busy
                      }
                    >
                      <WandSparkles size={16} />
                      {clip ? "Generate another take" : "Generate audio"}
                    </button>
                  )}
                  {available && !missing && !install.isPending && (
                    <p className="mt-2 text-caption text-muted">
                      {render.isPending
                        ? "Generating on this device…"
                        : render.data === false
                          ? "Generation stopped."
                          : "Stereo WAV · 44.1 kHz · Up to 2 minutes"}
                    </p>
                  )}
                  {Boolean(error) && (
                    <p role="alert" className="mt-2 text-danger">
                      {String(error)}
                    </p>
                  )}
                </div>
              </form>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
