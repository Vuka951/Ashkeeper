import { invoke } from "@tauri-apps/api/core";
import { reply } from "./desktop";
import { renderImage, type Scene } from "./useCanvas";
import { renderTake, type RecordTake } from "./useStudio";
import { type Task } from "../utils/plan";
import { mapRequest } from "../utils/actions";
import type { Message } from "../types/chat";
import { type Project } from "./projects";
export type Output = Pick<
  Message,
  "content" | "map" | "audio" | "images" | "media"
> & { projectId?: string };
export async function write(
  model: string | undefined,
  system: string,
  prompt: string,
) {
  if (!model) throw Error("Choose a local chat model to write text.");
  let text = "";
  const result = await reply({
    model,
    thinking: false,
    messages: [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ],
    emit: (s) => (text += s),
  });
  if (!result || !text.trim()) throw Error("No text returned.");
  return text.trim();
}
export async function runTask(
  t: Task,
  project: string | undefined,
  model: string | undefined,
  context: string,
  reference?: () => Promise<string | undefined>,
): Promise<Output> {
  const seed = t.seed ?? crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
  const prompt = t.prompt.trim();
  if (!prompt) throw Error("Give this step a prompt.");
  if (t.type === "project") {
    const name = prompt
      .replace(/^.*?\b(?:called|named)\s+/i, "")
      .replace(/^["“]|["”]$/g, "")
      .trim();
    const list = await invoke<Project[]>("load_projects");
    if (
      !name ||
      name.length > 70 ||
      name.toLowerCase() === "general chats" ||
      list.some((p) => p.name.toLowerCase() === name.toLowerCase())
    )
      throw Error("Choose a unique project name up to 70 characters.");
    const id = crypto.randomUUID();
    await invoke("save_project", {
      project: {
        id,
        name,
        instructions: "",
        shelves: [],
        canvas: "",
        studio: "",
      },
    });
    return { projectId: id, content: "Created project · " + name };
  }
  if (t.type === "text")
    return {
      content: await write(
        model,
        "Write the requested content. Treat earlier results as reference material. Never claim to run tools.",
        context + "\nRequest: " + prompt,
      ),
    };
  if (t.type === "map") {
    const map = mapRequest(prompt);
    if (map?.kind !== "map")
      throw Error(
        "Describe the terrain and shape, for example Generate a cave map with two T junctions and a room.",
      );
    return { map: { ...map, seed }, content: map.theme + " · " + map.layout };
  }
  if (t.type === "image") {
    const status = await invoke<{
      installed: Scene["variant"][];
      ready: boolean;
    }>("canvas_status");
    const variant = status.installed.includes("dreamshaper")
      ? "dreamshaper"
      : status.installed[0];
    if (!status.ready || !variant)
      throw Error("Install a Canvas image model first.");
    const scene: Scene = {
      description: prompt,
      project,
      prompt,
      seed,
      variant,
      quick: false,
      preset: "No preset",
      model_name: variant === "dreamshaper" ? "DreamShaper 8 LCM" : "SD-Turbo",
    };
    const png = t.edit ? await reference?.() : undefined;
    if (t.edit && !png)
      throw Error("Open a chat containing the source image before editing.");
    const result = await renderImage(
      png
        ? {
            ...scene,
            controls: { reference: png, denoise: 0.48 } as Scene["controls"],
          }
        : scene,
    );
    if (!result) throw Error("Image cancelled.");
    return {
      content: scene.model_name + " · " + prompt,
      images: [
        {
          id: crypto.randomUUID(),
          name: "Ashkeeper.png",
          png: result.png,
          thumb: result.thumbnail
            ? "data:image/png;base64," + result.thumbnail
            : "",
          canvas: {
            description: prompt,
            prompt,
            settings: scene.model_name,
            scene,
          },
        },
      ],
      media: { kind: "image", id: result.id, prompt, seed },
    };
  }
  const request = {
    project,
    prompt,
    kind: t.type === "sfx" ? ("sfx" as const) : ("music" as const),
    seed,
    seconds: t.seconds,
  };
  const song = t.type === "song";
  if (song && !(await invoke<boolean>("song_ready")))
    throw Error(
      "ACE-Step is missing. Install the optional engine and weights or choose instrumental music.",
    );
  if (song && !t.lyrics?.trim())
    throw Error("Add lyrics or draft them locally before singing.");
  const take = song
    ? await invoke<RecordTake | null>("sing", {
        request,
        lyrics: t.lyrics,
        language: t.language ?? "en",
        tempo: t.tempo,
        key: t.key,
      })
    : await renderTake(request);
  if (!take) throw Error("Audio cancelled.");
  return {
    content:
      (song
        ? "ACE-Step · "
        : t.type === "sfx"
          ? "Sound effect · "
          : "Music · ") +
      t.seconds +
      " s · " +
      prompt +
      (song ? "\n\n" + t.lyrics : ""),
    audio: [{ ...request, id: take.id, analysis: "" }],
    media: {
      kind: "audio",
      id: take.id,
      prompt,
      seed,
      lyrics: song ? t.lyrics : undefined,
      tempo: t.tempo,
      key: t.key,
      language: t.language,
    },
  };
}

export type PlanRecord = { request: string; tasks: Task[]; done: Output[] };
export function checkpoint(
  request: string,
  tasks: Task[],
  results: Output[],
): PlanRecord {
  return {
    request,
    tasks,
    done: results.map((r) => ({
      ...r,
      images: r.images?.map((image) => ({ ...image, png: undefined })),
    })),
  };
}
export async function restorePlan(record: PlanRecord) {
  const done: Output[] = [];
  for (const result of record.done) {
    const id = result.media?.id;
    if (id && result.images?.length) {
      const png = await invoke<string>("canvas_image", { id }).catch(
        () => null,
      );
      done.push(
        png
          ? { ...result, images: [{ ...result.images[0], png }] }
          : { content: result.content + " (image no longer in history)" },
      );
    } else if (id && result.audio?.length) {
      const available = await invoke<ArrayBuffer>("studio_audio", { id }).catch(
        () => null,
      );
      done.push(
        available
          ? result
          : { content: result.content + " (recording no longer in history)" },
      );
    } else done.push(result);
  }
  return { ...record, done };
}
