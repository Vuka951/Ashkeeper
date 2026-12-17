import { Channel, invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { imageModels, styles, type ImageModel } from "../constants/canvas";
import { stop } from "./desktop";

type Status = { ready: boolean; installed: ImageModel[] };
type Preview = { png: string; seconds: number };
type Scene = {
  variant: ImageModel;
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
  const [description, setDescription] = useState("");
  const [style, setStyle] = useState<keyof typeof styles>("No preset");
  const [quick, setQuick] = useState(false);
  const [seed, setSeed] = useState("");
  const [result, setResult] = useState<Preview & Scene>();
  const [stopping, setStopping] = useState(false);
  const variant = selected ?? status.data?.installed[0] ?? "dreamshaper";
  const model = imageModels.find((m) => m.id === variant)!;
  const download = useMutation({
    mutationFn: async (variant: ImageModel) => {
      setProgress(0);
      const channel = new Channel<number>();
      channel.onmessage = setProgress;
      await invoke("download_image_model", { variant, progress: channel });
    },
    onSuccess: async (_, id) => {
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
      }
      return !!preview;
    },
    onSettled: () => {
      setStopping(false);
    },
  });
  const validSeed = !seed || (/^\d+$/.test(seed) && Number(seed) <= 4294967295);
  const installed = status.data?.installed.includes(variant);
  const canRender = !!(
    description.trim() &&
    validSeed &&
    status.data?.ready &&
    installed &&
    !generate.isPending &&
    !save.isPending
  );
  function render() {
    if (!canRender) return;
    const value = seed
      ? Number(seed)
      : crypto.getRandomValues(new Uint32Array(1))[0];
    const prompt = [description.trim(), styles[style]]
      .filter(Boolean)
      .join(", ");
    generate.mutate({
      prompt,
      variant,
      seed: value,
      quick: variant === "dreamshaper" && quick,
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
    setSelected,
    description,
    setDescription,
    style,
    setStyle,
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
    installed,
  };
}
export type CanvasState = ReturnType<typeof useCanvas>;
