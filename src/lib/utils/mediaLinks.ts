import type { Artwork } from "../queries/useCanvas";
import type { RecordTake } from "../queries/useStudio";
type Link = {
  art?: string;
  image?: number;
  music?: number;
  ambience?: number;
  cues: number[];
};
type Choice = { label: string; change: Partial<Link> };

// Validate against the same filtered records shown in the manual selectors.
// Imported artwork has no library ID. Keep its explicit replacement workflow.
export function sceneLinks(
  asset: Artwork | RecordTake,
  entry: Link,
  images: Artwork[],
  audio: RecordTake[],
): Choice[] {
  const id = asset.id;
  if ("request" in asset) {
    if (
      !images.some((item) => item.id === id) ||
      entry.art ||
      entry.image === id
    )
      return [];
    return [
      {
        label: entry.image ? "Replace image" : "Set image",
        change: { image: id },
      },
    ];
  }
  if (!audio.some((item) => item.id === id)) return [];
  const choices: Choice[] = [];
  if (entry.music !== id)
    choices.push({
      label: entry.music ? "Replace music" : "Music",
      change: { music: id },
    });
  if (entry.ambience !== id)
    choices.push({
      label: entry.ambience ? "Replace ambience" : "Ambience",
      change: { ambience: id },
    });
  if (!entry.cues.includes(id))
    choices.push({ label: "Add cue", change: { cues: [...entry.cues, id] } });
  return choices;
}
