import { canDrawLayout, overheadView } from "./visualIntent";
export type Task = {
  fromStep?: number;
  correction?: { request: string; note: string };
  retryPrompt?: { description: string; render: string };
  engine?:
    | import("./toolPreferences").ImageEngine
    | import("./toolPreferences").MusicEngine;
  soundLayer?: import("./soundscape").SoundLayer;
  score?: "Explore" | "Danger";
  recording?: {
    id: number;
    edit: "extend" | "vocals" | "drums" | "guitar" | "bass";
    next?: string;
    extra?: number;
  };
  days?: number;
  conflict?: { prompt: string; existing: string };
  fromDay?: number;
  campaign?: {
    scope: string;
    start: import("./world").Calendar;
    changes: import("./world").CampaignChange[];
  };
  grounding?: {
    scope: string;
    portraitIds?: string[];
    refs: { id: string; text: string }[];
  };
  expert?: string;
  design?: boolean;
  imageId?: string;
  additionalImageIds?: string[];
  image?: import("./mediaPlan").ImageOptions;
  after?: "studio" | "canvas";
  tempo?: number;
  key?: string;
  seed?: number;
  type:
    "world" | "image" | "music" | "sfx" | "song" | "text" | "map" | "project";
  prompt: string;
  seconds: number;
  edit?: boolean;
  lyrics?: string;
  language?: string;
};
// Preserve references when the guided plan editor changes step positions.
export function insertBrief(tasks: Task[]) {
  return tasks.map((t) =>
    t.fromStep === undefined ? t : { ...t, fromStep: t.fromStep + 1 },
  );
}
export function removeStep(tasks: Task[], index: number) {
  if (tasks.some((t) => t.fromStep === index)) return tasks;
  return tasks
    .filter((_, i) => i !== index)
    .map((t) =>
      t.fromStep !== undefined && t.fromStep > index
        ? { ...t, fromStep: t.fromStep - 1 }
        : t,
    );
}
export function steps(text: string): Task[] | undefined {
  const input = text
    .trim()
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/i, "");
  if (
    !/^(?:generate|create|draw|compose|paint|render|make|write|build|produce|sing|play|start|set up)\b/i.test(
      input,
    )
  )
    return;
  if (
    /^(?:create|make|build|set up) (?:me )?(?:an? |my )?(?:new )?(?:assistant|cinder)\b/i.test(
      input,
    )
  )
    return;
  const [head, ...lyrics] = input.split(/\blyrics\s*:\s*/i);
  const parts = head.split(
    /(?:[.;,]\s*|\s+(?:and then|then|and|plus)\s+|\n+)(?=(?:generate|create|draw|compose|paint|render|make|write|build|produce|sing|play|start|set up)\b)/i,
  );
  if (
    parts.length === 1 &&
    /^(?:create|make|build|start|set up) (?:me )?(?:an? |my )?(?:new )?(?:project|campaign)\b/i.test(
      head,
    )
  )
    return;
  if (lyrics.length)
    parts[parts.length - 1] += " Lyrics: " + lyrics.join(" Lyrics: ");
  const out: Task[] = [];
  for (const raw of parts) {
    const [q, ...rest] = raw.split(/\blyrics\s*:\s*/i);
    const prompt = q.trim();
    const duration = q.replace(
      /\b(one|two|three|four|five|ten|twenty|thirty|sixty)\b/gi,
      (w) =>
        String(
          [1, 2, 3, 4, 5, 10, 20, 30, 60][
            "one two three four five ten twenty thirty sixty"
              .split(" ")
              .indexOf(w.toLowerCase())
          ],
        ),
    );
    const seconds =
      Number(duration.match(/\b(\d+)[ -]?(?:mins?|minutes?)\b/i)?.[1]) * 60 ||
      Number(duration.match(/\b(\d+)[ -]?(?:s|secs?|seconds?)\b/i)?.[1]);
    const type = /\b(?:project|campaign) (?:named|called)\b/i.test(q)
      ? "project"
      : /^(?:draw|paint|render)\b.*\b(portrait|image|picture|painting|illustration)\b/i.test(
            q,
          )
        ? "image"
        : /\b(?:no|without) (?:any )?(?:vocals?|singing)\b/i.test(q)
          ? "music"
          : /^(?:write)\b/i.test(q) ||
              /\b(?:poem|story|description|script|prompt|npcs?|characters? for)\b/i.test(
                q,
              )
            ? "text"
            : /\b(?:song|sing|singing|sung|vocals?)\b/i.test(q) || rest.length
              ? "song"
              : /\b(?:sound effects?|sfx|sounds?|noises?|foley|soundscapes?)\b/i.test(
                    q,
                  )
                ? "sfx"
                : /\b(?:music|soundtrack|instrumental|melody|beat|jingle|composition|tune|score|audio)\b/i.test(
                      q,
                    )
                  ? "music"
                  : /\b(?:map|corr?idor|forest path|t[- ]junction)\b/i.test(q)
                    ? "map"
                    : /^(?:draw|paint|render)\b/i.test(q) ||
                        /\b(?:image|picture|portrait|artwork|photo|illustration|painting|wallpaper)\b/i.test(
                          q,
                        )
                      ? "image"
                      : undefined;
    if (!type) return;
    out.push({
      type,
      prompt,
      seconds: Math.min(
        120,
        Math.max(
          type === "song" ? 10 : 1,
          seconds ||
            (type === "music"
              ? 20
              : type === "sfx"
                ? 5
                : type === "song"
                  ? 30
                  : 1),
        ),
      ),
      lyrics: rest.join(" lyrics: ").trim() || undefined,
    });
  }
  for (const task of out) {
    if (task.type === "map" && !canDrawLayout(task.prompt)) {
      task.type = "image";
      task.image = { style: "overhead" };
    } else if (task.type === "image" && overheadView(task.prompt))
      task.image = { style: "overhead" };
  }
  if (out.length === 1 && ["text", "project", "map"].includes(out[0].type))
    return;
  return out;
}

