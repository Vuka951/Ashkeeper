import type { Message } from "../../lib/types/chat";
import { memo, useId } from "react";
import type { Activity } from "./Hearth";
import "./keeper.css";

const glint = "M0 -10 Q1 -1 8 0 Q1 1 0 10 Q-1 1 -8 0 Q-1 -1 0 -10";
const opening =
  "M89 164C102 129 143 84 179 82S256 124 271 164C273 179 245 213 180 214S88 179 89 164Z";
const robe =
  "M180 169C50 178 98 275 21 312Q35 338 118 331L180 343L247 331Q310 341 339 310C273 305 313 190 180 169";
const gradients = {
  wool: ["#9c75ca", "#643e8a", "#462554", "#9d4c50"],
  edge: ["#f3d9ff", "#be8cb4", "#f69b64", "#ffe68e"],
  leather: ["#994858", "#532739", "#30172c", "#7e3431"],
  copper: ["#ffdb72", "#ff9345", "#ab4133", "#582136"],
  arm: ["#69427b", "#301939", "#532645", "#a9493b"],
  hem: ["#d86442", "#742e44", "#e36d42"],
  gold: ["#fff5ba", "#ffcb58", "#ed6f2e"],
};
type Idle = "asleep" | "attentive" | "curious" | "nod";
function headPose(
  state: Activity | "read" | "fox" | "owl" | "keeper" | Idle,
  pleased: boolean,
): [number, string] {
  switch (state) {
    case "asleep":
      return [-12, "0 0"];
    case "curious":
      return [10, "7 -3"];
    case "nod":
      return [-4, "6 1"];
    case "attentive":
      return [5, "4 9"];
    case "keeper":
      return [-8, "0 0"];
    case "fox":
      return [9, "5 4"];
    case "owl":
      return [-9, "-4 -2"];
    case "think":
      return [-6, "8 -8"];
    case "listen":
      return [6, "-4 -1"];
    case "speak":
      return [-3, "5 0"];
    case "map":
    case "draw":
    case "read":
    case "write":
      return [3, "-1 10"];
    case "music":
      return [-4, "7 4"];
    default:
      return [pleased ? -3 : 0, "0 0"];
  }
}
export default memo(function Keeper({
  activity,
  idle,
  pleased,
  reply,
  visitor,
}: {
  activity: Activity | "read";
  idle?: Idle;
  pleased: boolean;
  reply?: Message;
  visitor?: "fox" | "owl" | "keeper";
}) {
  const base = useId().replace(/:/g, "");
  const fill = (
    k: keyof typeof gradients | "shadow" | "cheek" | "light" | "eye" | "face",
  ) => "url(#" + base + k + ")";
  const reading = activity === "read";
  const writing =
    reading ||
    activity === "draw" ||
    activity === "write" ||
    activity === "map";
  const think = activity === "think",
    listen = activity === "listen";
  const music = activity === "music";
  const pose =
    activity === "rest" && !pleased && !reply && !visitor ? idle : undefined;
  const asleep = pose === "asleep";
  const attentive = pose === "attentive" || pose === "curious";
  const [tilt, gaze] = headPose(visitor ?? pose ?? activity, pleased);
  const waving = visitor === "keeper";
  const gesture = listen || activity === "speak" || waving;
  const presenting = !!reply && pleased;
  const reviewing = presenting && reply?.media?.check?.match === false;
  const humming = music && !pleased;
  return (
    <svg
      viewBox="0 0 360 360"
      className="camp-keeper"
      data-activity={activity}
      data-idle={pose}
      aria-hidden="true"
      focusable="false"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        {Object.entries(gradients).map(([k, colors]) => (
          <linearGradient
            key={k}
            id={base + k}
            x1="0"
            x2={k === "wool" ? ".2" : "0"}
            y1="0"
            y2="1"
          >
            {colors.map((c, i) => (
              <stop
                key={i}
                offset={i / (colors.length - 1)}
                stopColor={
                  k === "wool" || k === "arm" ? `var(--${k}-${i}, ${c})` : c
                }
              />
            ))}
          </linearGradient>
        ))}
        <radialGradient id={base + "shadow"}>
          <stop stopColor="#0d0716" stopOpacity=".95" />
          <stop offset="1" stopColor="#10091e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={base + "face"} cx=".5" cy="1.03" r=".72">
          <stop stopColor="#c45738" />
          <stop offset=".26" stopColor="#672636" />
          <stop offset=".66" stopColor="#24102c" />
          <stop offset="1" stopColor="#120d22" />
        </radialGradient>
        <radialGradient id={base + "light"}>
          <stop stopColor="#ff8f2f" stopOpacity=".88" />
          <stop offset="1" stopColor="#ff631a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={base + "cheek"}>
          <stop stopColor="#ff7059" stopOpacity=".65" />
          <stop offset="1" stopColor="#f3464c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={base + "eye"} cx=".47" cy=".35" r=".8">
          <stop stopColor="#fffef0" />
          <stop offset=".58" stopColor="#fff0a5" />
          <stop offset="1" stopColor="#ffaa43" />
        </radialGradient>
      </defs>
      {[105, 255].map((x) => (
        <ellipse
          key={x}
          cx={x}
          cy="344"
          rx="66"
          ry="16"
          fill={fill("shadow")}
        />
      ))}
      {/* The cape pools behind the two forward facing boots. */}
      <path d={robe} fill={fill("arm")} stroke="#201328" strokeWidth="5" />
      <path
        d="M75 253Q54 319 24 312Q81 337 126 316L117 266M283 240Q293 308 337 311Q288 329 254 310Z"
        fill="var(--wool-1, #795186)"
      />
      <path
        d="M30 313Q52 337 114 319M329 314Q301 330 242 320"
        stroke={fill("gold")}
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M104 226L180 214L256 226L267 307Q240 337 179 334T94 312Z"
        fill={fill("wool")}
      />
      <path fill={fill("light")} opacity=".46" d="M100 229H260V343H100Z" />
      <path
        d="M176 246L149 330Q171 332 177 325L183 268L191 322Q207 332 225 327L209 249Z"
        fill="#421a39"
        opacity=".68"
      />
      <path
        d="M119 312Q180 329 241 312"
        fill="none"
        stroke="#fd9f64"
        strokeWidth="2"
        strokeDasharray="4 5"
      />
      <path
        d="M118 318Q180 338 241 318"
        fill="none"
        stroke={fill("gold")}
        strokeWidth="3"
      />
      {[-1, 1].map((side) => (
        <g key={side} transform={"translate(180) scale(" + side + " 1)"}>
          <path
            d="M34 306Q61 248 96 266Q129 289 84 323L50 328Z"
            fill={fill("arm")}
            stroke="#361932"
            strokeWidth="4"
          />
          <g transform="translate(78 312) rotate(25)">
            <path
              d="M-25 -14Q-39 -2 -32 20Q-11 40 14 29C34 17 26 -18 13 -27Z"
              fill={fill("leather")}
              stroke="#24132a"
              strokeWidth="4"
            />
            <path
              d="M-32 -19Q-2 -37 18 -12L21 -23Q3 -46 -32 -30Z"
              fill={fill("copper")}
              stroke="#50203a"
              strokeWidth="3"
            />
            <ellipse
              rx="25"
              ry="31"
              cx="4"
              cy="4"
              fill="#30152e"
              stroke="#ad5445"
              strokeWidth="4"
            />
            <path
              d="M-12 -7Q4 -19 20 -7M-10 4Q4 -6 19 4M-7 16Q5 10 16 15"
              stroke="#773743"
              strokeWidth="4"
              fill="none"
            />
            <path
              d="M-27 4Q-32 19 -12 30"
              stroke="#ff9e4c"
              strokeWidth="3"
              fill="none"
            />
          </g>
        </g>
      ))}
      <path
        d="M217 214Q150 225 100 302L111 300L122 313Q144 259 228 237Z"
        fill={fill("hem")}
        stroke="#7e253d"
        strokeWidth="3"
      />
      <path
        d="M92 186Q180 204 268 186L244 225Q164 259 110 223Z"
        fill={fill("hem")}
        stroke="#ff9a4c"
        strokeWidth="3"
      />
      <path d="M111 214Q174 239 241 217Q181 250 111 214" fill="#f5894c" />
      <g className="ck-turn" transform={"rotate(" + tilt + " 180 204)"}>
        <g className="ck-breathe">
          <path
            fill={fill("wool")}
            stroke={fill("edge")}
            strokeWidth="3"
            d="M68 178C47 136 89 103 110 67C137 24 131 5 187 13C228 18 287 38 290 62Q293 72 273 68L237 64C267 102 306 132 292 175C277 204 234 224 180 222C126 221 82 206 68 178Z"
          />
          <path
            d="M164 39Q211 29 241 57L275 65L237 65L251 83Q209 41 164 39Z"
            fill="var(--wool-2, #3c215b)"
          />
          <path
            d="M76 128Q136 73 148 29Q159 52 115 93Z"
            fill="#cfaff4"
            opacity=".34"
          />
          <path
            d="M257 92Q244 91 214 61Q231 88 261 107L284 126Z"
            fill="var(--wool-2, #48235f)"
          />
          <path
            d="M67 155Q117 66 180 66Q240 66 291 153Q254 101 223 97L107 149L75 174Z"
            fill="var(--wool-2, #562b64)"
          />
          <path d="M76 144Q132 63 182 68Q134 70 76 144" fill="#db91d6" />
          <path
            d="M75 170C87 116 147 67 179 69S262 101 285 166"
            stroke="#ffb778"
            opacity=".72"
            strokeWidth="2.2"
            strokeDasharray="2 7"
            fill="none"
          />
          <path
            d="M125 71Q152 27 151 22Q153 13 206 20Q155 17 153 27Q138 62 125 71"
            fill="#e1aef0"
            opacity=".58"
          />
          <path
            d={glint}
            transform="translate(145 59) scale(1.05)"
            fill="#ffdb8d"
          />
          <path
            d={glint}
            transform="translate(130 73) scale(.5)"
            fill="#ffe89b"
          />
          <circle cx="158" cy="48" r="2.5" fill="#f3c898" />
          <path d={opening} fill="none" stroke="#3b1a3b" strokeWidth="16" />
          <path
            d={opening}
            fill={fill("face")}
            stroke={fill("edge")}
            strokeWidth="7"
          />
          <path
            d="M96 148Q105 124 148 97Q119 123 106 151L96 173L93 161Z"
            fill="#10091e"
            opacity=".65"
          />
          <path
            d="M103 182Q130 207 181 208T256 182Q238 209 180 211T103 182"
            fill="#ff9e59"
            opacity=".8"
          />
          <path
            className="ck-reflection"
            fill="#ff9940"
            opacity=".36"
            d="M92 179Q179 252 269 179Q243 222 180 222Q111 219 92 179Z"
          />
          <g transform={"translate(" + gaze + ")"}>
            {(think || listen || attentive || writing || reviewing) && (
              <path
                d={
                  think
                    ? "M128 128q8 2 17 -2M204 124q9 -5 19 1"
                    : listen || attentive || reviewing
                      ? "M130 125Q140 117 150 122M207 121Q219 117 227 126"
                      : "M129 128l17 4M212 132l15 -4"
                }
                fill="none"
                stroke="#fdad6e"
                strokeWidth="3.6"
              />
            )}
            {[142, 218].map((x, i) => (
              <g key={x}>
                <ellipse
                  cx={x}
                  cy="154"
                  rx="29"
                  ry="32"
                  fill={fill("light")}
                  opacity=".38"
                />
                <ellipse
                  cx={x + (i ? 18 : -18)}
                  cy="176"
                  rx="17"
                  ry="9"
                  fill={fill("cheek")}
                />
                <path
                  d={"M" + (x + (i ? 15 : -22)) + " 176l2 -3m4 3l2 -3"}
                  fill="none"
                  opacity=".68"
                  stroke="#ffaf84"
                  strokeWidth="1.8"
                />
                {presenting && !reviewing ? (
                  <g
                    className="ck-delight"
                    transform={"translate(" + x + " 154)"}
                  >
                    <ellipse rx="13" ry="18" fill={fill("eye")} />
                    <path
                      d={glint}
                      transform="translate(-1 -2) scale(1.1)"
                      fill="#ce672b"
                    />
                    <circle cx="7" cy="-10" r="3" fill="white" />
                    <circle cx="-6" cy="8" r="2" fill="white" />
                  </g>
                ) : humming || asleep ? (
                  <path
                    d={"M" + (x - 12) + " 153q12 11 24 0"}
                    fill="none"
                    stroke="#ffe699"
                    strokeWidth="6"
                  />
                ) : pleased && !reviewing ? (
                  <path
                    d={"M" + (x - 12) + " 157 q12 -23 24 0"}
                    stroke="#ffedaa"
                    strokeLinecap="round"
                    strokeWidth="7"
                    fill="none"
                  />
                ) : (
                  <g
                    className={
                      reading ? "ck-scan" : think ? "ck-glance" : "ck-blink"
                    }
                  >
                    <ellipse
                      cx={x}
                      cy="153"
                      rx={listen ? 13 : 11}
                      ry={listen ? 22 : writing ? 15 : music ? 13 : 19}
                      fill={fill("eye")}
                    />
                    <circle cx={x - 3} cy="145" r="4" fill="#fff" />
                  </g>
                )}
              </g>
            ))}
            {presenting && !reviewing ? (
              <g className="ck-smile">
                <path
                  d="M166 176Q179 182 194 176Q181 205 166 176Z"
                  fill="#79223e"
                  stroke="#fff1a7"
                  strokeWidth="3"
                />
                <path
                  d="M174 185Q180 182 186 185Q180 191 174 185Z"
                  fill="#ff9572"
                />
              </g>
            ) : humming ? (
              <ellipse
                className="ck-mouth"
                cx="180"
                cy="177"
                rx="6"
                ry="7"
                stroke="#ffe4a3"
                strokeWidth="3"
                fill="#822b42"
              />
            ) : activity === "speak" ? (
              <g className="ck-mouth">
                <ellipse
                  cx="180"
                  cy="178"
                  rx="10"
                  ry="9"
                  stroke="#ffdb88"
                  strokeWidth="3"
                  fill="#822b42"
                />
                <path
                  d="M174 182Q180 177 186 182Q180 189 174 182Z"
                  fill="#ff906f"
                />
              </g>
            ) : (
              <path
                d={
                  think || reviewing
                    ? "M173 179Q178 174 186 177"
                    : asleep
                      ? "M173 179q7 5 14 0"
                      : pleased
                        ? "M165 175Q179 197 195 175"
                        : "M169 176Q179 190 191 176"
                }
                stroke="#ffd889"
                strokeWidth="4"
                fill="none"
              />
            )}
          </g>
          {reading && (
            <g
              className="ck-reader"
              fill="none"
              stroke="#ffc177"
              strokeWidth="4"
            >
              <path d="M96 148l19 11m48 0q16-10 30 0m47 0 20-10" />
              {[141, 217].map((x) => (
                <g key={x}>
                  <circle
                    cx={x}
                    cy="163"
                    r="24"
                    fill="#8876e5"
                    fillOpacity=".15"
                  />
                  <path
                    d={"M" + (x - 17) + " 160q2-9 12-13"}
                    stroke="#fff4cc"
                    strokeWidth="3"
                  />
                </g>
              ))}
            </g>
          )}
          <path
            d="M187 26q34 -1 56 13M223 37l4 -8m4 10 5 -7"
            fill="none"
            stroke="#edb7db"
            opacity=".58"
            strokeWidth="2"
          />
          <g
            className="ck-ranger"
            stroke="#264132"
            strokeWidth="3"
            fill="#c6d886"
          >
            <path d="M119 83Q75 83 82 35Q115 37 119 83Z" />
            <path d="M114 81Q94 50 117 20Q143 52 114 81Z" />
            <path
              d="M126 95L90 46M117 84L116 34"
              fill="none"
              stroke="#617f48"
            />
            <circle cx="119" cy="82" r="8" fill="#ffb562" />
          </g>
          <g className="ck-navigator" fill="#ffe5a0" stroke="#ffe5a0">
            <path
              d="M184 47L201 32L232 47L255 53"
              fill="none"
              strokeWidth="1.8"
            />
            <path d={glint} transform="translate(184 47)" />
            <circle cx="201" cy="32" r="3" />
            <path d={glint} transform="translate(232 47) scale(.8)" />
            <circle cx="255" cy="53" r="2.5" />
          </g>
          <g className="ck-scholar">
            <path
              d="M112 87Q68 67 64 16Q86 18 98 32L95 40L103 38Q120 58 112 87Z"
              fill="#ffdfa3"
              stroke="#742d37"
              strokeWidth="3"
            />
            <path
              d="M74 29Q105 64 119 96"
              fill="none"
              stroke="#b46046"
              strokeWidth="3"
            />
            <path
              d="M104 84L116 75L126 89L115 98Z"
              fill={fill("gold")}
              stroke="#713345"
              strokeWidth="2"
            />
          </g>
          <g className="ck-bell">
            <path d="M286 61V91" stroke="#f8bd73" strokeWidth="2" />
            <circle
              cx="286"
              cy="91"
              r="22"
              fill={fill("light")}
              opacity=".48"
            />
            <circle cx="286" cy="73" r="3" fill={fill("gold")} />
            <path
              d={glint}
              transform="translate(286 92) scale(1.45)"
              fill={fill("gold")}
              stroke="#ffcf78"
              strokeWidth="1.4"
            />
          </g>
        </g>
      </g>
      <path
        d={glint}
        transform="translate(180 229) scale(1.5)"
        fill={fill("gold")}
        stroke="#78313c"
        strokeWidth="1.7"
      />
      {/* Sleeves */}
      {[false, true].map((right) => (
        <g
          key={String(right)}
          transform={right ? "translate(360) scale(-1 1)" : undefined}
        >
          <g
            transform={
              right && think
                ? "rotate(-47 97 227)"
                : right && gesture
                  ? listen
                    ? "rotate(-124 97 227)"
                    : "rotate(-149 97 227)"
                  : undefined
            }
          >
            <path
              d="M103 208Q59 233 78 258Q90 276 136 281L150 243L110 238Z"
              fill={fill("arm")}
              stroke="#381932"
              strokeWidth="4"
            />
            <path
              d="M98 218Q80 225 79 247Q90 233 110 236Z"
              fill="#ae70b0"
              opacity=".55"
            />
            <path
              d="M111 238Q97 237 88 241Q107 244 117 253L103 250L116 263Z"
              fill="#a967a1"
              opacity=".56"
            />
            <path
              d="M126 238L114 274L128 281L142 241Z"
              fill={fill("hem")}
              stroke="#ffad5c"
              strokeWidth="2"
            />
            <circle cx="127" cy="257" r="4" fill={fill("gold")} />
            {right && think && (
              <g className="ck-chin">
                <Glove x={149} y={260} />
              </g>
            )}
            {right && gesture && (
              <g
                className={
                  listen ? "ck-cup-ear" : waving ? "ck-hello" : "ck-gesture"
                }
              >
                <Glove x={149} y={260} />
              </g>
            )}
          </g>
        </g>
      ))}
      {reply ? (
        <>
          <Offering reply={reply} />
          {!reviewing && (
            <g className="ck-tada" fill="#ffe89b">
              <path d={glint} transform="translate(97 210) scale(1.2)" />
              <path d={glint} transform="translate(82 224) scale(.63)" />
              <path d={glint} transform="translate(263 220) scale(.95)" />
            </g>
          )}
        </>
      ) : writing ? (
        <Sketch activity={activity} />
      ) : music ? (
        <Lute />
      ) : (
        <g className={think ? "ck-ponder" : undefined}>
          <path
            d="M206 251Q242 246 230 269Q222 278 210 275"
            stroke="#ffac59"
            strokeWidth="6"
            fill="none"
          />
          <path
            d="M150 247L155 281Q179 297 204 281L211 247Z"
            stroke="#fcaf62"
            strokeWidth="3"
            fill={fill("copper")}
          />
          <ellipse
            cx="180"
            cy="247"
            rx="30"
            ry="6"
            fill="#482033"
            stroke="#ffde9e"
            strokeWidth="3"
          />
          <path
            d="M166 245q8-2 17 0m3 1 4 1"
            stroke="#e09167"
            fill="none"
            strokeWidth="1.8"
          />
          <path d={glint} transform="translate(180 268)" fill="#ffda91" />
          <Glove x={141} y={263} />
          {!gesture && !think && <Glove x={219} y={263} mirrored />}
          {[0, 1].map((i) => (
            <path
              key={i}
              className="ck-steam"
              style={{ animationDelay: -i * 1.6 + "s" }}
              d={"M" + (167 + 22 * i) + " 237q9 -8 0 -17t4 -20"}
              stroke="#fff4dd"
              strokeWidth="4"
              opacity=".22"
              fill="none"
            />
          ))}
        </g>
      )}
      {pose === "curious" && (
        <g fill="#28203e" stroke="#ffe2a0" strokeWidth="4">
          <circle cx="60" cy="72" r="26" />
          <path d="M50 66a10 10 0 1 1 15 7q-5 2-5 6" fill="none" />
          <circle cx="60" cy="87" r="1" />
        </g>
      )}
      {asleep && (
        <g className="ck-doze" fill="none" stroke="#fff1bc" strokeWidth="5">
          <path d="M288 100h16l-16 17h16M308 67h20l-20 21h20" />
          <path d="M329 26h25l-25 26h25" opacity=".72" />
        </g>
      )}
      {activity === "speak" && (
        <g className="ck-voice" stroke="#ffe5ae" strokeWidth="5" fill="none">
          <path d="M288 115q10 6 13 17m0 -29q13 8 18 23" />
          <path d="M314 92q17 10 24 29" opacity=".65" />
        </g>
      )}
      {listen && (
        <g fill="none" stroke="#ffe2a1" strokeWidth="4">
          <path className="ck-wave" d="M70 95q-14 8 -19 25" />
          <path
            className="ck-wave"
            style={{ animationDelay: ".25s" }}
            d="M64 78q-23 11 -30 35"
          />
        </g>
      )}
      {think && (
        <g className="ck-idea">
          <circle
            cx="319"
            cy="64"
            r="29"
            fill="#261b39"
            stroke="#fdd892"
            strokeWidth="2"
          />
          <circle cx="319" cy="64" r="24" fill={fill("light")} opacity=".5" />
          <path
            d={glint}
            transform="translate(317 65) scale(1.7)"
            fill={fill("gold")}
          />
          <path
            d={glint}
            transform="translate(331 55) scale(.6)"
            fill="#fff6c1"
          />
        </g>
      )}
      {think &&
        [0, 1].map((n) => (
          <circle
            key={n}
            className="ck-thought"
            style={{ animationDelay: n * 0.18 + "s" }}
            cx={294 + n * 13}
            cy={113 - n * 10}
            r={4 + n}
            fill="#ffe4ac"
          />
        ))}
    </svg>
  );
});

