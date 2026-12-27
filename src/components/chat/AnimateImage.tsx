import { useEffect, useRef, useState } from "react";
import { BUTTON } from "../../lib/constants/styles";
import {
  weather,
  videoSize,
  paintWeather,
  loopMs,
  fps,
  type Weather,
} from "../../lib/utils/weatherAnimation";
import Sheet from "../shared/Sheet";

export default function AnimateImage({
  image,
  close,
}: {
  image: HTMLCanvasElement;
  close: () => void;
}) {
  const [effect, setEffect] = useState<Weather>("Snow");
  const [playing, play] = useState(false);
  const [screen, setScreen] = useState<HTMLCanvasElement | null>(null);
  const [width, height] = videoSize(image.width, image.height);
  const time = useRef(0);
  useEffect(() => {
    if (!screen) return;
    const paint = paintWeather(screen, image, effect);
    paint(time.current);
    if (!playing) return;
    const start = performance.now() - time.current;
    const timer = window.setInterval(() => {
      time.current = (performance.now() - start) % loopMs;
      paint(time.current);
    }, 1000 / fps);
    function pause() {
      if (document.hidden) play(false);
    }
    document.addEventListener("visibilitychange", pause);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [screen, playing, effect, image]);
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
      <div
        role="group"
        aria-label="Animation effect"
        className="mt-3 flex flex-wrap items-center gap-x-4"
      >
        {weather.map((name) => (
          <button
            type="button"
            className={button}
            key={name}
            onClick={() => setEffect(name)}
            aria-pressed={name === effect}
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          className={BUTTON + " ml-auto min-h-control text-ember"}
          onClick={() => play(!playing)}
        >
          {playing ? "Pause animation" : "Play animation"}
        </button>
      </div>
    </Sheet>
  );
}
