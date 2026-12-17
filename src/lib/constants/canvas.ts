export const imageModels = [
  {
    id: "dreamshaper",
    name: "DreamShaper 8 LCM",
    bytes: 1_691_683_968,
    description: "Illustrated scenes and game assets.",
  },
  {
    id: "turbo",
    name: "SD-Turbo",
    bytes: 1_847_909_248,
    description: "Quick sketches and photo studies.",
  },
] as const;
export type ImageModel = (typeof imageModels)[number]["id"];

export const styles = {
  "No preset": "",
  Illustration:
    "digital painting, soft atmospheric lighting, rich colors, detailed illustration",
  "Game item":
    "single centered object, fantasy inventory icon, hand painted game asset, plain dark background",
  "Pixel art":
    "pixel art sprite, limited color palette, crisp edges, simple background",
  Landscape:
    "wide landscape, atmospheric perspective, cinematic lighting, detailed environment concept art",
} as const;

export const example = {
  prompt:
    "A brass lantern glowing on a mossy stone in a dark pine forest, fireflies, blue twilight",
  seed: 42,
};
