import { Channel, invoke } from "@tauri-apps/api/core";
import { download } from "./desktop";
import type { Inventory, Step } from "../utils/setup";
import { installedModel } from "../constants/downloads";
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
  for (const size of ["2B", "4B"] as const) {
    const m = installedModel(models, size);
    if (m) vision[m.id] = await invoke("vision_status", { id: m.id });
  }
  return { device, models, ready, books, voice, canvas, studio, vision };
}
export async function installStep(
  step: Step,
  model: string | undefined,
  report: (bytes: number) => void,
) {
  const progress = new Channel<number>(report);
  const id = step.id;
  switch (id) {
    case "2B":
    case "4B":
      return download(id, report);
    case "music":
    case "sfx":
      await invoke("studio_install", { kind: id });
      break;
    case "vision":
      if (!model) throw Error("Choose a chat model first.");
      await invoke("install_vision", { id: model, progress });
      break;
    case "dreamshaper":
    case "turbo":
      await invoke("download_image_model", { variant: id, progress });
      break;
    default:
      await invoke(
        {
          python: "install_python",
          whisper: "download_whisper",
          kokoro: "download_kokoro",
          encoder: "install_encoder",
        }[id],
        { progress },
      );
  }
  return model;
}
