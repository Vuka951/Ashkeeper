import { invoke } from "@tauri-apps/api/core";
import { enqueue } from "./downloads";
import type { Inventory, Step } from "../utils/setup";

export async function inspectSetup(): Promise<Inventory> {
  const [device, models, ready, books, voice, canvas, studio] =
    await Promise.all([
      invoke<Inventory["device"]>("setup_device"),
      invoke<Inventory["models"]>("models"),
      invoke<boolean>("ready"),
      invoke<Inventory["books"]>("shelves"),
      invoke<Inventory["voice"]>("voice_status"),
      invoke<Inventory["canvas"]>("canvas_status"),
      invoke<Inventory["studio"]>("studio_status"),
    ]);
  const vision: Inventory["vision"] = {};
  for (const m of models) {
    if (/^(Qwen3\.5-|SmolVLM-)/.test(m.name))
      vision[m.id] = await invoke("vision_status", { id: m.id });
  }
  return { device, models, ready, books, voice, canvas, studio, vision };
}
export async function installStep(
  step: Step,
  model: string | undefined,
  report: (bytes: number) => void,
  group?: string,
) {
  const { id, name, bytes } = step;
  switch (id) {
    case "2B":
    case "4B":
      return enqueue<string>(
        "download",
        { variant: id },
        name,
        bytes,
        report,
        group,
      );
    case "music":
    case "sfx":
      await enqueue("studio_install", { kind: id }, name, bytes, report, group);
      break;
    case "vision":
      if (!model) throw Error("Choose a chat model first.");
      await enqueue(
        "install_vision",
        { id: model },
        name.toLowerCase().includes("vision") ? name : "Vision · " + name,
        bytes,
        report,
        group,
      );
      break;
    case "dreamshaper":
    case "turbo":
      await enqueue(
        "download_image_model",
        { variant: id },
        name,
        bytes,
        report,
        group,
      );
      break;
    default:
      await enqueue(
        {
          python: "install_python",
          whisper: "download_whisper",
          kokoro: "download_kokoro",
          encoder: "install_encoder",
        }[id],
        {},
        name,
        bytes,
        report,
        group,
      );
  }
  return model;
}
