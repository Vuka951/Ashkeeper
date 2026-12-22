import { useSession, writeWork, readWork } from "./work";
import type { Project } from "./projects";
import { enqueue } from "./downloads";
import { useHistorySettings } from "./useHistorySettings";
import { invoke, Channel } from "@tauri-apps/api/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState, useEffect } from "react";
import {
  canvasPrompt,
  cleanRewrite,
  rewriteMessages,
  imageModels,
  plain,
  presets,
  type CanvasAsset,
  type ImageModel,
} from "../constants/canvas";
import type { Model } from "../types/chat";
import { reply, stop } from "./desktop";

type Status = {
  ready: boolean;
  installed: ImageModel[];

  checkpoints?: { id: string; title: string; bytes: number }[];
  community?: { id: string; title: string; bytes: number }[];
};
export type Preview = {
  thumbnail?: string;
  id: number;
  png: string;
  seconds: number;
};
export type Artwork = {
  id: number;
  created: number;
  seconds: number;
  thumbnail: string;
  request: Scene;
};
export type Reference = {
  regions?: { mask: string; prompt: string }[];
  reference: string;
  mask?: string;
  denoise: number;
  width: number;
  height: number;
};
export type Controls = {
  guide?: string;
  control?: string;
  size?: [number, number];
  denoise?: number;
  landscape?: boolean;
  portrait?: boolean;
  negative?: string;
  steps?: number;
  guidance?: number;
  strength?: number;
  second?: string;
  second_strength?: number;
};
export type Scene = {
  project?: string;
  controls?: Controls;
  lora?: "rousk" | "pira";
  description: string;
  preset: string;
  model_name: string;
  lora_name?: string;
  variant: ImageModel;

  checkpoint?: string;
  community?: string;
  prompt: string;
  seed: number;
  quick: boolean;
};

