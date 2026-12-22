import { memo, useEffect, useState } from "react";
import {
  Sun,
  Moon,
  Clock3,
  CloudRain,
  Wind,
  Snowflake,
  VolumeX,
  Flame,
  Trees,
} from "lucide-react";
import { BUTTON } from "../../lib/constants/styles";
import { useAmbience } from "../../lib/queries/useAmbience";

const lighting = ["night", "day", "auto"] as const;
const sounds = ["off", "fire", "forest"] as const;
function read<T extends string>(key: string, values: readonly T[]) {
  return (
    values.find((v) => v === localStorage.getItem("camp." + key)) ?? values[0]
  );
}
function daylight() {
  const h = new Date().getHours();
  return h === 6 || h === 18 ? "twilight" : h >= 7 && h < 19 ? "day" : "night";
}
export function useCampWeather(enabled: boolean, pause: boolean) {
  const [light, setLight] = useState(() => read("light", lighting));
  const [sound, setSound] = useState(() => read("sound", sounds));
  const [sky, setSky] = useState(
    () =>
      localStorage.getItem("camp.sky") ??
      (localStorage.getItem("camp.rain") === "on" ? "rain" : "clear"),
  );
  // A local, shared clock keeps the same weather when the view is reopened.
  const [interval, advance] = useState(() => Math.floor(Date.now() / 1200000));
  const rotating = sky === "changing";
  useEffect(() => {
    if (!enabled || !rotating) return;
    let next: number;
    function sync() {
      window.clearTimeout(next);
      if (document.hidden) return;
      const now = Date.now();
      advance(Math.floor(now / 1200000));
      next = window.setTimeout(sync, 1200000 - (now % 1200000));
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearTimeout(next);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled, rotating]);
  const currentSky = rotating
    ? ["clear", "rain", "clear", "snow"][interval % 4]
    : sky;
  const rain = currentSky === "rain",
    snow = currentSky === "snow";
  function weather(kind: "rain" | "snow" | "changing") {
    const next = sky === kind ? "clear" : kind;
    localStorage.setItem("camp.sky", next);
    setSky(next);
  }
  const [sun, setSun] = useState(daylight);
  const [hidden, hide] = useState(document.hidden);
  const [media, playing] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      hide(document.hidden);
      setSun(daylight());
      check();
    };
    const check = () =>
      playing(
        !!document.querySelector('[data-scene-playing="true"]') ||
          Array.from(document.querySelectorAll("audio,video")).some(
            (el) =>
              el instanceof HTMLMediaElement &&
              !el.paused &&
              !el.ended &&
              !el.muted,
          ),
      );
    const signals = [
      "ashkeeper-media",
      "play",
      "pause",
      "ended",
      "volumechange",
      "emptied",
    ];
    document.addEventListener("visibilitychange", sync);
    for (const name of signals) document.addEventListener(name, check, true);
    sync();
    const id =
      light === "auto"
        ? window.setInterval(() => {
            if (!document.hidden) setSun(daylight());
          }, 60000)
        : undefined;
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", sync);
      for (const name of signals)
        document.removeEventListener(name, check, true);
    };
  }, [enabled, light]);
  useEffect(() => {
    if (media) {
      const id = window.setInterval(() => {
        if (
          !document.querySelector('[data-scene-playing="true"]') &&
          !Array.from(document.querySelectorAll("audio,video")).some(
            (el) =>
              el instanceof HTMLMediaElement &&
              !el.paused &&
              !el.ended &&
              !el.muted,
          )
        )
          playing(false);
      }, 1000);
      return () => clearInterval(id);
    }
  }, [media]);
  useEffect(() => {
    if (pause) document.dispatchEvent(new Event("ashkeeper-stop-scenes"));
  }, [pause]);
  const error = useAmbience(
    enabled ? sound : "off",
    rain,
    pause || hidden || media,
  );
  const Light = light === "auto" ? Clock3 : light === "day" ? Sun : Moon;
  const Sound = sound === "off" ? VolumeX : sound === "fire" ? Flame : Trees;
  const controls = (
    <div className="camp-settings" role="group" aria-label="Campsite">
      <button
        className={BUTTON}
        title={"Lighting · " + light + ". Cycle night, day and local time"}
        aria-label={"Lighting · " + light}
        onClick={() => {
          const next =
            lighting[(lighting.indexOf(light) + 1) % lighting.length];
          setLight(next);
          localStorage.setItem("camp.light", next);
        }}
      >
        <Light size={16} />
        <span>
          {light === "auto"
            ? "Local time"
            : light === "night"
              ? "Night"
              : "Day"}
        </span>
      </button>
      <button
        className={BUTTON}
        title={sky === "rain" ? "Clear the rain" : "Bring rain to camp"}
        aria-label="Rain"
        aria-pressed={sky === "rain"}
        onClick={() => weather("rain")}
      >
        <CloudRain size={16} />
        <span>Rain</span>
      </button>
      <button
        className={BUTTON}
        title={sky === "snow" ? "Clear the snow" : "Bring snow to camp"}
        aria-label="Snow"
        aria-pressed={sky === "snow"}
        onClick={() => weather("snow")}
      >
        <Snowflake size={16} />
        <span>Snow</span>
      </button>
      <button
        className={BUTTON}
        title="Cycle through clear skies, rain and snow every 20 minutes. Works offline."
        aria-label="Changing weather"
        aria-pressed={rotating}
        onClick={() => weather("changing")}
      >
        <Wind size={16} />
        <span>Changing</span>
      </button>
      <button
        className={BUTTON}
        title={
          "Sound · " + sound + ". Cycle silence, campfire and forest sounds"
        }
        aria-label={"Camp sounds · " + sound}
        onClick={() => {
          const next = sounds[(sounds.indexOf(sound) + 1) % sounds.length];
          setSound(next);
          localStorage.setItem("camp.sound", next);
        }}
      >
        <Sound size={16} />
        <span>
          {sound === "off" ? "Quiet" : sound === "fire" ? "Fire" : "Forest"}
        </span>
      </button>
      {error && <span role="status">{error}</span>}
    </div>
  );
  return {
    day: light === "day" || (light === "auto" && sun === "day"),
    twilight: light === "auto" && sun === "twilight",
    rain,
    snow,
    controls,
    hidden,
  };
}
const drops = Array.from(
  { length: 52 },
  (_, i) => "M" + ((i * 131) % 301) + " " + ((i * 73) % 137) + "l-3 10",
).join("");
export const Rain = memo(function Rain() {
  return (
    <div aria-hidden="true" className="camp-rain">
      <svg width="100%" height="100%">
        <defs>
          <pattern
            id="camp-drizzle"
            patternUnits="userSpaceOnUse"
            width="300"
            height="138"
          >
            <path d={drops} stroke="#c1ccf6" strokeWidth="1.1" opacity=".32" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#camp-drizzle)" />
      </svg>
    </div>
  );
});

// Tile two sizes of snow crystals in the same layer. One period of vertical
// travel loops seamlessly even while the breeze changes direction.
const flakes = Array.from({ length: 31 }, (_, i) => {
  const x = 5 + ((i * 71) % 316),
    y = 4 + ((i * 113) % 182);
  return i % 7 ? "M" + x + " " + y + "v.01" : "M" + x + " " + y + "h4m-2 -2v4";
}).join("");
export const Snow = memo(function Snow() {
  return (
    <div className="camp-snow" aria-hidden="true">
      <svg width="100%" height="100%" focusable="false">
        <defs>
          <pattern
            id="camp-flurry"
            patternUnits="userSpaceOnUse"
            width="330"
            height="192"
          >
            <path
              d={flakes}
              fill="none"
              strokeLinecap="round"
              strokeWidth="2.1"
              stroke="#fffaff"
              opacity=".76"
            />
            <path
              d="M88 34v.01M123 67v.01M73 151v.01M311 123v.01M228 28v.01M271 187v.01"
              strokeLinecap="round"
              strokeWidth="4.25"
              stroke="#e0e8ff"
              opacity=".54"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#camp-flurry)" />
      </svg>
    </div>
  );
});
