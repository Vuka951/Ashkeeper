import { invoke } from "@tauri-apps/api/core";
import { videoFormat, renderVideo } from "../../lib/utils/weatherVideo";
import { useMemo, useEffect, useRef, useState } from "react";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import {
  weather,
  videoSize,
  paintWeather,
  loopMs,
  fps,
  type Weather,
  type WeatherScope,
  type Wind,
  type Density,
} from "../../lib/utils/weatherAnimation";
import Sheet from "../shared/Sheet";

const frameMs = 1000 / fps;
const frameCount = loopMs / frameMs;

export default function AnimateImage({
  image,
  mask,
  close,
}: {
  image: HTMLCanvasElement;
  mask?: HTMLCanvasElement;
  close: () => void;
}) {
  const [scope, setScope] = useState<WeatherScope>("Everywhere");
  const [direction, wind] = useState<Wind>(-1);
  const [density, amount] = useState<Density>("Normal");
  const options = useMemo(
    () => ({ mask, scope, direction, density }),
    [mask, scope, direction, density],
  );
  const [effect, setEffect] = useState<Weather>("Snow");
  const [frame, setFrame] = useState(0);
  const [playing, play] = useState(false);
  const [format] = useState(videoFormat);
  const [status, setStatus] = useState("");
  const [stage, setStage] = useState<"render" | "save">();
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  function pausePreview() {
    setFrame(Math.floor(time.current / frameMs));
    play(false);
  }
  async function save(
    launch: boolean,
    kind: "video" | "frame" | "animation" = "video",
  ) {
    if (job.current || !screen) return;
    const controller = (job.current = new AbortController());
    pausePreview();
    setStage("render");
    setStatus(
      kind === "video"
        ? "Encoding silent video locally…"
        : kind === "frame"
          ? "Preparing still frame…"
          : "Encoding animated PNG locally…",
    );
    try {
      const data =
        kind === "frame"
          ? { kind: "png", data: screen.toDataURL("image/png").split(",")[1] }
          : kind === "animation"
            ? await (
                await import("../../lib/utils/weatherPng")
              ).renderAnimatedPNG(image, effect, controller.signal, options)
            : await renderVideo(image, effect, controller.signal, options);
      if (!data.data) throw Error("No rendered frame available.");
      controller.signal.throwIfAborted();
      setStage("save");
      setStatus("Choose a destination…");
      const saved = await invoke<boolean>("export_media", { ...data, launch });
      setStatus(
        saved
          ? kind === "video"
            ? "Video saved."
            : kind === "frame"
              ? "Frame saved."
              : "Animated PNG saved."
          : "Save cancelled.",
      );
    } catch (error) {
      setStatus(
        controller.signal.aborted
          ? "Export stopped."
          : "Could not export " + kind + ". " + String(error),
      );
    } finally {
      job.current = null;
      setStage(undefined);
    }
  }
  const [screen, setScreen] = useState<HTMLCanvasElement | null>(null);
  const [width, height] = videoSize(image.width, image.height);
  const time = useRef(0);
  useEffect(() => {
    if (!screen) return;
    const paint = paintWeather(screen, image, effect, options);
    if (!playing) time.current = frame * frameMs;
    paint(time.current);
    if (!playing) return;
    const start = performance.now() - time.current;
    const timer = window.setInterval(() => {
      time.current =
        Math.floor(((performance.now() - start) % loopMs) / frameMs) * frameMs;
      paint(time.current);
    }, 1000 / fps);
    function pause() {
      if (document.hidden) pausePreview();
    }
    document.addEventListener("visibilitychange", pause);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [screen, playing, effect, image, options, frame]);
  const button =
    BUTTON + " min-h-control text-muted hover:text-ink aria-pressed:text-ember";
  return (
    <Sheet
      wide
      title="Animate image"
      description={
        "Local weather loop · " +
        width +
        " × " +
        height +
        " · 4 seconds. The image stays unchanged."
      }
      close={close}
    >
      <canvas
        ref={setScreen}
        aria-label={effect + " preview"}
        width={width}
        height={height}
        className="block mx-auto max-w-full max-h-[50dvh] rounded-lg"
      />
      <details className="text-sm mt-2">
        <summary className="cursor-pointer text-ember">
          Wind and density
        </summary>
        <div role="group" aria-label="Wind" className="flex flex-wrap gap-x-3">
          {([-1, 0, 1] as const).map((x) => (
            <button
              type="button"
              className={button}
              key={x}
              disabled={!!stage}
              aria-pressed={x === direction}
              onClick={() => {
                setStatus("");
                wind(x);
              }}
            >
              {x === 0 ? "Calm" : x < 0 ? "Drift left" : "Drift right"}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label="Particle density"
          className="flex flex-wrap gap-x-3"
        >
          {(["Sparse", "Normal", "Dense"] as const).map((name) => (
            <button
              type="button"
              className={button}
              key={name}
              disabled={!!stage}
              aria-pressed={density === name}
              onClick={() => {
                setStatus("");
                amount(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </details>
      {mask && (
        <div
          role="group"
          aria-label="Animate region"
          className="flex flex-wrap gap-x-3"
        >
          {(
            ["Everywhere", "Inside selection", "Outside selection"] as const
          ).map((name) => (
            <button
              type="button"
              className={button}
              key={name}
              disabled={!!stage}
              aria-pressed={scope === name}
              onClick={() => {
                setStatus("");
                setScope(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div
        role="group"
        aria-label="Animation effect"
        className="mt-3 flex flex-wrap items-center gap-x-4"
      >
        {weather.map((name) => (
          <button
            type="button"
            className={button}
            disabled={!!stage}
            key={name}
            onClick={() => {
              setStatus("");
              setEffect(name);
            }}
            aria-pressed={name === effect}
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          className={BUTTON + " ml-auto min-h-control text-ember"}
          disabled={!!stage}
          onClick={() => (playing ? pausePreview() : play(true))}
        >
          {playing ? "Pause animation" : "Play animation"}
        </button>
        {stage === "render" ? (
          <button
            type="button"
            className={ACTION}
            onClick={() => job.current?.abort()}
          >
            Stop export
          </button>
        ) : format ? (
          <>
            <button
              type="button"
              className={ACTION}
              disabled={!!stage}
              onClick={() => save(false)}
            >
              Save {format.kind.toUpperCase()}
            </button>
            <button
              type="button"
              className={button}
              disabled={!!stage}
              onClick={() => save(true)}
              title="Open the saved clip in your default video player"
            >
              Save and open locally
            </button>
          </>
        ) : (
          <span className="text-sm text-muted">
            Preview only for video. Animated PNG and still frames are available.
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-x-3 items-center">
        <button
          type="button"
          className={button}
          disabled={!screen || !!stage}
          onClick={() => save(false, "animation")}
        >
          Save animated PNG
        </button>
        <span className="text-muted text-sm">
          8 fps · up to 288 px. Some viewers show the first frame only.
        </span>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-ember">
          Inspect and save a frame
        </summary>
        <div className="flex flex-wrap gap-x-3 items-center">
          <span aria-live="polite">
            {playing
              ? "Pause to inspect frames."
              : "Frame " + (frame + 1) + " of " + frameCount}
          </span>
          {([-1, 0, 1] as const).map((step) => (
            <button
              type="button"
              className={button}
              key={step}
              disabled={playing || !!stage}
              onClick={() => {
                setStatus("");
                setFrame(
                  step === 0 ? 0 : (frame + step + frameCount) % frameCount,
                );
              }}
            >
              {step === 0
                ? "First frame"
                : step < 0
                  ? "Previous frame"
                  : "Next frame"}
            </button>
          ))}
          <button
            type="button"
            className={button}
            disabled={playing || !!stage || !screen}
            onClick={() => save(false, "frame")}
          >
            Save frame PNG
          </button>
        </div>
      </details>
      {status && (
        <p role="status" className="mt-2 text-sm text-muted">
          {status}
        </p>
      )}
    </Sheet>
  );
}