export async function renderImage(
  request: Scene,
  ephemeral = false,
  onFrame?: (png: string) => void,
) {
  const frames = new Channel<string>();
  if (onFrame) frames.onmessage = onFrame;
  try {
    return await invoke<Preview | null>("render_image", {
      request,
      ephemeral,
      frames,
      showFrames: !!onFrame,
    });
  } finally {
    frames.onmessage = () => {};
  }
}
export function useCanvas(enabled: boolean, project?: Project, home = false) {
  const settings = useHistorySettings("canvas", enabled);
  const status = useQuery({
    queryKey: ["canvas"],
    queryFn: () => invoke<Status>("canvas_status"),
    enabled,
    staleTime: 0,
  });
  const [progress, setProgress] = useState(0);
  const [selected, setSelected] = useState<ImageModel>();
  const [description, updateDescription] = useState("");
  const [presetName, setPresetName] = useState(plain);
  const [replacement, replace] = useState("");
  const [reference, setReference] = useState<Reference>();
  const [queue, queuePrompts] = useState("");
  const [failed, failures] = useState<{ request: Scene; error: string }[]>([]);
  const [position, advance] = useState(0);
  const skipped = useRef(new Set<number>());
  const [controls, configure] = useState<Controls>({});
  const [count, setCount] = useState(1);
  const [batch, setBatch] = useState<(Preview & Scene)[]>([]);
  const cancelled = useRef(false);
  const [quick, setQuick] = useState(false);
  const [seed, setSeed] = useState("");
  const [result, setResult] = useState<Preview & Scene>();
  const [stopping, setStopping] = useState(false);
  const preset = presets.find((p) => p.name === presetName)!;

  const [extra, setExtra] = useState<string>();

  const [checkpointId, setCheckpointId] = useState<string>();
  const scope = project?.id ?? "";
  type Job = { requests: Scene[]; ref?: Reference };
  const [paused, pause] = useState(false),
    hold = useRef(false),
    [resume, recover] = useState<Job>(),
    [jobError, warnJob] = useState(""),
    [started, start] = useState(0),
    [elapsed, tick] = useState(0),
    [order, sort] = useState(0);
  const resumeRef = useRef<Job | undefined>(undefined);
  useEffect(() => {
    if (!started) return;
    const id = setInterval(
      () => tick(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(id);
  }, [started]);
  useEffect(() => {
    let alive = true;
    recover(undefined);
    if (enabled)
      void readWork<Job>(scope, "render-queue").then(
        (v) => {
          if (alive && v?.requests?.length) recover(v);
        },
        (e) => warnJob(String(e)),
      );
    return () => {
      alive = false;
    };
  }, [scope, enabled]);
  const session = useSession(
    scope,
    "canvas",
    enabled || home,
    {
      replacement,
      description,
      presetName,
      reference,
      queue,
      controls,
      count,
      quick,
      seed,
      selected,
      extra,
      checkpointId,
    },
    (d) => {
      const style =
        presets.find(
          (p) => p.name === (d?.presetName ?? project?.workspace?.style),
        )?.name ?? plain;
      setPresetName(style);
      updateDescription(d?.description ?? "");
      replace(d?.replacement ?? "");
      setReference(d?.reference);
      queuePrompts(d?.queue ?? "");
      configure(d?.controls ?? {});
      setCount(d?.count ?? 1);
      setQuick(d?.quick ?? false);
      setSeed(d?.seed ?? "");
      setSelected(d?.selected);
      setExtra(d?.extra);
      setCheckpointId(d?.checkpointId);
      setBatch([]);
      setResult(undefined);
      failures([]);
    },
  );
  const checkpoints = status.data?.checkpoints ?? [];
  const checkpoint =
    checkpoints.find((m) => m.id === checkpointId) ??
    (!selected && preset.model !== "turbo" && !status.data?.installed.length
      ? checkpoints[0]
      : undefined);
  const xl = !!checkpoint?.id.startsWith("sdxl-");
  const compatible = (status.data?.community ?? []).filter((a) =>
    a.id.startsWith(xl ? "xladdon-" : "addon-"),
  );
  const community = compatible.find((a) => a.id === extra);
  function chooseImage(id: string) {
    if (xl !== id.startsWith("sdxl-")) setExtra(undefined);
    if (id === "turbo" || id === "dreamshaper") {
      selectAsset(id);
      return;
    }
    setSelected("dreamshaper");
    setCheckpointId(id);
    if (preset.model === "turbo") selectPreset(plain);
    setQuick(false);
  }
  function chooseCommunity(id: string) {
    if (id !== extra)
      configure({
        ...controls,
        strength: undefined,
        second: undefined,
        second_strength: undefined,
      });
    if (variant === "turbo") selectAsset("dreamshaper");
    else if (!checkpoint) setSelected("dreamshaper");
    setQuick(false);
    setExtra(id);
  }
  const variant =
    preset.model ?? selected ?? status.data?.installed[0] ?? "dreamshaper";
  const model = imageModels.find((m) => m.id === variant)!;
  const improve = useMutation({
    mutationFn: async (writer: Model) => {
      let text = "";
      const complete = await reply({
        model: writer.id,
        thinking: false,
        canvasPrompt: true,
        messages: rewriteMessages(description, preset),
        emit: (part) => {
          text += part;
        },
      });
      return complete ? cleanRewrite(text) : null;
    },
    onSettled: () => setStopping(false),
  });
  function setDescription(value: string) {
    if (!improve.isPending) improve.reset();
    updateDescription(value);
  }
  const download = useMutation({
    mutationFn: async (variant: CanvasAsset) => {
      setProgress(0);
      const m = imageModels.find((m) => m.id === variant)!;
      await enqueue(
        "download_image_model",
        { variant },
        m.name,
        m.bytes,
        setProgress,
      );
    },
    onSuccess: async (_, id) => {
      if (id === "dreamshaper" || id === "turbo")
        setSelected((current) => current ?? id);
      await status.refetch();
    },
  });
  const save = useMutation({
    mutationFn: () => invoke<boolean>("export_png", { id: result?.id }),
  });
  function restore(entry: Artwork, png: string, all: boolean) {
    const r = entry.request;
    const original = presets.find((p) => p.name === r.preset);
    const exact =
      original && canvasPrompt(r.description, original) === r.prompt;
    setDescription(exact ? r.description : r.prompt);
    setReference(undefined);
    queuePrompts("");
    setSeed(String(r.seed));
    setBatch([]);
    setCount(1);
    configure(all ? (r.controls ?? {}) : {});
    setPresetName(all && exact ? original.name : plain);
    setSelected(all ? r.variant : variant);
    setCheckpointId(all ? (r.checkpoint ?? undefined) : checkpoint?.id);
    setExtra(all ? (r.community ?? undefined) : community?.id);
    setQuick(all ? r.quick : false);
    setResult({ ...r, id: entry.id, seconds: entry.seconds, png });
    save.reset();
    generate.reset();
    improve.reset();
  }
  const openVariation = useMutation({
    mutationFn: async (item: Preview & Scene) => ({
      ...item,
      png: item.thumbnail
        ? await invoke<string>("canvas_image", { id: item.id })
        : item.png,
    }),
    onSuccess: (item) => {
      setResult(item);
      save.reset();
    },
  });
  function forget(id: number) {
    setBatch((items) => items.filter((i) => i.id !== id));
    if (result?.id === id) {
      setResult(undefined);
      save.reset();
      generate.reset();
    }
  }

  const prompts = queue
    .split("\n")
    .map((v) => v.trim())
    .filter(Boolean);
  const total = count * (prompts.length + 1);
  const generate = useMutation({
    mutationFn: async (requests: Scene[]) => {
      const original = resumeRef.current ? resumeRef.current.ref : reference;
      resumeRef.current = undefined;
      const checkpoint = async (requests: Scene[]) => {
        try {
          await writeWork(
            scope,
            "render-queue",
            requests.length ? { requests, ref: original } : null,
          );
        } catch (e) {
          warnJob(String(e));
        }
      };
      recover(undefined);
      start(Date.now());
      tick(0);
      warnJob("");
      hold.current = false;
      pause(false);
      skipped.current.clear();
      cancelled.current = false;
      failures([]);
      let succeeded = false;
      for (const [i, request] of requests.entries()) {
        advance(i + 1);
        if (skipped.current.has(i)) continue;
        await checkpoint(
          requests.slice(i).filter((_, j) => !skipped.current.has(i + j)),
        );
        while (hold.current && !cancelled.current)
          await new Promise((r) => setTimeout(r, 150));
        if (cancelled.current) {
          await checkpoint([]);
          return false;
        }
        let preview;
        try {
          preview = await renderImage(
            original
              ? {
                  ...request,
                  controls: {
                    ...request.controls,
                    reference: original.reference,
                    mask: original.mask,
                  } as Controls,
                }
              : request,
          );
          for (const [index, region] of (original?.regions ?? []).entries()) {
            if (!preview || cancelled.current) break;
            const pass = await renderImage({
              ...request,
              description: region.prompt,
              prompt: region.prompt,
              seed: (request.seed + index + 1) >>> 0,
              controls: {
                ...request.controls,
                guide: undefined,
                control: undefined,
                reference: preview.png,
                mask: region.mask,
              } as Controls,
            });
            preview = pass;
          }
        } catch (e) {
          failures((list) => [...list, { request, error: String(e) }]);
          continue;
        }
        succeeded = true;
        if (preview) {
          setBatch((items) => [
            ...items,
            { ...request, ...preview, png: preview.thumbnail ?? preview.png },
          ]);
          setResult({ ...request, ...preview });
          save.reset();
          try {
            localStorage.setItem(
              "canvas.time." + (request.checkpoint ?? request.variant),
              JSON.stringify({
                seconds: preview.seconds,
                steps:
                  request.controls?.steps ??
                  (request.checkpoint
                    ? 16
                    : request.quick || request.variant === "turbo"
                      ? 4
                      : 6),
              }),
            );
          } catch {
            /* Timing history is optional. */
          }
        }
        if (!preview) {
          await checkpoint([]);
          return false;
        }
      }
      await checkpoint([]);
      return succeeded || !cancelled.current;
    },
    onSettled: () => {
      start(0);
      pause(false);
      setStopping(false);
    },
  });
  const validSeed = !seed || (/^\d+$/.test(seed) && Number(seed) <= 4294967295);
  const missing =
    !checkpoint && !status.data?.installed.includes(variant)
      ? model
      : undefined;
  function selectPreset(name: string) {
    improve.reset();
    const target =
      presets.find((p) => p.name === name)?.model ??
      selected ??
      status.data?.installed[0];
    if (target === "turbo") {
      setExtra(undefined);
      setCheckpointId(undefined);
    }
    setPresetName(name);
    setQuick(false);
    if (!download.isPending) download.reset();
    if (!generate.isPending) generate.reset();
  }
  function selectAsset(id: CanvasAsset) {
    setCheckpointId(undefined);
    setSelected(id);
    if (id === "turbo" || xl) setExtra(undefined);
    selectPreset(plain);
  }
  const size =
    controls.size ??
    (controls.landscape
      ? xl
        ? [1216, 832]
        : [768, 512]
      : controls.portrait
        ? xl
          ? [832, 1216]
          : [512, 768]
        : xl
          ? [1024, 1024]
          : [512, 512]);
  const changed =
    reference && (size[0] !== reference.width || size[1] !== reference.height);
  const canRender = !!(
    !changed &&
    total <= 12 &&
    !openVariation.isPending &&
    description.trim() &&
    validSeed &&
    status.data?.ready &&
    !missing &&
    !improve.isPending &&
    !improve.data &&
    !generate.isPending &&
    !settings.saving &&
    !save.isPending
  );
  function render() {
    if (!canRender) return;
    const value = seed
      ? Number(seed)
      : crypto.getRandomValues(new Uint32Array(1))[0];
    const prompt = canvasPrompt(description, preset);
    cancelled.current = false;
    setBatch([]);
    const draft =
      !checkpoint && !community && variant === "dreamshaper" && quick;
    const second =
      community &&
      compatible.find((a) => a.id !== community.id && a.id === controls.second);
    const options: Controls = {
      size: controls.size ?? undefined,
      guide: reference ? controls.guide : undefined,
      control: reference && controls.guide ? controls.control : undefined,
      denoise: reference?.denoise,
      landscape: controls.landscape || undefined,
      portrait: controls.portrait || undefined,
      negative: controls.negative?.trim() || undefined,
      steps: draft ? undefined : (controls.steps ?? undefined),
      guidance: draft ? undefined : (controls.guidance ?? undefined),
      strength: community ? (controls.strength ?? undefined) : undefined,
      second: second?.id,
      second_strength: second
        ? (controls.second_strength ?? undefined)
        : undefined,
    };
    const base: Scene = {
      project: project?.id,
      controls: Object.values(options).some((v) => v != null)
        ? options
        : undefined,
      description,
      preset: preset.name,
      model_name: checkpoint?.title ?? model.name,
      lora_name: second
        ? community?.title + " + " + second.title
        : community?.title,
      prompt,
      variant,
      checkpoint: checkpoint?.id,
      community: community?.id,
      seed: value,
      quick: draft,
    };
    generate.mutate(
      [description, ...prompts].flatMap((description, i) =>
        Array.from({ length: count }, (_, j) => ({
          ...base,
          description,
          prompt: canvasPrompt(
            reference?.mask && replacement.trim()
              ? description + ", in the masked area: " + replacement.trim()
              : description,
            preset,
          ),
          seed: (value + i * count + j) >>> 0,
        })),
      ),
    );
  }
  async function cancel() {
    cancelled.current = true;
    setStopping(true);
    try {
      await stop();
    } finally {
      setStopping(false);
    }
  }
  return {
    selected,
    extra,
    checkpointId,
    scope,
    session,
    replacement,
    replace,
    reference,
    setReference,
    queue,
    queuePrompts,
    failed,
    total,
    position,
    changed,
    paused,
    order,
    elapsed,
    resume,
    jobError,
    restart: () => {
      if (resume) {
        resumeRef.current = resume;
        generate.mutate(resume.requests);
      }
    },
    discard: () => {
      void writeWork(scope, "render-queue", null).then(
        () => recover(undefined),
        (e) => warnJob(String(e)),
      );
    },
    togglePause: () => {
      hold.current = !hold.current;
      pause(hold.current);
    },
    promote: (i: number) => {
      const a = generate.variables;
      if (
        a &&
        i > position &&
        !skipped.current.has(i) &&
        !skipped.current.has(i - 1)
      ) {
        [a[i - 1], a[i]] = [a[i], a[i - 1]];
        sort((v) => v + 1);
      }
    },
    skip: (i: number) => skipped.current.add(i),
    controls,
    configure,
    count,
    setCount,
    batch,
    show: openVariation.mutate,
    openVariation,
    status,
    settings,
    restore,
    forget,
    progress,
    download,
    model,
    checkpoint,
    xl,
    compatible,
    checkpoints,
    chooseImage,
    selectAsset,
    community,
    chooseCommunity,
    clearCommunity: () => setExtra(undefined),

    description,
    improve,
    setDescription,
    preset,
    selectPreset,
    seed,
    setSeed,
    quick,
    setQuick,
    validSeed,
    result,
    save,
    generate,
    canRender,
    render,
    cancel,
    stopping,
    missing,
  };
}
export type CanvasState = ReturnType<typeof useCanvas>;
