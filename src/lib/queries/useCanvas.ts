import { Channel, invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  canvasPrompt,
  cleanRewrite,
  rewriteMessages,
  imageModels,
  mapLoras,
  plain,
  presets,
  type CanvasAsset,
  type ImageModel,
  type Lora,
} from "../constants/canvas";
import type { Model } from "../types/chat";
import { reply, stop } from "./desktop";

type Status = {
  ready: boolean;
  installed: ImageModel[];
  loras: Lora[];
  checkpoints?: { id: string; title: string; bytes: number }[];
  community?: { id: string; title: string }[];
};
type Preview = { png: string; seconds: number };
type Scene = {
  variant: ImageModel;
  lora?: Lora;
  checkpoint?: string;
  community?: string;
  prompt: string;
  seed: number;
  quick: boolean;
};

export function useCanvas(enabled: boolean) {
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
  const [quick, setQuick] = useState(false);
  const [seed, setSeed] = useState("");
  const [result, setResult] = useState<Preview & Scene>();
  const [stopping, setStopping] = useState(false);
  const preset = presets.find((p) => p.name === presetName)!;
  const adapter = mapLoras.find((a) => a.id === preset.lora);
  const [extra, setExtra] = useState<string>();
  const community = status.data?.community?.find((a) => a.id === extra);
  const [checkpointId, setCheckpointId] = useState<string>();
  const checkpoints = status.data?.checkpoints ?? [];
  const checkpoint =
    checkpoints.find((m) => m.id === checkpointId) ??
    (!selected && preset.model !== "turbo" && !status.data?.installed.length
      ? checkpoints[0]
      : undefined);
  function chooseImage(id: string) {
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
    if (checkpoint) selectPreset(plain);
    else selectAsset("dreamshaper");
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
      const channel = new Channel<number>();
      channel.onmessage = setProgress;
      await invoke("download_image_model", { variant, progress: channel });
    },
    onSuccess: async (_, id) => {
      if (id === "dreamshaper" || id === "turbo")
        setSelected((current) => current ?? id);
      await status.refetch();
    },
  });
  const save = useMutation({ mutationFn: () => invoke<boolean>("export_png") });
  const generate = useMutation({
    mutationFn: async (request: Scene) => {
      const preview = await invoke<Preview | null>("render_image", { request });
      if (preview) {
        setResult({ ...request, ...preview });
        save.reset();
        try {
          localStorage.setItem(
            "canvas.time." + (request.checkpoint ?? request.variant),
            JSON.stringify({
              seconds: preview.seconds,
              steps: request.checkpoint
                ? 16
                : request.quick || request.variant === "turbo"
                  ? 4
                  : 6,
            }),
          );
        } catch {
          /* Timing history is optional. */
        }
      }
      return !!preview;
    },
    onSettled: () => {
      setStopping(false);
    },
  });
  const validSeed = !seed || (/^\d+$/.test(seed) && Number(seed) <= 4294967295);
  const missing =
    !checkpoint && !status.data?.installed.includes(variant)
      ? model
      : adapter && !status.data?.loras.includes(adapter.id)
        ? adapter
        : undefined;
  function selectPreset(name: string) {
    improve.reset();
    setExtra(undefined);
    if (presets.find((p) => p.name === name)?.model === "turbo")
      setCheckpointId(undefined);
    setPresetName(name);
    setQuick(false);
    if (!download.isPending) download.reset();
    if (!generate.isPending) generate.reset();
  }
  function selectAsset(id: CanvasAsset) {
    if (id === "dreamshaper" || id === "turbo") {
      setCheckpointId(undefined);
      setSelected(id);
      selectPreset(plain);
    } else {
      selectPreset(mapLoras.find((a) => a.id === id)!.preset);
    }
  }
  const canRender = !!(
    description.trim() &&
    validSeed &&
    status.data?.ready &&
    !missing &&
    !improve.isPending &&
    !improve.data &&
    !generate.isPending &&
    !save.isPending
  );
  function render() {
    if (!canRender) return;
    const value = seed
      ? Number(seed)
      : crypto.getRandomValues(new Uint32Array(1))[0];
    const prompt = canvasPrompt(description, preset);
    generate.mutate({
      prompt,
      variant,
      lora: preset.lora,
      checkpoint: checkpoint?.id,
      community: community?.id,
      seed: value,
      quick:
        !checkpoint &&
        !community &&
        !adapter &&
        variant === "dreamshaper" &&
        quick,
    });
  }
  async function cancel() {
    setStopping(true);
    try {
      await stop();
    } finally {
      setStopping(false);
    }
  }
  return {
    status,
    progress,
    download,
    model,
    checkpoint,
    checkpoints,
    chooseImage,
    selectAsset,
    community,
    chooseCommunity,
    adapter,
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