// Firelit mittens keep the thumb on the tool-facing side of each grip.
function Glove({
  x,
  y,
  mirrored = false,
}: {
  x: number;
  y: number;
  mirrored?: boolean;
}) {
  return (
    <g
      transform={
        "translate(" + x + " " + y + ") scale(" + (mirrored ? -1 : 1) + " 1)"
      }
    >
      <path
        d="M-17 3Q-19 -12 -6 -15L4 -16Q17 -17 18 -6Q24 4 14 12Q4 19 -8 14Q-16 12 -17 3Z"
        fill="#391831"
        stroke="#f59b57"
        strokeWidth="3"
      />
      <path
        d="M-14 3Q-4 12 14 5L18 2Q14 15 1 14Q-13 13 -14 3Z"
        fill="#933d43"
      />
      <path
        d="M0 -8Q-4 -18 6 -19Q17 -19 18 -8Q15 -4 9 -3"
        fill="#4a213a"
        stroke="#ffb766"
        strokeWidth="2.6"
      />
      <path d="M17 3l-8 1m6 5 -6 1" stroke="#da6b4c" strokeWidth="2" />
      <path d="M-6 10q8 4 15 0" stroke="#ffc071" strokeWidth="2" fill="none" />
    </g>
  );
}
function Sketch({ activity }: { activity: Activity | "read" }) {
  return (
    <g className={activity === "map" ? "ck-fold" : "ck-sketchbook"}>
      {activity === "map" ? (
        <>
          <path
            d="M124 235l43 1 36-16 40 4 9 64-38-2-42 17-39-5Z"
            fill="#ffe4a3"
            stroke="#ad5c38"
            strokeWidth="3"
          />
          <path d="M167 236l36-16 11 66-42 17Z" fill="#edb76b" />
          <path
            d="M167 237l5 65m31-80 11 64"
            stroke="#c77749"
            strokeWidth="2"
          />
          <path d="M228 229l4 10 8 3-10 4-2 9-4-10-8-3 9-3Z" fill="#b05638" />
        </>
      ) : (
        <>
          <g className="ck-left-page">
            <path
              d="M122 235l64-3 8 69-63 7Z"
              fill="#843244"
              stroke="#351730"
              strokeWidth="4"
            />
            <path
              d="M123 232q34-12 62 0l8 65q-35-9-61 3Z"
              fill="#ffe0a2"
              stroke="#c58047"
              strokeWidth="2"
            />
            <path
              d="M129 240l7 54q25-9 49-3"
              stroke="#ebac6c"
              strokeWidth="2"
              fill="none"
            />
            <path d="M149 297l2 17 6-7 7 5-2-17Z" fill="#c14139" />
          </g>
          <g className="ck-right-page">
            <path
              d="M185 232l62-7 8 69-62 7Z"
              fill="#843244"
              stroke="#351730"
              strokeWidth="4"
            />
            <path
              d="M185 232q20-18 59-13l9 69q-33-4-60 9Z"
              fill="#fff0bc"
              stroke="#c58047"
              strokeWidth="2"
            />
            <path d="M226 218l17 1 2 17Z" fill="#88423a" />
            <path d="M226 218l19 18-21-3Z" fill="#eba45b" />
            <path
              d="M185 236l7 58"
              stroke="#ac6241"
              strokeWidth="2"
              strokeDasharray="3 5"
            />
          </g>
        </>
      )}
      <g className="ck-sketch">
        {activity === "draw" && (
          <circle cx="194" cy="247" r="5" fill="#f99f49" />
        )}
        {activity === "map" && (
          <path
            d="M210 274l9 8m-8 1 6-10"
            fill="none"
            stroke="#cc4121"
            strokeWidth="3"
          />
        )}
        <path
          d={
            activity === "map"
              ? "M151 285l-4-29 63-8 3 21 17-2M168 253l3 23 25-2m-5-23 1 11"
              : activity === "write" || activity === "read"
                ? "M152 250l54-6m-50 17 64-7m-62 18 42-5m-38 15 58-6"
                : "M151 275l21-24 23 18 14-16 17 14M160 285l23-4m21-2 17-2"
          }
          pathLength="100"
          className="ck-ink"
          fill="none"
          stroke="#894330"
          strokeWidth="3.5"
        />
      </g>
      <Glove x={243} y={265} mirrored />
      {activity === "read" ? (
        <Glove x={132} y={268} />
      ) : (
        <g className="ck-brush">
          <path d="M102 201L163 274" stroke="#461a33" strokeWidth="7" />
          <path d="M102 201L163 274" stroke="#ffce72" strokeWidth="2" />
          <path d="M159 262L171 279L161 275L155 269Z" fill="#603b32" />
          <path d="M152 260L169 278L159 257Z" fill="#d36a35" />
          <path
            d="M126 232Q108 238 95 226L106 225L91 223Q79 214 81 188Q114 195 121 213L119 221L123 217Z"
            fill="#bc93e6"
            stroke="#562960"
            strokeWidth="2"
          />
          <path d="M84 195Q99 215 123 228Q105 214 95 212" fill="#8762c5" />
          <path d="M90 199L139 247" stroke="#fdd899" strokeWidth="2.5" />
          <Glove x={139} y={254} />
          {activity === "draw" && (
            <g className="ck-brushlight">
              <path
                d={glint}
                transform="translate(174 278) scale(.9)"
                fill="#f58946"
              />
              <path
                d={glint}
                transform="translate(174 278) scale(.5)"
                fill="#fff3c3"
              />
            </g>
          )}
        </g>
      )}
    </g>
  );
}
function Lute() {
  return (
    <g className="ck-instrument">
      <path d="M296 169l15 25m-5-31 16 24" stroke="#ffbf7d" strokeWidth="6" />
      <path d="M181 264L301 176" stroke="#562733" strokeWidth="21" />
      <path d="M207 258L308 183" stroke="#bb6e40" strokeWidth="3" />
      <path
        d="M293 176L318 162L329 180L301 192Z"
        fill="#ed9042"
        stroke="#6b2830"
        strokeWidth="3"
      />
      <path
        d="M176 233C218 218 232 258 214 278C188 309 140 319 125 287C113 262 132 246 176 233Z"
        fill="#e68036"
        stroke="#522534"
        strokeWidth="6"
      />
      <path
        d="M144 256Q187 224 202 243"
        stroke="#ffdf94"
        strokeWidth="4"
        fill="none"
      />
      <path
        d="M202 271Q194 299 159 293M257 197l12 15M270 187l12 17M283 177l12 19"
        fill="none"
        stroke="#fab562"
        strokeWidth="2"
      />
      <circle
        cx="185"
        cy="259"
        r="15"
        fill="#492334"
        stroke="#ffbe63"
        strokeWidth="4"
      />
      <circle
        cx="185"
        cy="259"
        r="20"
        fill="none"
        stroke="#ffe494"
        strokeWidth="3"
        strokeDasharray="1 6"
      />
      <path d="M147 273l12 16" stroke="#7b3334" strokeWidth="7" />
      {[0, 1, 2].map((n) => (
        <path
          key={n}
          d={"M155 " + (275 + n * 4) + "l150 -105"}
          stroke="#ffe0a2"
          strokeWidth="1.5"
        />
      ))}
      <Glove x={243} y={224} mirrored />
      <g className="ck-chord" stroke="#ffedac" strokeWidth="3" fill="none">
        <path d="M208 267q-4 11-17 15M215 271q-7 14-21 17" />
      </g>
      <g className="ck-strum">
        <Glove x={148} y={271} />
      </g>
      {[0, 1, 2].map((n) => (
        <path
          key={n}
          className="ck-note"
          style={{ animationDelay: -n * 0.63 + "s" }}
          d={
            "M" +
            (35 + n * 9) +
            " " +
            (225 - n * 38) +
            "v-24l14 3v6l-11-2v18a7 5 0 1 1-3-1"
          }
          fill="#ffe993"
        />
      ))}
    </g>
  );
}

