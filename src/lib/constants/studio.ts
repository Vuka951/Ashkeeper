export const groups = ["Ambience", "Game effects", "Background music"] as const;
export const scenes = [
  {
    group: "Background music",
    name: "Forest journey",
    kind: "music",
    seconds: 30,
    prompt:
      "Melancholic fantasy exploration music, Celtic flute, soft strings, distant thunder, slow tempo.",
  },
  {
    group: "Ambience",
    name: "Tavern ambience",
    kind: "sfx",
    seconds: 15,
    prompt:
      "A warm medieval tavern, crackling fireplace, distant conversations, wooden mugs clinking, gentle lute music.",
  },
  {
    group: "Game effects",
    name: "Inventory chime",
    kind: "sfx",
    seconds: 2,
    prompt:
      "A magical inventory opening sound, soft metallic chime with shimmering crystalline particles, two seconds.",
  },
  {
    group: "Ambience",
    name: "Rain at the window",
    kind: "sfx",
    seconds: 20,
    prompt:
      "Rain tapping on a cabin window, steady soft patter nearby, low thunder rolling far away. No voices or music.",
  },
  {
    group: "Ambience",
    name: "Harbour at dawn",
    kind: "sfx",
    seconds: 25,
    prompt:
      "Gentle waves lapping against a wooden pier, ropes creaking, a distant gull calling across still water. No music.",
  },
  {
    group: "Game effects",
    name: "Dungeon door",
    kind: "sfx",
    seconds: 4,
    prompt:
      "An iron latch snaps, then a heavy oak door creaks open and stops with a dull thud. Short stone corridor echo.",
  },
  {
    group: "Game effects",
    name: "Frost spell",
    kind: "sfx",
    seconds: 3,
    prompt:
      "A quick rising swirl of wind, a sharp crack of ice and a scattering of tiny crystals fading into silence.",
  },
  {
    group: "Background music",
    name: "Quiet study",
    kind: "music",
    seconds: 45,
    prompt:
      "Soft instrumental study music at 72 BPM, felt piano over brushed drums, warm bass and a repeating gentle melody. No vocals.",
  },
  {
    group: "Background music",
    name: "Midnight pursuit",
    kind: "music",
    seconds: 30,
    prompt:
      "Tense instrumental chase score, pulsing synth bass, muted strings and crisp ticking percussion at 120 BPM. Steady intensity, no vocals.",
  },
] as const;
