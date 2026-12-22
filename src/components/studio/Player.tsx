import SongTools from "./SongTools";
import { Favourite } from "../shared/HistoryControls";
import { useRef, useState } from "react";
import { Download, Pause, Play, Repeat2, RotateCcw } from "lucide-react";
import { ACTION, ICON, ROW } from "../../lib/constants/styles";
import type { Clip, StudioState } from "../../lib/queries/useStudio";

function clock(t: number) {
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}

export default function Player({
  clip,
  studio,
}: {
  clip: Clip;
  studio: StudioState;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [loop, setLoop] = useState(false);
  const [error, setError] = useState(false);
  function seek(t: number) {
    if (ref.current) ref.current.currentTime = t;
    setTime(t);
  }
  function toggle() {
    const audio = ref.current;
    if (!audio) return;
    if (!audio.paused) audio.pause();
    else {
      setError(false);
      void audio.play().catch((reason) => {
        // Pausing before the first frame interrupts a pending play request.
        if (reason?.name !== "AbortError" || !audio.paused) setError(true);
      });
    }
  }
  return (
    <section aria-label="Audio preview" className="min-w-0">
      <audio
        ref={ref}
        src={clip.url}
        loop={loop}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setError(true)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
      />
      <div className="flex items-center justify-between gap-2 text-caption text-muted">
        <span>
          {clip.kind === "music" ? "Small-Music" : "Small-SFX"} · {clip.seconds}{" "}
          s
        </span>
        <span>Generated in {clip.elapsed.toFixed(1)} s</span>
      </div>
      <p
        className="mt-2 text-base wrap-anywhere line-clamp-3"
        title={clip.prompt}
      >
        {clip.prompt}
      </p>
      <div className="relative my-4 flex h-28 items-center gap-px overflow-hidden focus-within:ring-2 focus-within:ring-ember rounded-xl border border-edge bg-sidebar px-1 md:h-44">
        {clip.peaks.map((v, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={
              i / clip.peaks.length < time / clip.seconds
                ? "flex-1 bg-ember"
                : "flex-1 bg-lilac"
            }
            style={{ height: Math.max(1, 94 * v) + "%" }}
          />
        ))}
        <input
          aria-label="Playback position"
          className="absolute inset-0 w-full cursor-pointer opacity-0"
          type="range"
          min="0"
          max={clip.seconds}
          step="0.05"
          value={time}
          onChange={(e) => seek(+e.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        <button
          className={ACTION}
          aria-label={playing ? "Pause" : "Play"}
          onClick={toggle}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button
          className={ICON}
          title="Return to start"
          aria-label="Return to start"
          onClick={() => seek(0)}
        >
          <RotateCcw size={17} />
        </button>
        <button
          className={ICON + (loop ? " text-ember! bg-hover" : "")}
          aria-pressed={loop}
          title="Loop"
          aria-label="Loop"
          onClick={() => setLoop(!loop)}
        >
          <Repeat2 size={19} />
        </button>
        <Favourite
          settings={studio.settings}
          id={clip.id}
          disabled={studio.busy}
        />
        <span className="ml-auto text-caption tabular-nums text-muted">
          {clock(time)} / {clock(clip.seconds)}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          Playback failed. You can still save the WAV.
        </p>
      )}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
        <button
          className={ROW + " w-auto! text-muted!"}
          disabled={studio.busy}
          title="Reuse seed"
          onClick={() => studio.setSeed(String(clip.seed))}
        >
          Seed {clip.seed}
        </button>
        <button
          className={ROW + " w-auto! text-ember!"}
          disabled={studio.busy}
          onClick={() => studio.save.mutate()}
        >
          <Download size={16} />
          Save WAV
        </button>
      </div>
      <p role="status" className="text-caption text-muted">
        {studio.save.data
          ? "WAV saved."
          : studio.settings.has(clip.id)
            ? "Saved in Favourites."
            : "Saved in History. Star this take to keep it."}
      </p>
      {clip.kind === "music" && clip.seconds <= 120 && (
        <SongTools key={clip.id} song={clip} disabled={studio.busy} />
      )}
    </section>
  );
}
