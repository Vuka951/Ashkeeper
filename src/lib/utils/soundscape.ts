export type SoundLayer = "Score" | "Ambience" | "Cue";

// Expand only an explicit tool selection. The model describes each layer,
// while clip lengths, gains and timing remain validated by the app.
export function arrangeSoundscape<T extends { args: string; seconds: number }>(
  step: T,
) {
  const parts = step.args.split("|").map((p) => p.trim());
  if (parts.length !== 3 || parts.some((p) => !p))
    throw Error(
      "Describe the music, ambience and one sound effect separately using |.",
    );
  const seconds = step.seconds || 20;
  return (["Score", "Ambience", "Cue"] as const).map((layerRole, i) => ({
    ...step,
    tool: i === 0 ? "music" : "sfx",
    args: parts[i],
    layerRole,
    seconds:
      i === 2 ? Math.min(4, Math.max(1, Math.floor(seconds / 4))) : seconds,
  }));
}

export function layerTiming(
  layer: SoundLayer | undefined,
  seconds: number,
  span: number,
) {
  switch (layer) {
    case "Score":
      return { level: 60, start: 0, loop: true };
    case "Ambience":
      return { level: 30, start: 0, loop: true };
    case "Cue":
      return {
        level: 70,
        start: Math.round(Math.max(0, span - seconds) * 0.4 * 10) / 10,
        loop: false,
      };
    default:
      return { level: 80, start: 0, loop: true };
  }
}
