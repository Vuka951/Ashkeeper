export type Inference = {
  runtime: {
    context: number;
    threads: number;
    gpu_layers: number | null;
    idle: number;
  };
  max_tokens: number;
  temperature: number;
  top_p: number;
  top_k: number;
  repeat_penalty: number;
  seed: number | null;
};
export type Profile = Inference & { instructions: string };
export type Stats = {
  context: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  elapsed_ms: number;
  first_ms: number | null;
  tokens_per_second: number | null;
  dropped: number;
};
export const defaults: Profile = {
  runtime: { context: 4096, threads: 4, gpu_layers: null, idle: 600 },
  max_tokens: 1536,
  temperature: 0.65,
  top_p: 0.95,
  top_k: 40,
  repeat_penalty: 1,
  seed: null,
  instructions: "",
};
export const contexts = [2048, 4096, 8192, 16384, 32768];
export const ranges = {
  max_tokens: ["Maximum reply tokens", 64, 8192, 1],
  temperature: ["Temperature", 0, 2, 0.01],
  top_p: ["Top P", 0.01, 1, 0.01],
  top_k: ["Top K", 0, 200, 1],
  repeat_penalty: ["Repeat penalty", 0.5, 2, 0.01],
  seed: ["Seed", 0, 2147483647, 1],
  threads: ["CPU threads", 1, 64, 1],
  gpu_layers: ["GPU layers", 0, 256, 1],
  idle: ["Sleep after (seconds)", 30, 3600, 1],
} as const;
export type Numeric = keyof typeof ranges;
export function valid(profile: Profile) {
  if (
    !profile?.runtime ||
    !contexts.includes(profile.runtime.context) ||
    typeof profile.instructions !== "string" ||
    profile.instructions.length > 2000 ||
    profile.max_tokens > profile.runtime.context - 512
  )
    return false;
  const values = { ...profile, ...profile.runtime };
  return (Object.keys(ranges) as Numeric[]).every((k) => {
    const n = values[k];
    if (n === null) return k === "seed" || k === "gpu_layers";
    const [, min, max, step] = ranges[k];
    return (
      Number.isFinite(n) &&
      n >= min &&
      n <= max &&
      (step !== 1 || Number.isInteger(n))
    );
  });
}
export function readProfile(model: string): Profile {
  try {
    const saved = JSON.parse(
      localStorage.getItem("inference." + model) ?? "null",
    );
    if (valid(saved)) return saved;
  } catch {
    /* Fall back to the supported settings. */
  }
  return defaults;
}
