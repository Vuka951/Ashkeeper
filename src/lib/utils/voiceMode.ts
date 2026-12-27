export type VoiceMode = "continuous" | "once" | "text";
export function voiceMode(
  mode: VoiceMode,
  playback: boolean,
  overlap: boolean,
  followup: boolean,
) {
  const active = playback ? mode : "text";
  const single = active !== "continuous";
  return {
    active,
    single,
    read: active !== "text",
    overlap: !single && overlap,
    followup: !single && followup,
  };
}