export function lyricSubtitles(lyrics: string, seconds: number) {
  const lines = lyrics
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !/^\[.*\]$/.test(s));
  const stamp = (i: number) =>
    new Date(Math.round((seconds * 1000 * i) / lines.length))
      .toISOString()
      .slice(11, 23)
      .replace(".", ",");
  return lines
    .map((s, i) => [i + 1, stamp(i) + " --> " + stamp(i + 1), s, ""].join("\n"))
    .join("\n");
}

// Validate dependencies before starting any expensive work. A restored job
// may refer to a result deleted from Canvas or Studio since the checkpoint.
export function linkProblem(
  tasks: Task[],
  done: import("../queries/creative").Output[] = [],
) {
  for (const [i, task] of tasks.entries()) {
    const source = task?.fromStep;
    if (source === undefined || i < done.length) continue;
    const prior = tasks[source];
    const pixels =
      task.edit && !task.imageId && !task.additionalImageIds?.length;
    if (
      !Number.isSafeInteger(source) ||
      source < 0 ||
      source >= i ||
      !prior ||
      !["image", "map", "music", "sfx", "song"].includes(prior.type) ||
      !["image", "text", "music", "sfx", "song"].includes(task.type) ||
      (pixels && prior.type !== "image")
    )
      return (
        "Step " +
        (i + 1) +
        " needs a compatible earlier result. Remove it or rebuild this plan."
      );
    if (source < done.length) {
      const result = done[source];
      if (
        !(result?.map || result?.media?.prompt) ||
        (pixels && !result.images?.[0]?.png)
      )
        return (
          "Step " +
          (i + 1) +
          " needs the missing result from step " +
          (source + 1) +
          ". Restore the source or remove this step."
        );
    }
  }
}
