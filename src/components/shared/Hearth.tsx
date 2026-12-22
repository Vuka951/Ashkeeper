import { memo, useId } from "react";
export type Activity =
  "rest" | "think" | "draw" | "map" | "music" | "write" | "listen" | "speak";
const stars = [
  [54, 93],
  [121, 36],
  [190, 53],
  [362, 32],
  [432, 74],
  [505, 35],
  [546, 78],
  [618, 64],
  [521, 119],
  [136, 108],
  [390, 87],
  [254, 22],
];

// All paths are local. Only the active task gets an animated scene.
export default memo(function Hearth({
  activity = "rest",
  compact = false,
}: {
  activity?: Activity;
  compact?: boolean;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const fill = (part: string) => "url(#" + id + part + ")";
  const art = activity === "draw" || activity === "map" || activity === "write";
  const song = activity === "music";
  return (
    <svg
      viewBox={compact ? "186 10 290 207" : "0 0 680 245"}
      aria-hidden="true"
      focusable="false"
      className={compact ? "hearth hearth-small" : "hearth"}
      data-activity={activity}
    >
      <defs>
        <radialGradient id={id + "haze"}>
          <stop stopColor="#854876" stopOpacity=".55" />
          <stop offset="1" stopColor="#614173" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id + "light"}>
          <stop stopColor="#fff5a0" />
          <stop offset=".25" stopColor="#ffba40" />
          <stop offset=".62" stopColor="#ff6d28" stopOpacity=".35" />
          <stop offset="1" stopColor="#ff6d28" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "hood"} x2=".28" y2="1">
          <stop stopColor="#be8edc" />
          <stop offset=".2" stopColor="#795098" />
          <stop offset=".67" stopColor="#472859" />
          <stop offset=".9" stopColor="#843e5b" />
          <stop offset="1" stopColor="#ff974b" />
        </linearGradient>
        <linearGradient id={id + "rim"} x2="0" y2="1">
          <stop stopColor="#542850" />
          <stop offset="1" stopColor="#ffb356" />
        </linearGradient>
        <radialGradient id={id + "face"} cx=".65" cy="1" r=".75">
          <stop stopColor="#c45228" />
          <stop offset=".5" stopColor="#4a1b29" />
          <stop offset="1" stopColor="#190f23" />
        </radialGradient>
        <linearGradient id={id + "robe"}>
          <stop stopColor="#563367" />
          <stop offset=".38" stopColor="#261937" />
          <stop offset=".76" stopColor="#48223c" />
          <stop offset="1" stopColor="#da6c3e" />
        </linearGradient>
        <linearGradient id={id + "fire"} x2="0" y2="1">
          <stop stopColor="#f95330" />
          <stop offset=".58" stopColor="#ff9824" />
          <stop offset="1" stopColor="#fffba4" />
        </linearGradient>
        <linearGradient id={id + "wood"} x2="0" y2="1">
          <stop stopColor="#b66341" />
          <stop offset=".45" stopColor="#693345" />
          <stop offset="1" stopColor="#321f31" />
        </linearGradient>
        <linearGradient id={id + "fade"}>
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".26" stopColor="white" />
          <stop offset=".74" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id={id + "edge"}>
          <rect width="680" height="245" fill={fill("fade")} />
        </mask>
        <path
          id={id + "pine"}
          d="M0 0L-8 22L-4 21L-15 39L-8 37L-21 56L-12 54L-27 78L-3 72V90H3V72L27 78L12 54L21 56L8 37L15 39L4 21L8 22Z"
        />
      </defs>
      {!compact && (
        <g mask={fill("edge")}>
          <ellipse cx="339" cy="135" rx="322" ry="118" fill={fill("haze")} />
          <path
            fill="#695074"
            opacity=".33"
            d="M0 177L109 129L126 132L199 73L259 136L354 130L447 82L478 105L516 71L602 142L680 133V206H0Z"
          />
          <path
            fill="#422e50"
            opacity=".85"
            d="M0 140Q90 123 210 172T466 141Q547 107 680 144V213H0Z"
          />
          {Array.from({ length: 26 }, (_, i) => (
            <use
              key={i}
              href={"#" + id + "pine"}
              transform={
                "translate(" +
                i * 27 +
                " " +
                (102 + Math.sin(i * 3) * 25) +
                ") scale(.94 1.22)"
              }
              fill="#261b36"
              opacity=".68"
            />
          ))}
          <path
            d="M0 178Q164 153 312 183Q523 170 680 165V215Q327 237 0 212Z"
            fill="#171421"
          />
          {[55, 100, 152, 188, 481, 523, 581, 638].map((x, i) => (
            <use
              key={x}
              href={"#" + id + "pine"}
              fill="#171421"
              transform={
                "translate(" +
                x +
                " 193) scale(" +
                (i % 2 ? 0.97 : 1.04) +
                " " +
                [2, 1.55, 1.9, 1.2, 1, 1.52, 2.1, 1.85][i] +
                ") translate(0 -89)"
              }
            />
          ))}
          {stars.map(([x, y], i) => (
            <path
              key={x}
              className="twinkle"
              style={{ animationDelay: -i * 0.61 + "s" }}
              fill="#ffe1a3"
              transform={
                "translate(" +
                x +
                " " +
                y +
                ") scale(" +
                (i % 3 ? 0.48 : 0.98) +
                ")"
              }
              d="M0-5L1 0L4 1L1 2L0 6L-1 2L-4 1L-1 0Z"
            />
          ))}
          <path d="M454 21a16 16 0 1 0 13 24q-20 1-13-24" fill="#ffd992" />
          <ellipse cx="361" cy="200" rx="205" ry="20" fill="#4a2835" />
          <ellipse
            cx="371"
            cy="199"
            rx="129"
            ry="13"
            fill="#c55a37"
            opacity=".38"
          />
        </g>
      )}
      <ellipse cx="311" cy="203" rx="126" ry="9" fill="#160e1e" opacity=".8" />
      <g fill={fill("wood")} stroke="#201225" strokeWidth="3">
        <path d="M217 158l87-4 4 41-91 4q-16-18 0-41" />
        <ellipse cx="217" cy="178" rx="13" ry="21" />
        <ellipse
          cx="217"
          cy="178"
          rx="7"
          ry="13"
          fill="none"
          stroke="#432034"
        />
      </g>
      <path
        fill={fill("robe")}
        stroke="#8e517b"
        strokeWidth="2"
        d="M272 111Q245 125 233 165L223 178Q242 196 292 181L322 191L339 159L325 116Z"
      />
      <path
        d="M245 154q4-18 16-23l-9 29 18-11-8 25-27 1Z"
        fill="#9d5a92"
        opacity=".42"
      />
      {[0, 1].map((i) => (
        <g
          key={i}
          transform={"translate(" + (281 + i * 34) + " 167) rotate(-12)"}
        >
          <path
            d="M0 0h24v21q24 2 13 16H2Q-4 25 0 0"
            fill="#25182e"
            stroke="#a45745"
            strokeWidth="2"
          />
          <path d="M0 18h23" stroke="#c57a52" strokeWidth="4" />
        </g>
      ))}
      <g className="keeper-head">
        <path
          fill={fill("hood")}
          stroke="#bb7faa"
          strokeWidth="1.5"
          d="M241 111Q226 91 256 50Q270 33 279 17Q292 4 338 23Q351 32 319 45Q363 93 346 111Q320 142 267 126Z"
        />
        <path
          fill="#301a43"
          d="M319 45Q310 30 291 27Q307 26 321 36L331 30L327 42Z"
        />
        <path
          d="M244 92Q283 37 310 50Q271 47 244 92"
          fill="#ecb4ec"
          opacity=".55"
        />
        <path
          d="M249 104Q273 54 305 58Q328 60 344 101Q339 126 302 128Q264 126 249 104Z"
          fill={fill("face")}
          stroke={fill("rim")}
          strokeWidth="3"
        />
        <g className="keeper-eyes" fill="#ffe391">
          <ellipse cx="290" cy="93" rx="5.6" ry="10" />
          <ellipse cx="322" cy="90" rx="5" ry="9" />
          <path
            d="M301 105q6 5 11-2"
            stroke="#fbb96c"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      </g>
      <path
        d="M258 117Q296 139 331 118L324 139L293 144L262 133Z"
        fill="#9f5248"
        stroke="#ec9753"
        strokeWidth="2"
      />
      <path d="M307 125l4 7 6 1-6 3-4 7-3-7-6-2 6-2Z" fill="#ffda82" />
      {art ? (
        <g>
          <path
            d="M297 150l51-37 34 47-46 32Z"
            fill="#ae633c"
            stroke="#371d2f"
            strokeWidth="3"
          />
          <path d="M301 146l46-32 31 43-43 29Z" fill="#ffe0a2" />
          <path
            className="sketch"
            fill="none"
            strokeLinecap="round"
            strokeWidth="3"
            stroke="#89475a"
            d={
              activity === "map"
                ? "M322 152l35-22m-18 12 13 16-13 9m11-8 11-8"
                : activity === "write"
                  ? "M317 144l26-19m-20 26 28-18m-21 26 25-18m-19 25 14-10"
                  : "M321 150l7-21 16 11 2-9 17 10m-29 17 20-13m-15 19 14-11"
            }
          />
          <g className="brush">
            <path
              d="M288 126L337 150"
              stroke="#422236"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path d="M330 146l8 5-11-1" fill="#df7554" />
            <path
              d="M263 132Q245 157 283 166L311 145 300 128 276 140"
              fill={fill("robe")}
            />
            <circle
              cx="306"
              cy="139"
              r="11"
              fill={fill("face")}
              stroke="#ec9350"
              strokeWidth="2"
            />
          </g>
        </g>
      ) : song ? (
        <g>
          <path d="M313 162L365 114" stroke="#7b3b38" strokeWidth="12" />
          <path d="M316 161L369 110" stroke="#ffce77" strokeWidth="3" />
          <path
            d="M320 135C333 126 348 137 343 153C338 171 314 191 289 174Q265 154 287 143Z"
            fill="#ec9340"
            stroke="#633146"
            strokeWidth="4"
          />
          <circle cx="320" cy="153" r="10" fill="#35162b" />
          <path d="M302 166l66-56" stroke="#ffe2a0" strokeWidth="2" />
          <circle
            className="brush"
            cx="300"
            cy="160"
            r="14"
            fill={fill("robe")}
          />
          {[0, 1, 2].map((n) => (
            <path
              key={n}
              className="notes"
              style={{ animationDelay: -n * 0.72 + "s" }}
              fill="#ffe08a"
              transform={
                "translate(" + (365 + 25 * n) + " " + (95 - n * 10) + ")"
              }
              d="M0 0v-21l14 3v6L3-16V1a6 5 0 1 1-3-1"
            />
          ))}
        </g>
      ) : (
        <g className={activity === "think" ? "ponder" : ""}>
          <path
            fill={fill("robe")}
            d="M265 130Q238 151 277 167Q305 172 312 147L300 134L277 144Z"
          />
          <path
            d="M294 137h36l-4 24h-27Z"
            fill="#b85d43"
            stroke="#ffbf6a"
            strokeWidth="2"
          />
          <path
            d="M329 140q18-1 0 14"
            stroke="#ee9c5e"
            fill="none"
            strokeWidth="4"
          />
          <ellipse
            cx="296"
            cy="150"
            rx="13"
            ry="11"
            fill={fill("face")}
            stroke="#ed8a4c"
            strokeWidth="2"
          />
          <path
            className="steam"
            d="M315 131q8-6 2-11t3-9"
            stroke="#ffeaca"
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      )}
      {activity === "think" &&
        [0, 1, 2].map((i) => (
          <circle
            key={i}
            className="twinkle"
            cx={357 + i * 14}
            cy={68 - i * 6}
            r={3 + i}
            fill="#ffcf82"
            style={{ animationDelay: i * 0.3 + "s" }}
          />
        ))}
      {(activity === "speak" || activity === "listen") &&
        [0, 1, 2, 3, 4].map((i) => (
          <rect
            key={i}
            x={356 + i * 8}
            y={80 - (i % 3) * 4}
            width="4"
            height={10 + (i % 3) * 8}
            fill="#ffce79"
            rx="2"
            className="level"
            style={{ animationDelay: i * 0.13 + "s" }}
          />
        ))}
      <g transform="translate(411 188)">
        <circle
          className="glow"
          r="102"
          cy="-23"
          fill={fill("light")}
          opacity=".44"
        />
        <g className="flames">
          <path
            d="M-32 1Q-47-17-23-54Q-20-26-12-47Q-3-64-9-85Q24-64 17-34L29-49Q48-9 24 0Z"
            fill={fill("fire")}
          />
          <path
            d="M-19-2Q-24-21-9-33Q-9-16-1-26Q9-35 6-50Q28-22 15-3Z"
            fill="#fffbb3"
          />
        </g>
        {[-1, 1].map((i) => (
          <g key={i} transform={"scale(" + i + " 1) rotate(13)"}>
            <rect
              x="-45"
              y="-2"
              width="87"
              height="14"
              rx="6"
              fill={fill("wood")}
              stroke="#2b1526"
              strokeWidth="2"
            />
            <ellipse
              cx="38"
              cy="5"
              rx="9"
              ry="8"
              fill="#d98450"
              stroke="#502136"
              strokeWidth="3"
            />
          </g>
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <circle
            className="spark"
            style={{ animationDelay: -i * 0.68 + "s" }}
            key={i}
            cx={i * 8 - 23}
            cy={-20 - (i % 2) * 14}
            r={1.5 + (i % 2)}
            fill="#ffce63"
          />
        ))}
      </g>
    </svg>
  );
});
