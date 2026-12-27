import { ICON } from "../../lib/constants/styles";
import { memo, useId, useLayoutEffect, useRef } from "react";
import "./forest.css";

// Stable scenery across rerenders. Batch distant details into paths, so the
// scene doesn't need hundreds of individually animated DOM nodes.
function random(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function stardust(seed: number, count: number) {
  const roll = random(seed);
  return Array.from({ length: count }, () => {
    const x = Math.floor(roll() * 1440),
      y = Math.floor(roll() * 358),
      r = roll() < 0.8 ? 1 : 1.75;
    return `M${x} ${y}h${r}v${r}h-${r}Z`;
  }).join("");
}
const dust = [stardust(52, 225), stardust(9, 115)];
const glints = [
  [215, 48],
  [327, 213],
  [378, 95],
  [562, 129],
  [628, 72],
  [691, 174],
  [746, 47],
  [856, 112],
  [927, 69],
  [979, 191],
  [1092, 110],
  [1217, 61],
];
function treeline(seed: number, base: number, height: number) {
  const roll = random(seed);
  let d = "M-20 440";
  for (let x = -15; x < 1460; x += 7) {
    const y = Math.round(
      base - 35 * Math.cos(x / 176) - height * Math.pow(roll(), 2),
    );
    d += `L${x - 4} ${y + 24}l2 -6 -3 2 4 -11 -2 1 3 -10 3 12 -2 -1 4 11 -3 -2 3 8`;
  }
  return d + "V440Z";
}
const hills = [treeline(12, 338, 34), treeline(57, 353, 52)];
const rocks = [
  [260, 614, 1.3],
  [292, 624, 0.7],
  [343, 569, 0.62],
  [415, 645, 1],
  [453, 653, 0.58],
  [1026, 664, 1.45],
  [978, 661, 0.55],
  [1158, 695, 0.55],
  [1224, 688, 1.72],
  [942, 570, 0.5],
];
const grass = [
  [238, 597, 1.7],
  [311, 611, 0.8],
  [367, 559, 1],
  [435, 641, 0.8],
  [999, 660, 1.1],
  [1075, 643, 0.86],
  [1301, 608, 1.8],
  [1114, 718, 0.9],
  [327, 712, 0.96],
  [414, 677, 0.75],
];
// Trunk roots and vertical extent. Mirrored variations break up the skyline.
const pines = [
  [
    [95, 485, 403],
    [167, 447, 346],
    [209, 429, 216],
    [253, 426, 258],
    [289, 417, 171],
    [340, 413, 126],
    [359, 418, 180],
    [1056, 418, 138],
    [1084, 424, 184],
    [1111, 422, 146],
    [1154, 428, 240],
    [1204, 424, 156],
    [1224, 461, 334],
    [1340, 457, 422],
  ],
  [
    [-5, 552, 624],
    [105, 522, 366],
    [174, 488, 312],
    [230, 474, 205],
    [271, 466, 141],
    [1161, 474, 160],
    [1237, 506, 332],
    [1304, 524, 404],
    [1340, 501, 335],
    [1413, 540, 625],
  ],
  [
    [61, 663, 866],
    [154, 579, 522],
    [1292, 569, 494],
    [1378, 600, 858],
    [1436, 638, 600],
  ],
];
const stream = Array.from({ length: 37 }, (_, i) => {
  const roll = random(495 + i * 101);
  roll();
  const x = Math.round(426 + (roll() - 0.5) * (62 + i * 2)),
    y = Math.round(391 + i * 3.1),
    w = Math.ceil(roll() * 56) + 4;
  return `M${x} ${y}l${w} -1 -4 2h-${w}Z`;
}).join("");
export default memo(function Forest({
  day = false,
  snow = false,
  greet,
}: {
  greet: (visitor: "owl" | "fox") => void;
  day?: boolean;
  snow?: boolean;
}) {
  const id = "woods" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const paint = (part: string) => "url(#" + id + part + ")";
  const moon = useRef<SVGGElement>(null);
  // The landscape fills the stage whatever its aspect ratio. Compensate for
  // the non-uniform viewBox scale on the moon, even inside a resized panel.
  useLayoutEffect(() => {
    const disc = moon.current;
    const node = disc?.ownerSVGElement;
    if (!disc || !node) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!height || !width) return;
      const ratio = (width / height) * (900 / 1440);
      const y = Math.min(1, ratio);
      const x = width > 900 ? 0 : -Math.min(126, (900 - width) * 0.33);
      disc.setAttribute(
        "transform",
        `translate(${x} 0) scale(${y / ratio} ${y})`,
      );
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const sky = snow
    ? day
      ? ["#5d80aa", "#b7cfde", "#ffe4cb", "#ffe4cc"]
      : ["#101634", "#394874", "#6b94a7", "#f2c5bd"]
    : day
      ? ["#496492", "#9eb4cf", "#ffce95", "#ffe2a6"]
      : ["#111129", "#3c3464", "#8d527d", "#e48a74"];
  const planes = day
    ? [
        "#657dab",
        "#746f98",
        "#a388a2",
        "#888399",
        "#484d70",
        "#38445b",
        "#24314b",
      ]
    : [
        "#694873",
        "#523961",
        "#c58191",
        "#55365c",
        "#35274e",
        "#231e3e",
        "#17162f",
      ];
  if (snow) {
    planes[0] = day ? "#6588ae" : "#445b84";
    planes[1] = day ? "#627499" : "#35476e";
    planes[2] = day ? "#fff1e0" : "#bfc4e4";
    planes[3] = day ? "#8396b8" : "#526591";
  }
  return (
    <>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
        className="keeper-forest"
      >
        <defs>
          <linearGradient id={id + "sky"} x2="0" y2="1">
            <stop stopColor={sky[0]} />
            <stop offset=".44" stopColor={sky[1]} />
            <stop offset=".75" stopColor={sky[2]} />
            <stop offset="1" stopColor={sky[3]} />
          </linearGradient>
          <linearGradient id={id + "aurora"} x1="0" y1="0" x2=".12" y2="1">
            <stop stopColor="#77e6da" stopOpacity="0" />
            <stop offset=".46" stopColor="#61e7bd" stopOpacity=".38" />
            <stop offset=".7" stopColor="#ade8ff" stopOpacity=".7" />
            <stop offset="1" stopColor="#d787f2" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={id + "halo"}>
            <stop stopColor="#ffe4a0" stopOpacity=".74" />
            <stop offset=".26" stopColor="#ffba8b" stopOpacity=".32" />
            <stop offset=".65" stopColor="#ff969b" stopOpacity=".10" />
            <stop offset="1" stopColor="#ff95b4" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={id + "ember"}>
            <stop stopColor="#ffbb5b" stopOpacity=".9" />
            <stop offset=".3" stopColor="#ff782c" stopOpacity=".38" />
            <stop offset="1" stopColor="#ff6539" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id + "water"} x2="0" y2="1">
            <stop stopColor={day ? "#a39cbd" : "#94628f"} />
            <stop offset=".52" stopColor={day ? "#597993" : "#4e477d"} />
            <stop offset="1" stopColor="#211b3c" />
          </linearGradient>
          <linearGradient id={id + "earth"} x2="0" y2="1">
            <stop
              stopColor={
                snow
                  ? day
                    ? "#b5c3d5"
                    : "#586692"
                  : day
                    ? "#4d4a56"
                    : "#32223d"
              }
            />
            <stop offset=".44" stopColor={snow ? "#434065" : "#1f192c"} />
            <stop offset="1" stopColor="#0d0e1a" />
          </linearGradient>
          <linearGradient
            className="forest-canvas"
            id={id + "silk"}
            x1="0"
            y1=".9"
            x2=".8"
            y2=".1"
          >
            <stop stopColor="#ffc275" />
            <stop offset=".31" stopColor="#c8604d" />
            <stop offset=".87" stopColor="#60334e" />
            <stop offset="1" stopColor="#3a233e" />
          </linearGradient>
          <linearGradient id={id + "inside"} x2="0" y2="1">
            <stop stopColor="#ac4249" />
            <stop offset=".67" stopColor="#ff973e" />
            <stop offset="1" stopColor="#ffe496" />
          </linearGradient>
          <radialGradient id={id + "shade"} r=".65">
            <stop offset=".5" stopColor="#100e22" stopOpacity="0" />
            <stop offset="1" stopColor="#090917" stopOpacity=".68" />
          </radialGradient>
          <path
            id={id + "star"}
            d="M0-8Q.9-.9 6 0Q.9.9 0 8Q-.9.9-6 0Q-.9-.9 0-8"
          />
          <path
            id={id + "pine"}
            d="M-3 0L-2-29L-29-24L-23-30L-30-28Q-20-37-15-47L-21-44L-18-50L-25-47Q-13-58-11-65L-17-62L-14-67L-19-65Q-10-73-7-81L-13-78L-8-86L-11-85L-4-95L-7-94L-1-110L4-97L2-99Q6-89 10-86L6-87L12-79L7-82Q12-71 19-66L13-67L15-64L8-67Q15-53 23-49L18-50L22-45L13-49Q21-36 29-31L24-32L30-26L21-28L24-25L2-29L3 0Z"
          />
          <path
            id={id + "grass"}
            d="M-22 0Q-22-9-33-14Q-19-12-11-6Q-16-21-24-25Q-8-21-5-8Q-4-29 5-38Q1-24 2-13Q8-28 18-31Q7-18 7-7Q13-16 29-13Q18-11 13-1Z"
          />
          <g id={id + "stone"}>
            <path
              fill="#141123"
              d="M-31-3L-14-17L8-19L27-12L32 0L10 6L-23 4Z"
            />
            <path
              fill={snow ? "#b8b8d2" : "#493349"}
              d="M-31-3L-14-17L8-19L27-12L9-6Z"
            />
            <path fill="#2c1d34" d="M9-6L27-12L32 0L10 6Z" />
          </g>
        </defs>
        {/* Sky and broken ribbons of cloud */}
        <path fill={paint("sky")} d="M0 0H1440V398H0Z" />
        {!day && (
          <>
            <g className="forest-aurora" fill={paint("aurora")}>
              <path d="M92 0H1072C888 87 792 116 744 170Q773 146 889 124Q740 195 660 185C470 156 478 66 242 157L92 214Z" />
              <path
                opacity=".58"
                d="M556 0H1264V102Q1054 178 1078 217Q1035 186 1109 135Q931 217 785 237Q928 199 952 142Q1027 71 556 0Z"
              />
            </g>
            <path fill="#c4c0ff" opacity=".56" d={dust[0]} />
            <path fill="#ffead0" d={dust[1]} />
            <g fill="#ffdda5">
              {glints.map(([x, y], i) => (
                <use
                  key={i}
                  href={"#" + id + "star"}
                  transform={`translate(${x} ${y}) scale(${[0.56, 0.84, 1][i % 3]})`}
                />
              ))}
            </g>
          </>
        )}
        <g transform="translate(446 148)">
          <g ref={moon}>
            <circle r="195" fill={paint("halo")} />
            <circle r="66" fill="#ffddab" opacity=".047" />
            {day ? (
              <circle r="37" fill="#ffefb5" />
            ) : (
              <path
                fill="#ffe2a4"
                d="M10-41A42 42 0 1 0 41 10A34 34 0 0 1 10-41"
              />
            )}
          </g>
        </g>
        <g fill={day ? "#ffeac9" : "#f6a4ad"} opacity={day ? 0.32 : 0.12}>
          <path d="M63 180Q165 178 201 165Q310 154 346 166L462 177L318 175L284 182ZM246 205L403 188L372 198L482 201L366 204ZM777 199L987 183L1082 188L1178 181L1440 203L1131 201L1037 213ZM1072 153L1146 144L1262 148L1137 155Z" />
          <path
            opacity=".7"
            d="M-80 104L125 80L219 88L320 90L243 104ZM762 82L836 72L1011 80L902 85Z"
          />
        </g>
        {day && !snow && (
          <path
            fill="none"
            stroke="#483855"
            strokeWidth="2.6"
            strokeLinecap="round"
            opacity=".8"
            d="M985 129q11 -2 17 7q4 -11 15 -13M1035 115q10 -1 13 5q3 -7 12 -9M1018 143q8 0 11 5q3 -8 12 -8M1073 132q8 -1 12 4q2 -6 9 -9"
          />
        )}
        {/* Snow peaks, stone facets and tree line */}
        <path
          fill={planes[0]}
          d="M0 320L120 275L205 281L289 241L308 244L337 215L392 267L404 264L558 178L650 252L722 228L799 263L818 259L893 209L920 227L956 214L1097 299L1228 214L1440 276V400H0Z"
        />
        <path
          fill={planes[1]}
          d="M242 329L337 215L324 248L350 245L403 306L558 178L543 221L558 228L528 292L609 248L689 304L810 288L893 209L867 269L893 256L943 309L970 262L1174 375H292Z"
        />
        <path
          fill={planes[2]}
          d="M471 227L558 178L650 252L609 231L592 236L561 201L570 221L554 206L531 227L535 210ZM844 241L893 209L920 227L956 214L1006 244L950 230L938 239L919 233L894 223L873 241L880 228ZM298 254L337 215L391 266L350 244L337 232L322 248L326 237Z"
        />
        <path
          fill={planes[3]}
          d="M0 322L157 279L210 295L299 265L463 341L644 283L781 319L973 246L1005 266L1023 263L1141 323L1440 242V432H0Z"
        />
        <path fill={planes[4]} d={hills[0]} />
        <path fill={planes[5]} d={hills[1]} />
        <path fill={paint("water")} d="M0 389H1440V547H0Z" />
        <path
          d="M0 389H1440V391H0ZM289 412H420L361 414ZM478 427H566L536 429ZM890 401H1077L1036 403ZM973 431H1123L1072 433ZM294 460H448L397 462ZM818 485H1090L927 488Z"
          fill="#ffc892"
          opacity=".47"
        />
        <path fill="#ffd19e" opacity=".77" d={stream} />
        {snow && (
          <path
            d="M151 456L320 443L478 453L435 462L572 465L351 496ZM866 474L1045 452L1209 466L1119 509L796 499L1047 483ZM700 398L810 400L696 403Z"
            fill="#d2e6f4"
            opacity=".58"
          />
        )}
        <path
          fill={planes[5]}
          d="M0 367Q197 390 362 414L442 439L338 444L321 453L384 462L338 476L0 507ZM1440 381L1035 416L941 437L997 443L964 458L1440 538Z"
        />
        <path
          fill={planes[6]}
          opacity=".4"
          d="M221 420L392 441L329 448L373 464L265 475ZM1128 417L947 440L1010 444L978 460L1221 461Z"
        />
        <path
          fill="#f3a5ab"
          opacity=".38"
          d="M421 441L508 443L489 445ZM925 438L1013 446L969 445ZM1042 474L1128 479L1096 480ZM379 489L477 492L421 493Z"
        />
        {pines.slice(0, 2).map((layer, i) => (
          <g key={i} fill={planes[i + 5]}>
            {layer.map(([x, y, h], j) => (
              <use
                key={x}
                href={"#" + id + "pine"}
                transform={`translate(${x} ${y}) scale(${((j % 2 ? 1 : -1) * h) / 118} ${h / 110})`}
              />
            ))}
          </g>
        ))}
        <path
          fill={paint("earth")}
          d="M0 449Q164 452 337 484T692 506Q968 534 1244 452L1440 421V900H0Z"
        />
        {snow && (
          <path
            d="M179 463Q289 451 346 485L547 504Q424 522 329 495ZM952 512L1224 459Q1156 507 1065 497ZM217 576Q276 538 377 574L344 590L249 589ZM1131 628Q1183 564 1369 582Q1319 632 1131 628Z"
            fill="#dddaf7"
            opacity=".62"
          />
        )}
        <ellipse
          className="forest-camp-light"
          cx="720"
          cy="652"
          rx="540"
          ry="136"
          fill={paint("ember")}
          opacity=".38"
        />
        <path
          fill="#ad6072"
          opacity=".14"
          d="M242 572L667 556L507 583L587 590L411 593ZM786 616L1021 571L1254 615L1057 597L976 623ZM251 719L571 690L602 703L729 711L507 728L421 716Z"
        />
        <g fill="#121127">
          {pines[2].map(([x, y, h], j) => (
            <use
              key={x}
              href={"#" + id + "pine"}
              transform={`translate(${x} ${y}) scale(${((j % 2 ? 1 : -1) * h) / 132} ${h / 110})`}
            />
          ))}
        </g>
        {rocks.map(([x, y, s]) => (
          <use
            key={x}
            href={"#" + id + "stone"}
            transform={`translate(${x} ${y}) scale(${x > 720 ? -s : s} ${s})`}
          />
        ))}
        <g fill="#1e162b">
          {grass.map(([x, y, s]) => (
            <use
              key={x}
              href={"#" + id + "grass"}
              transform={`translate(${x} ${y}) scale(${s})`}
            />
          ))}
        </g>
        <path
          fill="#100f20"
          className="forest-near-bank"
          d="M0 427Q54 408 79 450Q156 410 173 510Q231 503 243 554Q271 546 294 594Q264 590 219 631Q307 604 379 723L596 900H0Z"
        />
        <path
          fill="#100f20"
          d="M1440 435Q1300 412 1292 536Q1250 504 1211 564L1263 639Q1141 639 1112 736L855 900H1440Z"
        />
        <g className="forest-lanterns">
          <path
            d="M1009 439Q992 385 990 318Q1162 416 1382 244"
            fill="none"
            stroke="#362031"
            strokeWidth="5"
          />
          <path d="M975 437L990 305" stroke="#492939" strokeWidth="8" />
          {[
            [1035, 337],
            [1117, 350],
            [1202, 340],
            [1280, 308],
            [1358, 262],
          ].map(([x, y], i) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d="M0 -3V21" stroke="#392231" strokeWidth="3" />
              <circle cy="40" r="52" fill={paint("halo")} />
              <ellipse
                cy="40"
                rx="17"
                ry="22"
                fill={i % 2 ? "#fc8c60" : "#ffd276"}
                stroke="#7f4251"
                strokeWidth="3"
              />
              <path d="M-9 19H9M-9 61H9" stroke="#512537" strokeWidth="6" />
              <ellipse cy="40" rx="8" ry="18" fill="#ffffbf" opacity=".6" />
            </g>
          ))}
        </g>
        {/* Canvas shelter. Its ridgeline and the guy ropes catch the light. */}
        <g transform="translate(1010 437)">
          <ellipse
            cx="145"
            cy="147"
            rx="191"
            ry="24"
            fill="#100e20"
            opacity=".8"
          />
          <ellipse
            cx="64"
            cy="153"
            rx="158"
            ry="28"
            fill={paint("ember")}
            opacity=".38"
          />
          <path
            stroke="#b87765"
            strokeWidth="1.5"
            fill="none"
            d="M-23 169Q56 74 87 2M225 19Q250 65 323 144"
          />
          <path
            stroke="#4d3144"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
            d="M-27 155L-21 172M327 132L321 149M175 168L164 145"
          />
          <path
            d="M87 2Q165 20 224 16Q247 83 293 132Q234 132 167 160Z"
            fill={paint("silk")}
          />
          <path
            fill="#442441"
            opacity=".5"
            d="M118 7L187 129L174 149L247 122L209 91L251 118L274 117L236 69L293 132Q240 132 167 160Z"
          />
          <path
            fill="none"
            stroke="#f98966"
            strokeWidth="2"
            opacity=".45"
            d="M87 2Q165 20 224 16L231 31M156 13Q190 95 233 137"
          />
          <path fill="#743550" d="M87 2Q59 88 0 146L170 161Q111 71 87 2" />
          <path fill={paint("inside")} d="M87 11L31 145L149 153Z" />
          <path
            fill="#753647"
            d="M43 138Q46 122 67 124L89 128L106 123L137 137L152 154L37 146Z"
          />
          <path
            fill="#4a253f"
            d="M63 136L121 137L136 143L45 141L36 145L160 156L135 130L91 131Z"
          />
          <path
            fill={paint("silk")}
            d="M87 5Q64 110 0 146L39 149Q74 99 87 5M87 9Q105 109 170 161L133 157Q91 123 87 9"
          />
          <path
            fill="none"
            stroke="#ffb773"
            strokeWidth="2.4"
            d="M0 146Q64 110 87 5Q105 109 170 161M39 149Q74 99 87 5Q92 122 133 157"
          />
          <path fill="#ffa463" d="M74 24L93-11L97-9L80 23Z" />
          <path fill="#a9544b" d="M80-12L95 22L103 27L85-13Z" />
          <path
            fill="none"
            stroke="#c77753"
            strokeWidth="2"
            d="M87-2L92 4L82 2L94 7"
          />
          <ellipse
            cx="84"
            cy="110"
            rx="106"
            ry="100"
            fill={paint("ember")}
            opacity=".42"
          />
          {snow && (
            <g>
              <path
                d="M69 32L83 2Q90 -5 109 1Q123 -1 139 5L192 10Q227 5 229 22L238 49L227 39L218 42L210 31Q203 40 194 24L144 21Q139 33 131 26Q124 34 119 28L104 21L99 41L86 23Z"
                fill="#e1def2"
              />
              <path
                d="M69 32L86 23L99 41L104 21L119 28L134 26L144 21L194 24L210 31L218 42L227 39L238 49"
                stroke="#acb3db"
                strokeWidth="4"
                fill="none"
              />
            </g>
          )}
        </g>
        {/* The small suspended brass lantern */}
        <g transform="translate(982 535)">
          <path
            fill="#42233b"
            d="M-14 72L-19 8L-26-18L-21-19L-16-9L-17-40L-11-40L-10-25L14-31L13-26L-10-18L-9 72Z"
          />
          <path
            fill="none"
            stroke="#e68f5f"
            strokeWidth="2"
            d="M-14 72L-19 8L-26-18M-17-40L-16-9M-11-23L14-31M2-29L2-12"
          />
          <ellipse rx="71" ry="69" fill={paint("ember")} opacity=".55" />
          <path fill="#ff8828" d="M-9-5H13V20H-9Z" />
          <path d="M-7-2H11V17H-7Z" fill="#ffe18b" />
          <path fill="#fffde1" d="M1 0Q-7 12 0 16Q11 18 2 0Z" />
          <path
            fill="#452235"
            d="M-12-5L-2-12H5L16-5V-2H-12ZM-12 22L-7 16H11L16 22V24H-12Z"
          />
          <path
            fill="#ffb151"
            d="M-12-5L-2-12H6L-3-7L12-5ZM-12 22L-7 16H11L-6 18Z"
          />
        </g>
        <g fill="#241834">
          {[
            [113, 516, 2],
            [182, 539, 1.3],
            [211, 559, 1.7],
            [235, 568, 1],
            [124, 653, 2.4],
            [193, 672, 1.55],
            [266, 678, 1.3],
            [1201, 674, 1.9],
            [1281, 656, 1.6],
            [1367, 592, 3.1],
            [1337, 605, 1.4],
            [1380, 504, 1.8],
          ].map(([x, y, s]) => (
            <use
              key={x}
              className={x < 720 ? "forest-left-brush" : undefined}
              href={"#" + id + "grass"}
              transform={`translate(${x} ${y}) scale(${x > 720 ? -s : s} ${s})`}
            />
          ))}
        </g>
        <g fill="#9f506d" opacity=".63" className="forest-near-bank">
          <path d="M186 612Q193 587 192 570L194 570L193 586L207 578L193 591L189 613ZM201 620Q212 587 228 584Q212 601 207 621Z" />
          <circle cx="191" cy="570" r="5" />
          <circle cx="208" cy="578" r="3.5" />
          <circle cx="227" cy="585" r="4.3" />
        </g>
        <g fill="#cb7792" opacity=".46">
          <path d="M1262 678l-4-31 6 18 5-11 -5 25ZM1316 632l2-27 4 25Z" />
          <circle cx="1256" cy="645" r="4" />
          <circle cx="1268" cy="652" r="5" />
          <circle cx="1319" cy="603" r="4" />
        </g>
        {!day && !snow && (
          <g fill="#ffdb72">
            {[
              [231, 459],
              [320, 490],
              [254, 541],
              [964, 458],
              [1146, 395],
              [1336, 531],
              [1284, 560],
              [399, 572],
              [113, 382],
              [1189, 644],
            ].map(([x, y], i) => (
              <g key={x}>
                <circle cx={x} cy={y} r={i % 2 ? 1.9 : 2.6} />
                <circle cx={x} cy={y} r="12" fill={paint("halo")} />
              </g>
            ))}
          </g>
        )}
        <path fill={paint("shade")} d="M0 0H1440V900H0Z" />
      </svg>
      {/* Isolate animated details from the full-window static SVG. */}
      <span className="forest-lantern" />
      {!day && !snow && <span className="forest-fireflies" />}
      <Wildlife day={day} snow={snow} greet={greet} />
    </>
  );
});

