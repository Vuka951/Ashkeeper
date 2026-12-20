import { invoke } from "@tauri-apps/api/core";
import {
  useMutation,
  useQuery,
  useQueryClient,
  useIsMutating,
} from "@tanstack/react-query";
import { useState } from "react";
import { installStep } from "./setup";
import type { Inventory, Step } from "../utils/setup";
import { label } from "../utils/models";

type Files = {
  linked: string[];
  sizes: Record<string, number>;
  vision: { id: string; name: string; model: string | null; bytes: number }[];
};
export type Asset = {
  id: string;
  kind: "encoder" | "vision" | "music" | "sfx" | "whisper" | "kokoro";
  name: string;
  feature: string;
  disk: number;
  download: number;
  installed: boolean;
  model?: string;
  blocked?: string;
  python?: number;
};
async function readAssets() {
  const [files, studio, voice, device] = await Promise.all([
    invoke<Files>("model_assets"),
    invoke<Inventory["studio"]>("studio_status"),
    invoke<Inventory["voice"]>("voice_status"),
    invoke<Inventory["device"]>("setup_device"),
  ]);
  const { sizes } = files;
  const python = device.python ? 0 : (device.package ?? 0);
  const requiresPython =
    !device.python && !device.package ? "Requires Python 3.12" : undefined;
  const items: Asset[] = [
    {
      id: "encoder",
      kind: "encoder",
      name: "Qwen3 Embedding 0.6B",
      feature: "Library search",
      disk: sizes.encoder,
      download: 639150592,
      installed: sizes.encoder === 639150592,
    },
    ...files.vision.map((v) => ({
      id: v.id,
      kind: "vision" as const,
      name: label(v.name),
      feature: "Vision",
      disk: sizes[v.id],
      download: v.bytes,
      model: v.model ?? undefined,
      installed: sizes[v.id] === v.bytes,
      blocked: v.model ? undefined : "Matching chat model missing",
    })),
    {
      id: "whisper",
      kind: "whisper",
      name: "Whisper Base",
      feature: "Dictation",
      disk: sizes.whisper,
      download: 147951465,
      installed: voice.model,
      blocked: voice.whisper ? undefined : "Requires the speech engine",
    },
    {
      id: "kokoro",
      kind: "kokoro",
      name: "Kokoro",
      feature: "Emma and Michael",
      disk: sizes.kokoro,
      download: 349886476,
      installed: voice.kokoro,
      python,
      blocked: requiresPython,
    },
    ...(["music", "sfx"] as const).map((kind) => ({
      id: kind,
      kind,
      name: kind === "music" ? "Small-Music" : "Small-SFX",
      feature: kind === "music" ? "Music" : "Sound effects",
      disk: sizes[kind],
      download: studio[kind],
      installed: studio.runtime && studio[kind] === 0,
      python: studio.runtime ? 0 : python,
      blocked: !studio.supported
        ? "Requires Apple silicon"
        : studio.runtime
          ? undefined
          : requiresPython,
    })),
  ];
  return {
    items,
    shared: sizes.shared,
    linked: files.linked,
    free: device.free,
    sharedMissing: studio.shared ?? 0,
    studioRuntime: studio.runtime,
    total: Object.values(sizes).reduce((a, b) => a + b, 0),
  };
}
export const assetKeys = [
  "model-assets",
  "setup",
  "books",
  "studio",
  "voice",
  "vision",
];
export function useAssets() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["model-assets"],
    queryFn: readAssets,
    retry: false,
    gcTime: 0,
  });
  const [progress, setProgress] = useState(0);
  const mutationKey = ["asset-install"];
  const busy = useIsMutating({ mutationKey }) > 0;
  const install = useMutation({
    mutationKey,
    mutationFn: async (item: Asset) => {
      const step: Step = {
        id: item.kind,
        name: item.name,
        bytes: item.download,
        installed: false,
      };
      setProgress(0);
      if (item.python)
        await installStep(
          { ...step, id: "python", bytes: item.python },
          undefined,
          () => {},
        );
      await installStep(step, item.model, setProgress);
    },
    onSettled: () =>
      Promise.all(
        assetKeys.map((key) => client.invalidateQueries({ queryKey: [key] })),
      ),
  });
  return { query, install, busy, progress };
}
