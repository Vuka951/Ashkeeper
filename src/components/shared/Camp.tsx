import { ICON } from "../../lib/constants/styles";
import type { Message } from "../../lib/types/chat";
import { ClearSky, Rain, Snow } from "./CampWeather";
import { memo, useId, useEffect, useRef, useState } from "react";
import Keeper from "./Keeper";
import Forest from "./Forest";
import type { Activity } from "./Hearth";
import "./camp.css";

const Fire = memo(function Fire() {
  const id = useId().replace(/:/g, "");
  const fill = (name: string) => "url(#" + id + name + ")";
  return (
    <div className="camp-fire" aria-hidden="true">
      <svg viewBox="0 0 480 250">
        <defs>
          <radialGradient id={id + "halo"}>
            <stop stopColor="#ffc463" stopOpacity=".75" />
            <stop offset=".34" stopColor="#ff7624" stopOpacity=".39" />
            <stop offset="1" stopColor="#ff5c00" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id + "flame"} x2="0" y2="1">
            <stop stopColor="#fa6635" />
            <stop offset=".65" stopColor="#ffac30" />
            <stop offset="1" stopColor="#ffe17e" />
          </linearGradient>
          <linearGradient id={id + "coal"} x2="0" y2="1">
            <stop stopColor="#ffd48d" />
            <stop offset=".16" stopColor="#bf6046" />
            <stop offset=".55" stopColor="#6d3640" />
            <stop offset="1" stopColor="#2b192b" />
          </linearGradient>
          <linearGradient id={id + "rock"} x2="0" y2="1">
            <stop stopColor="#ec9665" />
            <stop offset=".32" stopColor="#935357" />
            <stop offset="1" stopColor="#39263e" />
          </linearGradient>
        </defs>
        <ellipse
          cx="240"
          cy="210"
          rx="183"
          ry="33"
          fill="#180f22"
          opacity=".66"
        />
        <ellipse cx="240" cy="195" rx="240" ry="65" fill={fill("halo")} />
        <ellipse cx="240" cy="206" rx="109" ry="17" fill="#391726" />
        {Array.from({ length: 26 }, (_, i) => (
          <ellipse
            key={i}
            cx={154 + ((i * 53) % 173)}
            cy={194 + ((i * 7) % 21)}
            rx={2 + (i % 4)}
            ry="2"
            fill={i % 3 ? "#ff9055" : "#ffd57f"}
          />
        ))}
      </svg>
      <svg viewBox="0 0 480 250" className="camp-light">
        <ellipse cx="240" cy="139" rx="192" ry="132" fill={fill("halo")} />
      </svg>
      <svg viewBox="0 0 480 250" className="camp-tongue">
        <path
          d="M236 201Q179 192 192 131Q198 152 215 150C207 119 255 103 226 55C277 91 243 125 270 138Q285 130 282 106C321 164 280 201 254 201"
          fill={fill("flame")}
        />
      </svg>
      <svg viewBox="0 0 480 250" className="camp-tongue inner">
        <path
          d="M232 199C193 181 225 144 232 131Q229 153 240 157C257 142 246 119 250 104C253 125 285 148 274 176Q271 196 252 201"
          fill="#ffeb83"
        />
        <path
          d="M232 197Q214 177 239 164L238 178Q253 168 253 151Q274 181 248 199"
          fill="#fff9ce"
        />
      </svg>
      <svg viewBox="0 0 480 250">
        {[15, -14].map((angle, i) => (
          <g key={angle} transform={"rotate(" + angle + " 240 198)"}>
            <rect
              x="162"
              y="185"
              width="154"
              height="27"
              rx="12"
              fill={fill("coal")}
              stroke="#411f30"
              strokeWidth="2"
            />
            <path
              d="M196 193l25 1 4 5 19 -3m8 6 16 -1 4 -6 21 1m-83 9 21 1"
              stroke="#481f32"
              strokeWidth="3"
              fill="none"
            />
            <path
              d="M205 189l21 2m4 -1 34 1m-31 13 12 0 3 -5"
              fill="none"
              stroke="#ffb053"
              strokeWidth="2"
            />
            <g transform={"translate(" + (i ? 172 : 305) + " 199)"}>
              <ellipse
                rx="13"
                ry="14"
                fill="#d27856"
                stroke="#472638"
                strokeWidth="3"
              />
              <path
                d="M-1 0q1 6 5 0Q5 -7 -1 -7Q-12 -6 -6 6Q1 14 9 5"
                fill="none"
                stroke="#814443"
                strokeWidth="2"
              />
            </g>
          </g>
        ))}
        {[-121, -93, -62, -27, 12, 52, 87, 118].map((x, i) => (
          <g
            key={x}
            transform={
              "translate(" +
              (240 + x) +
              " " +
              (229 - Math.round((x * x) / 500)) +
              ") scale(" +
              (i % 3 === 0 ? 0.85 : 1) +
              ")"
            }
          >
            <path
              d="M-18 2L-15 -8 -4 -13 12 -10 19 0 13 7 -10 8Z"
              fill={fill("rock")}
              stroke="#392137"
              strokeWidth="2"
            />
            <path
              d="M-15 -7L-4 -12 12 -9 6 -6 -6 -4Z"
              fill="#fab579"
              opacity=".68"
            />
          </g>
        ))}
      </svg>
      {Array.from({ length: 3 }, (_, k) => (
        <svg
          viewBox="0 0 480 250"
          key={k}
          className="camp-spark"
          style={{
            animationDelay: -k * 0.71 + "s",
            animationDuration: 2 + k * 0.49 + "s",
          }}
        >
          {[k, k + 3, k + 6, k + 9, k + 12].map((i) => (
            <circle
              key={i}
              cx={196 + ((i * 37) % 88)}
              cy={120 + ((i * 11) % 48)}
              r={1 + (i % 3) * 0.6}
              fill={i % 2 ? "#ffd98b" : "#ff9b46"}
            />
          ))}
        </svg>
      ))}
    </div>
  );
});