// Tiny decorative preview. Never load a remote source or render full-size artwork.
function Offering({ reply }: { reply: Message }) {
  const thumb = reply.images?.[0]?.thumb;
  const network = reply.map?.network;
  const nodes = Array.isArray(network?.nodes)
    ? network.nodes
        .slice(0, 64)
        .map((n) =>
          n &&
          !n.secret &&
          (n.level ?? 0) === (reply.map?.floor ?? 0) &&
          Number.isFinite(n.x) &&
          Number.isFinite(n.y) &&
          n.x >= 0 &&
          n.x <= 100 &&
          n.y >= 0 &&
          n.y <= 100
            ? n
            : null,
        )
    : [];
  const route = Array.isArray(network?.links)
    ? network.links
        .slice(0, 256)
        .map((pair) => {
          if (!Array.isArray(pair)) return "";
          const a = nodes[pair[0]],
            b = nodes[pair[1]];
          return a && b ? "M" + a.x + " " + a.y + "L" + b.x + " " + b.y : "";
        })
        .join("")
    : "";
  return (
    <g className="ck-offering">
      <ellipse cx="180" cy="252" rx="98" ry="57" fill="#ffc352" opacity=".11" />
      {reply.map ? (
        <g>
          <path
            d="M118 216l41-6 44 7 39-8v81l-39 9-44-8-41 7Z"
            stroke="#984829"
            strokeWidth="4"
            fill="#ffe2a1"
          />
          <path d="M159 210l44 7v82l-44-8Z" fill="#e9b470" />
          {route ? (
            <g transform="translate(134 225) scale(.92 .59)" fill="#9d4228">
              <path d={route} fill="none" stroke="#9d4228" strokeWidth="6" />
              {nodes.map(
                (n, i) => n && <circle key={i} cx={n.x} cy={n.y} r="5" />,
              )}
            </g>
          ) : (
            <>
              <path
                d="M132 274q35-25 46-13c11 12 52 5 38-28"
                stroke="#8f492e"
                strokeWidth="4"
                strokeDasharray="4 7"
                fill="none"
              />
              <path
                d="M140 245l14-20 13 20Zm18-2 15-15 12 20Z"
                fill="#975136"
              />
              <path
                d="M208 229l15 12m-13 1 11-14"
                stroke="#d13628"
                strokeWidth="4"
              />
            </>
          )}
        </g>
      ) : reply.media?.kind === "audio" ? (
        <g>
          <rect
            x="127"
            y="208"
            width="106"
            height="90"
            rx="6"
            fill="#843d5f"
            stroke="#ffa758"
            strokeWidth="4"
          />
          <circle cx="180" cy="253" r="44" fill="#231c37" />
          <g className="ck-record">
            <path
              d="M146 237q6-14 20-18m47 50q-7 14-20 18"
              fill="none"
              stroke="#6b557e"
              strokeWidth="7"
            />
            <circle
              cx="180"
              cy="253"
              r="28"
              fill="none"
              stroke="#a47996"
              strokeWidth="2"
            />
          </g>
          <circle cx="180" cy="253" r="20" fill="#ffb059" />
          <path
            d="M176 260v-16l12-3v6l-12 3"
            fill="#703042"
            stroke="#703042"
            strokeWidth="3"
          />
          <ellipse cx="172" cy="260" rx="6" ry="4" fill="#703042" />
        </g>
      ) : (
        <g>
          <rect
            x="121"
            y="205"
            width="118"
            height="94"
            rx="5"
            fill="#9f4d36"
            stroke="#4d2434"
            strokeWidth="4"
          />
          <rect
            x="126"
            y="210"
            width="108"
            height="84"
            rx="3"
            fill="#331c30"
            stroke="#ffd889"
            strokeWidth="4"
          />
          {typeof thumb === "string" &&
          thumb.length <= 300000 &&
          /^data:image\/(?:png|jpeg|webp);base64,/.test(thumb) ? (
            <image
              href={thumb}
              x="129"
              y="213"
              width="102"
              height="78"
              preserveAspectRatio="xMidYMid meet"
            />
          ) : (
            <>
              <circle cx="203" cy="233" r="12" fill="#ffd26f" />
              <path
                d="M129 274l38-43 27 35 17-17 20 24v18H129Z"
                fill="#a96ab0"
              />
              <path
                d="M129 285l22-20 28 10 29-8 23 14v10H129Z"
                fill="#6a4788"
              />
            </>
          )}
        </g>
      )}
      <Glove x={116} y={265} />
      <Glove x={244} y={265} mirrored />
      <g fill="#fff2a1">
        <path d={glint} transform="translate(98 220) scale(1.4)" />
        <path d={glint} transform="translate(262 221)" />
        <path d={glint} transform="translate(275 207) scale(.55)" />
      </g>
    </g>
  );
}
