export const voiceLanguages = {
  auto: "Detect automatically",
  en: "English",
  sr: "Serbian",
  cs: "Czech",
  hr: "Croatian",
  de: "German",
  es: "Spanish",
  fr: "French",
  it: "Italian",
  pt: "Portuguese",
};
export const voiceSpeeds = [
  [120, "Very slow"],
  [140, "Slower"],
  [160, "Slightly slower"],
  [180, "Normal"],
  [200, "Slightly faster"],
  [220, "Faster"],
  [240, "Very fast"],
] as const;
export type VoiceSetting = "speaker" | "lang" | "speed";
export function voiceKey(setting: VoiceSetting, project?: string) {
  return "voice." + setting + (project ? "." + project : "");
}
export function voicePreferences(
  storage: Pick<Storage, "getItem">,
  project?: string,
) {
  const read = (key: VoiceSetting) => storage.getItem(voiceKey(key, project));
  const inherited = (key: VoiceSetting) => storage.getItem(voiceKey(key));
  const langs = [read("lang"), inherited("lang")];
  const speeds = [Number(read("speed")), Number(inherited("speed"))];
  return {
    speaker: read("speaker") ?? inherited("speaker") ?? "",
    lang: langs.find((v) => v && Object.hasOwn(voiceLanguages, v)) ?? "auto",
    speed: speeds.find((v) => voiceSpeeds.some(([n]) => n === v)) ?? 180,
    override:
      !!project &&
      (["lang", "speed", "speaker"] as const).some((key) => read(key) !== null),
  };
}
