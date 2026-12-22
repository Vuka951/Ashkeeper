import { useSession } from "./work";
import type { Project } from "./projects";
import { enqueue } from "./downloads";
import { useHistorySettings } from "./useHistorySettings";
import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState, useEffect } from "react";
import { cleanRewrite } from "../constants/canvas";
import type { Model } from "../types/chat";
import { reply, stop } from "./desktop";

import { scenes } from "../constants/studio";
export type Kind = "music" | "sfx";
type Status = {
  supported: boolean;
  runtime: boolean;
  music: number;
  sfx: number;
};
type Take = {
  project?: string;
  kind: Kind;
  prompt: string;
  seconds: number;
  seed: number;
};
export type RecordTake = Take & {
  transient?: string;
  id: number;
  created: number;
  elapsed: number;
};
export type Clip = RecordTake & {
  url: string;
  peaks: number[];
  elapsed: number;
};

// The native worker writes stereo 16-bit PCM with a 44-byte WAV header.
export function waveform(wav: ArrayBuffer) {
  const pcm = new Int16Array(wav, 44);
  const bins = 160;
  return Array.from({ length: bins }, (_, i) => {
    let peak = 0;
    for (
      let j = Math.floor((i * pcm.length) / bins);
      j < Math.floor(((i + 1) * pcm.length) / bins);
      j++
    )
      peak = Math.max(peak, Math.abs(pcm[j]));
    return Math.sqrt(peak / 32768);
  });
}