export default memo(function Camp({
  activity,
  idle,
  reply,
  chatId,
  twilight = false,
  quiet,
  day,
  rain,
  snow = false,
  hidden,
  result,
  question,
}: {
  activity: Activity | "read";
  idle?: "asleep" | "attentive";
  reply?: Message;
  chatId?: string;
  twilight?: boolean;
  quiet: boolean;
  day: boolean;
  rain: boolean;
  snow?: boolean;
  hidden: boolean;
  result?: number;
  question?: boolean;
}) {
  const lastRest = useRef({ result, chatId });
  const pending = useRef<string | undefined>(undefined);
  const [delivered, celebrate] = useState<{
    result: number;
    chatId?: string;
  }>();
  const [greeting, greet] = useState<"owl" | "fox" | "keeper">();
  const canGreet = !quiet && !hidden && activity === "rest" && !chatId;
  const visitor = canGreet ? greeting : undefined;
  const creation = reply?.map ? "map" : reply?.media?.kind;
  useEffect(() => {
    if (!greeting) return;
    if (!canGreet) {
      greet(undefined);
      return;
    }
    const timer = setTimeout(() => greet(undefined), 2000);
    return () => clearTimeout(timer);
  }, [greeting, canGreet]);
  useEffect(() => {
    const previous = lastRest.current;
    // A reply timestamp records the start of generation. Even a long first
    // answer deserves a nod when we watched this chat being written.
    if (!hidden && (activity === "think" || activity === "write"))
      pending.current = chatId;
    const finished =
      activity === "rest" &&
      result &&
      !hidden &&
      (!previous.result || result > previous.result) &&
      (chatId === previous.chatId ||
        (!!chatId && chatId === pending.current) ||
        (!previous.chatId && Math.abs(Date.now() - result) < 5000));
    // Reopening a thread or tab is not a new performance.
    if (activity === "rest" || hidden) {
      lastRest.current = { result, chatId };
      pending.current = undefined;
    }
    if (!finished) {
      celebrate(undefined);
      return;
    }
    celebrate({ result, chatId });
    const timer = setTimeout(
      () => celebrate(undefined),
      creation ? 4100 : 2200,
    );
    return () => clearTimeout(timer);
  }, [activity, result, chatId, hidden, creation]);
  const fresh =
    !hidden &&
    activity === "rest" &&
    !!result &&
    delivered?.result === result &&
    delivered.chatId === chatId;
  const pleased = (fresh && !!creation) || !!visitor;
  const response =
    fresh && !creation && !idle ? (question ? "curious" : "nod") : idle;
  return (
    <div
      className="camp-backdrop"
      data-paused={hidden}
      data-quiet={!canGreet}
      data-twilight={twilight}
      data-presenting={fresh ? creation : undefined}
      data-visitor={visitor}
      data-rain={rain}
      data-snow={snow}
      data-day={day}
      data-pleased={pleased}
      data-activity={activity}
    >
      <Forest day={day} snow={snow} greet={greet} />
      <span className="sr-only" role="status">
        {visitor === "fox"
          ? "The fox leans into your hand."
          : visitor === "owl"
            ? "The owl nods hello."
            : visitor === "keeper"
              ? "The Keeper waves back."
              : ""}
      </span>
      {!snow && !rain && <ClearSky day={day} />}
      {twilight && <div className="camp-twilight" aria-hidden="true" />}
      {snow && <Snow />}
      {rain && <Rain />}
      <div className="camp-actor">
        <div className="camp-seat" />
        <Keeper
          activity={activity}
          idle={response}
          pleased={pleased}
          reply={fresh && creation ? reply : undefined}
          visitor={visitor}
        />
        {pleased && (!fresh || reply?.media?.check?.match !== false) && (
          <span aria-hidden="true" className="camp-heart">
            ♥
          </span>
        )}
        <Fire />
        <button
          type="button"
          className={ICON + " forest-greet camp-wave"}
          aria-label="Wave to the Keeper"
          title="Wave to the Keeper"
          onClick={() => greet("keeper")}
        >
          <span aria-hidden="true">♥</span>
        </button>
      </div>
    </div>
  );
});