// Separate view boxes keep the animals round at narrow and panoramic sizes.
function Wildlife({
  day,
  snow,
  greet,
}: {
  day: boolean;
  snow: boolean;
  greet: (visitor: "owl" | "fox") => void;
}) {
  function greeting(guest: "owl" | "fox", label: string) {
    return (
      <button
        type="button"
        className={ICON + " forest-greet"}
        title={label}
        aria-label={label}
        onClick={() => greet(guest)}
      >
        <span aria-hidden="true">♥</span>
      </button>
    );
  }
  return (
    <>
      <div className="forest-owl">
        <svg aria-hidden="true" focusable="false" viewBox="0 0 140 134">
          <path
            d="M0 123Q27 113 35 83L40 76L36 100L80 96L121 85L134 74L128 87L138 85L136 91Q45 125 0 131Z"
            fill="#1b162b"
          />
          <path
            d="M39 101L80 97L122 86"
            stroke={snow ? "#ccd0e9" : "#44324b"}
            strokeWidth={snow ? 6 : 3}
            fill="none"
          />
          <path d="M55 92L51 122L70 116L91 126L83 91Z" fill="#302038" />
          <path
            d="M41 88Q34 43 75 40Q106 46 106 88Q87 108 56 96Z"
            fill="#674054"
            stroke="#251831"
            strokeWidth="4"
          />
          <path d="M54 76Q72 81 93 71L86 93Q70 102 59 92Z" fill="#d8a481" />
          <path
            d="M61 79l6 4 5 -4m3 0 5 4 4 -5m-16 9 5 3 6 -4"
            fill="none"
            strokeWidth="3"
            stroke="#92565b"
          />
          <g className="forest-owl-head">
            <path
              fill="#805168"
              stroke="#26192e"
              strokeWidth="4"
              d="M40 43L36 15L54 23Q71 14 92 22L108 10L104 40C116 86 31 96 40 43Z"
            />
            <path
              fill="#e6b487"
              d="M71 77C7 43 64 19 72 43C87 17 137 44 71 77Z"
            />
            <path fill="#f3a043" d="M66 61L72 70L78 61L72 57Z" />
            {day ? (
              <path
                fill="none"
                strokeWidth="4"
                stroke="#271931"
                d="M50 50q9 8 16 -1m12 -1q8 8 16 -2"
              />
            ) : (
              <g className="forest-eyes">
                <path
                  d="M67 52a10 10 0 1 1-20 0a10 10 0 1 1 20 0M97 50a10 10 0 1 1-20 0a10 10 0 1 1 20 0"
                  fill="#26142b"
                  stroke="#ffc059"
                  strokeWidth="3"
                />
                <path
                  d="M58 48h.1M87 46h.1"
                  stroke="#fff1cd"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </g>
            )}
          </g>
          <path
            d="M57 100l1 5m5 -6 1 5m16 -7 1 5m5 -6 1 5"
            stroke="#db9559"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
        {greeting("owl", "Greet the owl")}
      </div>
      <div className="forest-fox">
        <svg aria-hidden="true" focusable="false" viewBox="0 0 190 116">
          <ellipse
            cx="92"
            cy="99"
            rx="90"
            ry="12"
            fill="#221327"
            opacity=".66"
          />
          <path
            d="M29 79C25 39 111 19 144 54Q165 72 151 94Q52 106 29 79Z"
            fill="#9b4036"
            stroke="#512738"
            strokeWidth="4"
          />
          <path
            d="M58 61C77 30 134 34 143 54L125 50L130 54Q105 46 86 53Z"
            fill="#df7542"
          />
          <g className="forest-fox-head">
            <path
              d="M25 51L19 15L47 28Q56 24 74 28L103 10L97 47L105 59L91 58L100 65L64 80L41 76L18 60L24 58L15 56Z"
              fill="#df6635"
              stroke="#672c36"
              strokeWidth="4"
            />
            <path d="M31 43L25 24L42 34ZM80 33L97 20L91 40Z" fill="#532338" />
            <path
              d="M24 60Q40 52 54 62Q74 47 95 63L64 81L42 76Z"
              fill="#ffdaa3"
            />
            <path d="M45 63L60 63L53 70Z" fill="#28132b" />
            <path
              className="forest-awake"
              d="M38 52l0 2M70 52l0 2"
              stroke="#2b142a"
              strokeLinecap="round"
              strokeWidth="8"
            />
            <path
              className="forest-asleep"
              d="M32 50q6 6 13 0m18 0q7 6 14 -1"
              stroke="#27162b"
              strokeWidth="3"
              fill="none"
            />
            <path
              d="M33 59l7 0M69 59l7 0"
              stroke="#f88a6a"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
          <g className="forest-tail">
            <path
              d="M143 52Q178 54 171 78C162 119 61 104 17 89C43 91 45 74 78 76Q144 79 143 52"
              fill="#ca5433"
              stroke="#652338"
              strokeWidth="3"
            />
            <path
              d="M24 88Q47 88 60 79L80 76L69 89L89 85L78 100Z"
              fill="#ffe1b3"
            />
            <path d="M89 79C119 80 152 67 144 54Q163 73 89 79" fill="#fc9846" />
          </g>
        </svg>
        {greeting("fox", "Pet the fox")}
      </div>
    </>
  );
}