export function renderTake(request: Take, ephemeral = false) {
  return invoke<RecordTake | null>("studio_render", { request, ephemeral });
}
export function useStudio(enabled: boolean, project?: Project, home = false) {
  const settings = useHistorySettings("studio", enabled);
  const status = useQuery({
    queryKey: ["studio"],
    queryFn: () => invoke<Status>("studio_status"),
    enabled,
    staleTime: 0,
  });
  const [kind, setKind] = useState<Kind>("music");
  useEffect(() => {
    setKind(project?.workspace?.kind || "music");
  }, [project?.id, project?.workspace?.kind]);
  const [prompt, updatePrompt] = useState("");
  const [duration, setDuration] = useState("30");
  const [seed, setSeed] = useState("");
  const [clip, setClip] = useState<Clip>();
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );
  const install = useMutation({
    mutationFn: (kind: Kind) =>
      enqueue(
        "studio_install",
        { kind },
        kind === "music" ? "Studio · Music" : "Studio · Sound effects",
        status.data?.[kind] ?? 0,
        () => {},
      ),
    onSettled: async () => {
      await status.refetch();
    },
  });
  const history = useQuery({
    queryKey: ["studio-history"],
    enabled,
    queryFn: () => invoke<RecordTake[]>("studio_history"),
  });
  const save = useMutation({
    mutationFn: () => invoke<boolean>("studio_save", { id: clip?.id }),
  });
  async function load(take: RecordTake) {
    const wav = await invoke<ArrayBuffer>("studio_audio", { id: take.id });
    const peaks = waveform(wav);
    setClip({
      ...take,
      peaks,
      url: URL.createObjectURL(new Blob([wav], { type: "audio/wav" })),
    });
    save.reset();
  }
  const [count, batch] = useState(1),
    [position, advance] = useState(1);
  const scope = project?.id ?? "";
  const session = useSession(
    scope,
    "studio",
    enabled || home,
    { kind, prompt, duration, seed, count },
    (d) => {
      setKind(d?.kind || project?.workspace?.kind || "music");
      updatePrompt(d?.prompt ?? "");
      setDuration(d?.duration ?? "30");
      setSeed(d?.seed ?? "");
      batch(d?.count ?? 1);
      setClip(undefined);
    },
  );
  const abort = useRef(false);
  const [saved, store] = useState<Take[]>(() =>
    JSON.parse(localStorage.getItem("studio.templates") ?? "[]"),
  );
  function templates(items: Take[]) {
    store(items);
    localStorage.setItem("studio.templates", JSON.stringify(items));
  }
  const render = useMutation({
    mutationFn: async (request: Take) => {
      abort.current = false;
      for (let i = 0; i < count; i++) {
        if (abort.current) return false;
        advance(i + 1);
        const take = await renderTake({
          ...request,
          seed: (request.seed + i) % 2147483648,
        });
        if (!take) return false;
        void history.refetch();
        await load(take);
      }
      return true;
    },
  });
  const restore = useMutation({
    mutationFn: async (t: RecordTake) => {
      await load(t);
      setPrompt(t.prompt);
      setSeed(String(t.seed));
      setDuration(String(t.seconds));
      setKind(t.kind);
      render.reset();
      install.reset();
    },
  });
  const remove = useMutation({
    mutationFn: async (id: number) => {
      await invoke("studio_delete", { id });
      if (clip?.id === id) {
        setClip(undefined);
        save.reset();
      }
      await history.refetch();
    },
  });
  const improve = useMutation({
    mutationFn: async (writer: Model) => {
      let text = "";
      const complete = await reply({
        model: writer.id,
        thinking: false,
        canvasPrompt: true,
        messages: [
          {
            role: "system",
            content: [
              "Rewrite the user's description as a single audio generation prompt. Keep their subject, mood, sounds and exclusions.",
              kind === "music"
                ? "Add musical detail about instruments, rhythm and tempo."
                : "Describe sound sources, distance and timing. Avoid adding music unless requested.",
              "Fit the sound into " +
                duration +
                " seconds. Return only the revised prompt, under 45 words, in the user's language.",
            ].join(" "),
          },
          { role: "user", content: prompt.trim() },
        ],
        emit: (part) => {
          text += part;
        },
      });
      return complete ? cleanRewrite(text) : null;
    },
  });
  function setPrompt(value: string) {
    improve.reset();
    updatePrompt(value);
  }
  const busy =
    settings.saving ||
    restore.isPending ||
    remove.isPending ||
    improve.isPending ||
    render.isPending ||
    save.isPending ||
    install.isPending;
  const validDuration =
    /^\d+$/.test(duration) && +duration >= 1 && +duration <= 120;
  const validSeed = seed === "" || (/^\d+$/.test(seed) && +seed <= 2147483647);
  function generate() {
    if (busy || !validDuration || !validSeed || !prompt.trim()) return;
    render.mutate({
      project: project?.id,
      prompt: prompt.trim(),
      kind,
      seconds: +duration,
      seed:
        seed === ""
          ? crypto.getRandomValues(new Uint32Array(1))[0] >>> 1
          : +seed,
    });
  }
  function example(scene: (typeof scenes)[number]) {
    install.reset();
    setKind(scene.kind);
    setPrompt(scene.prompt);
    setDuration(String(scene.seconds));
    setSeed("2718");
    render.reset();
  }
  return {
    scope,
    session,
    status,
    settings,
    history,
    restore,
    remove,
    improve,
    kind,
    setKind,
    prompt,
    setPrompt,
    duration,
    setDuration,
    seed,
    setSeed,
    clip,
    example,
    install,
    render,
    save,
    generate,
    busy,
    validDuration,
    validSeed,
    cancel: () => {
      abort.current = true;
      return stop();
    },
    count,
    batch,
    position,
    saved,
    saveTemplate: () =>
      templates([
        ...saved,
        { kind, prompt, seconds: +duration, seed: Number(seed || 0) },
      ]),
    removeTemplate: (i: number) => templates(saved.filter((_, j) => i !== j)),
    useTemplate: (t: Take) => {
      setKind(t.kind);
      setPrompt(t.prompt);
      setDuration(String(t.seconds));
      setSeed(String(t.seed));
    },
  };
}
export type StudioState = ReturnType<typeof useStudio>;
