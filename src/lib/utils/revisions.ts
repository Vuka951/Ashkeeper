import type { Scene } from "../queries/useCanvas";
import { canvasPrompt, plain, presets } from "../constants/canvas";

export function sceneLabel(r: Scene) {
  return [
    r.model_name || r.variant,
    r.preset,
    r.lora_name,
    "Seed " + r.seed,
    r.quick ? "Quick draft" : "",
    r.controls?.landscape
      ? "Landscape"
      : r.controls?.portrait
        ? "Portrait"
        : "",
    r.controls?.steps && r.controls.steps + " steps",
    r.controls?.guidance && "CFG " + r.controls.guidance,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function revisedScene(original: Scene, text: string): Scene {
  const preset = presets.find((p) => p.name === original.preset);
  const description = text.trim();
  // Keep the original framing unless the rewrite already includes it.
  const apply =
    preset &&
    canvasPrompt(original.description || "", preset) === original.prompt &&
    ![preset.prefix, preset.suffix].some(
      (part) => part && description.includes(part),
    );
  return {
    ...original,
    description,
    preset: apply ? preset.name : plain,
    prompt: apply ? canvasPrompt(description, preset) : description,
  };
}

export type Suggestion = { image?: number; text: string };
export function suggestions(reply: string, audio = false): Suggestion[] {
  const lines = (
    audio
      ? reply.replace(
          /([.?!])\s+(?=(?:\*\*)?(?:improved|revised|suggested) (?:audio |studio )?prompt:)/gi,
          "$1\n",
        )
      : reply
  ).split(/\r?\n/);
  const found: Suggestion[] = [];
  let image: number | undefined;
  let pending = false;
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line) continue;
    const heading = (
      audio
        ? line
            .replace(/\b(?:take|clip|audio)\s*#?(\d+)\b/gi, "Image $1")
            .replace(/\b(?:studio|audio|music|sfx) prompt\b/gi, "prompt")
        : line
    )
      .replace(/^[#>*\s-]+/, "")
      .replace(/\*\*/g, "");
    const number = heading.match(/^(?:\d+[.)]\s*)?image\s*#?(\d+)\b/i);
    if (number) {
      image = Number(number[1]);
      pending = false;
    }
    const label = heading.match(
      /^(?:image\s*#?\d+\s*[-:–—]\s*)?(?:\d+[.)]\s*)?(?:(?:one|an|the|suggested|new|revised|improved|better|rewritten|image|updated|enhanced)\s+)*prompt\b(?:\s+(?:for\s+)?(?:image\s*)?#?(\d+))?\s*[:–—-]?\s*(.*)$/i,
    );
    if (label) {
      if (label[1]) image = Number(label[1]);
      line = label[2];
      pending = true;
      if (!line) continue;
    }
    if (line.startsWith("~~~") || line.startsWith("\x60\x60\x60")) {
      const fence = line.slice(0, 3);
      const body = [];
      while (++i < lines.length && !lines[i].trim().startsWith(fence))
        body.push(lines[i]);
      line = body.join("\n");
    } else if (line.startsWith(">")) {
      while (lines[i + 1]?.trim().startsWith(">"))
        line += " " + lines[++i].trim().slice(1).trim();
      line = line.slice(1);
    } else if (!pending) continue;
    const text = line
      .trim()
      .replace(/^["“\x60]|["”\x60]$/g, "")
      .trim();
    if (text) {
      const cleaned = audio
        ? text.replace(
            /^Stable Audio 3 Small-(Music|SFX)\s*·\s*\d+\s*s\s*·\s*/i,
            "",
          )
        : text;
      if (cleaned) found.push({ image, text: cleaned });
    }
    pending = false;
  }
  return found.length ? found : [{ text: reply.trim() }];
}
