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
const period = 20 * 60 * 1000;
function daylight(now: Date) {
  const h = now.getHours();
  return h === 6 || h === 18 ? "twilight" : h >= 7 && h < 19 ? "day" : "night";
}

function mediaPlaying() {
  return (
    !!document.querySelector('[data-scene-playing="true"]') ||
    Array.from(document.querySelectorAll("audio,video")).some(
      (el) =>
        el instanceof HTMLMediaElement && !el.paused && !el.ended && !el.muted,
    )
  );
}

export function useCampWeather(enabled: boolean, pause: boolean) {
  const [light, setLight] = useState(() => read("light", lighting));
  const [sound, setSound] = useState(() => read("sound", sounds));
  const [sky, setSky] = useState(
    () =>
      localStorage.getItem("camp.sky") ??
      (localStorage.getItem("camp.rain") === "on" ? "rain" : "clear"),
  );
  // One wake-up at the next weather or local lighting change, none while hidden.
  const [now, advance] = useState(() => new Date());
  const rotating = sky === "changing";
  useEffect(() => {
    if (!enabled || (!rotating && light !== "auto")) return;
    let next: number;
    function sync() {
      window.clearTimeout(next);
      if (document.hidden) return;
      const date = new Date();
      advance(date);
      const hour = new Date(date);
      hour.setMinutes(60, 0, 0);
      next = window.setTimeout(
        sync,
        Math.min(
          light === "auto" ? hour.getTime() - date.getTime() : Infinity,
          rotating ? period - (date.getTime() % period) : Infinity,
        ),
      );
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearTimeout(next);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled, rotating, light]);
  const sun = daylight(now);
  const interval = Math.floor(now.getTime() / period);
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
  const [hidden, hide] = useState(document.hidden);
  const [media, playing] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      hide(document.hidden);
      check();
    };
    const check = () =>
      playing(sound !== "off" && !document.hidden && mediaPlaying());
    const signals =
      sound === "off"
        ? []
        : [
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
    return () => {
      document.removeEventListener("visibilitychange", sync);
      for (const name of signals)
        document.removeEventListener(name, check, true);
    };
  }, [enabled, sound]);
  useEffect(() => {
    // Removed players may never emit "ended".
    if (!enabled || hidden || !media || sound === "off") return;
    const id = window.setInterval(() => {
      if (!mediaPlaying()) playing(false);
    }, 1000);
    return () => clearInterval(id);
  }, [enabled, hidden, media, sound]);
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

export const ClearSky = memo(function ClearSky({ day }: { day: boolean }) {
  return day ? (
    <svg
      aria-hidden="true"
      focusable="false"
      className="camp-flock"
      viewBox="0 0 94 46"
      fill="#282541"
    >
      <path d="M1 22Q14 17 20 24Q22 15 38 12Q24 20 21 29Q15 23 1 22M42 8Q53 7 58 13Q63 5 75 4Q64 9 59 17Q54 11 42 8M56 35Q68 30 75 37Q79 28 93 26Q79 32 76 42Q68 36 56 35" />
    </svg>
  ) : (
    <svg
      aria-hidden="true"
      focusable="false"
      className="camp-meteor"
      viewBox="0 0 114 66"
      fill="#ffe5ab"
    >
      <path d="M3 3L105 56L103 60Z" opacity=".6" />
      <path d="M104 48Q105 57 113 58Q105 59 104 66Q103 59 95 58Q103 56 104 48" />
    </svg>
  );
});
