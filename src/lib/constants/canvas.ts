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

export type CanvasAsset = ImageModel;
export const plain = "No preset";

type Setting = {
  name: string;
  model?: ImageModel;
  prefix?: string;
  suffix?: string;
  example?: string;
};

export const presets: Setting[] = [
  { name: plain },
  {
    name: "Overhead illustration",
    model: "dreamshaper",
    suffix: "orthographic view from directly above, clear silhouettes",
    example: "A country house between an orchard and a walled garden",
  },
  {
    name: "Fantasy illustration",
    example:
      "A brass key in the snow outside the lantern-lit Hearthside Tavern",
    model: "dreamshaper",
    suffix:
      "digital painting, soft atmospheric lighting, rich colors, detailed illustration",
  },
  {
    name: "Inventory items",
    model: "dreamshaper",
    suffix:
      "single centered object, fantasy inventory icon, hand painted game asset, plain dark background",
    example: "A crystal bottle of emerald potion with a gold rim",
  },
  {
    name: "Pixel art",
    model: "turbo",
    suffix:
      "pixel art sprite, limited color palette, crisp edges, simple background",
    example: "A little lighthouse on a rocky island",
  },
  {
    name: "Character portraits",
    model: "dreamshaper",
    suffix:
      "fantasy character portrait, head and shoulders, detailed face, soft side lighting, simple background",
    example: "A weathered elven cartographer with silver braids",
  },
  {
    name: "Tabletop tokens",
    model: "dreamshaper",
    suffix:
      "round tabletop token, centered head and shoulders, bold silhouette, simple circular frame, flat background",
    example: "A dwarf ranger in a green hood with a copper clasp",
  },
  {
    name: "Creature concepts",
    model: "dreamshaper",
    suffix:
      "single creature, full body in view, clear silhouette, detailed fantasy bestiary illustration, plain background",
    example: "A fox with moth wings and a tail tipped with embers",
  },
  {
    name: "Isometric rooms",
    model: "dreamshaper",
    suffix:
      "isometric cutaway diorama, open front, two walls, miniature furniture, soft shadows, plain background",
    example: "An alchemist’s attic with a copper still and shelves of herbs",
  },
  {
    name: "Material textures",
    model: "turbo",
    suffix:
      "close-up surface texture, straight-on view, flat even lighting, edge to edge, no horizon",
    example: "Old cobblestones with moss in the cracks",
  },
  {
    name: "Photo study",
    model: "turbo",
    suffix:
      "natural light photography, realistic proportions, detailed textures, balanced exposure, 35mm lens",
    example: "A red fishing boat at a quiet harbor before dawn",
  },
  {
    name: "Landscape",
    model: "dreamshaper",
    suffix:
      "wide landscape, atmospheric perspective, cinematic lighting, detailed environment concept art",
    example: "A snowy mountain lodge under the northern lights",
  },
];

export function canvasPrompt(description: string, preset: Setting) {
  return [preset.prefix, description.trim(), preset.suffix]
    .filter(Boolean)
    .join(", ");
}

export const example = {
  prompt:
    "A brass lantern glowing on a mossy stone in a dark pine forest, fireflies, blue twilight",
  seed: 42,
};

export function rewriteMessages(description: string, preset: Setting) {
  const context = /battle ?map|top.down map|overhead (map|floor plan)/i.test(
    description,
  )
    ? "For a map viewed from above, describe terrain, paths and relative positions."
    : ["Tabletop tokens", "Character portraits"].includes(preset.name)
      ? "For a portrait, focus on facial features, clothing and expression."
      : "For " +
        (preset.model ? preset.name.toLowerCase() : "an image") +
        ", choose materials, colors and light.";
  return [
    {
      role: "system",
      content: [
        "You edit short image prompts. Keep the original subject, numbers, layout, mood and explicit exclusions. Add two or three concrete visual details.",
        context,
        "Only return the revised description in under 40 words. Use the same language as the user. Do not add instructions, commentary or a list of negatives.",
      ].join(" "),
    },
    { role: "user", content: description.trim() },
  ];
}

export function cleanRewrite(raw: string) {
  const text = raw
    .trim()
    .replace(/^(?:improved (?:(?:image|audio) )?prompt|prompt):\s*/i, "")
    .replace(/^["“](.*)["”]$/s, "$1")
    .trim();
  if (
    !text ||
    text.length > 900 ||
    /[<\x00]/.test(text) ||
    text.includes("```")
  )
    throw new Error(
      "The model didn’t return a usable prompt. Try again or keep your original.",
    );
  return text;
}
