import type { Model } from "../types/chat";

export const quickDownloads = [
  {
    variant: "2B",
    name: "Qwen 3.5 2B",
    bytes: 1_280_835_840,
    description: "Quick answers and drafts. A good fit for 8 GB of memory.",
  },
  {
    variant: "4B",
    name: "Qwen 3.5 4B",
    bytes: 2_740_937_888,
    description: "More detail for code and explanations. Uses more memory.",
  },
] as const;
export type Variant = (typeof quickDownloads)[number]["variant"];

export function installedModel(models: Model[], variant: Variant) {
  return models.find(
    (model) =>
      model.name.toLowerCase() ===
      ("Qwen3.5-" + variant + "-Q4_K_M").toLowerCase(),
  );
}
