import { expect, test } from "vitest";
import {
  diceEvent,
  eventMix,
} from "../src/components/projects/useAdventureSound";
import {
  gmRecords,
  playerPage,
  playerSession,
  playerWorld,
  type Place,
} from "../src/lib/utils/portableAdventure";

const slot = {
  name: "Camp",
  place: "lake",
  hero: "",
  inventory: "Boots",
  quests: "Find a lantern",
  rules: "Take turns",
  recap: "Back at camp",
  private: "Private record",
  log: [
    {
      action: "Wait",
      scene: "lake",
      reply: "Night falls.",
      gm: "Secret reply",
    },
  ],
};
const entries: Place[] = [
  {
    id: "lake",
    name: "Lake",
    type: "Scene",
    description: "A lake.",
    dialogue: "Over here!",
    links: ["coin", "hill", "unvisited"],
    fog: [23],
    pins: [
      { x: 33, y: 21, target: "coin" },
      { x: 2, y: 4, target: "hill" },
    ],
    notes: "private plans",
    fields: { map: "secret code" },
    detail: "trap",
  },
  {
    id: "hill",
    name: "Hill",
    type: "Location",
    description: "Wind",
    links: ["lake"],
  },
  { id: "coin", name: "Coin", type: "Item", description: "Gold", links: [] },
  {
    id: "unvisited",
    name: "Hidden cave",
    type: "Scene",
    description: "secret cave",
    links: [],
  },
];
const world = playerWorld(entries, new Set(["lake", "coin", "hill"]), [
  { entry: "lake", role: "Music", file: "audio/track-2.wav" },
  { entry: "lake", role: "Artwork", file: "../../../escape.png" },
]);

test("player scope omits private fields, unresolved links, hidden pins and external files", () => {
  expect(world).toHaveLength(3);
  expect(world[0].links).toEqual(["coin", "hill"]);
  expect(world[0].pins).toEqual([{ x: 2, y: 4, target: "hill" }]);
  expect(world[0].assets).toEqual([
    { role: "Music", file: "audio/track-2.wav" },
  ]);
  expect(JSON.stringify({ slot: playerSession(slot), world })).not.toMatch(
    /trap|private|secret|unvisited/i,
  );
  expect(gmRecords(entries)[0].notes).toBe("private plans");
});
test("user story is data even with markup and replacement sequences", () => {
  const hostile = {
    ...slot,
    name: "</script><script>window.leak=1</script>$&$'\u2028",
  };
  const html = playerPage(hostile, world);
  expect(html).not.toContain("</script><script>");
  expect(html).not.toContain("private plans");
  expect(
    JSON.parse(html.match(/id="state">([\s\S]*?)<\/script>/)![1]).slot.name,
  ).toBe(hostile.name);
  expect(html).toContain("default-src 'none'");
});
test("real dice extremes change the score and select only available cues", () => {
  expect(diceEvent(1, 20)).toBe("low");
  expect(diceEvent(12, 20)).toBe("turn");
  expect(diceEvent(20, 20)).toBe("high");
  expect(eventMix("low", 3).music).toBeGreaterThan(eventMix("high", 3).music);
  expect(eventMix("high", 3).cue).toBe(1);
  expect(eventMix("high", 1).cue).toBe(0);
  expect(eventMix("turn", 3).cue).toBe(2);
  expect(eventMix("turn", 0).cue).toBeUndefined();
  expect(eventMix("arrival", 3).cue).toBeUndefined();
});

// Run the static player against an in-memory document with no browser,
// network, model or filesystem. Only the shipped program is executable.
test("portable player collects items, completes quests, travels and journals offline", () => {
  const playable = structuredClone(world);
  playable[0].assets.push(
    { role: "Artwork", file: "art/scene-1.png" },
    { role: "Cue 2", file: "audio/track-4.wav" },
  );
  playable[0].cueCount = 2;
  playable[0].pins = [
    { x: 2, y: 4, target: "coin" },
    { x: 20, y: 60, target: "hero" },
  ];
  playable.push({
    ...playable[1],
    id: "hero",
    name: "Bard",
    type: "Character",
    dialogue: "Welcome",
  });
  playable.push({ ...playable[1], id: "port", name: "Port" });
  playable[1].links.push("port");
  const html = playerPage(slot, playable);
  class Element {
    textContent = "";
    children: Element[] = [];
    onclick?: () => void;
    constructor(public tag: string) {}
    appendChild(child: Element) {
      this.children.push(child);
    }
    setAttribute() {}
    open = false;
    style = {};
    focus() {
      stub.activeElement = this;
    }
    pause() {}
    replaceChildren() {
      this.children = [];
    }
    querySelectorAll(tag: string): Element[] {
      return this.children.flatMap((e) => [
        ...(tag === "*" || e.tag === tag ? [e] : []),
        ...e.querySelectorAll(tag),
      ]);
    }
    querySelector(tag: string) {
      return this.querySelectorAll(tag)[0];
    }
  }
  const root = new Element("main");
  const stub = {
    activeElement: root,
    documentElement: { cloneNode: () => ({}) },
    createElement: (tag: string) => new Element(tag),
    getElementById: (id: string) =>
      id === "root"
        ? root
        : { textContent: html.match(/id="state">([\s\S]*?)<\/script>/)![1] },
    addEventListener: () => {},
  };
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];
  const sounds: Player[] = [];
  class Player {
    muted = false;
    paused = true;
    volume = 0;
    constructor(public src: string) {
      sounds.push(this);
    }
    pause() {
      this.paused = true;
    }
    async play() {
      this.paused = false;
    }
  }
  const random = Object.create(Math);
  random.random = () => 0;
  new Function("document", "Audio", "Math", script)(stub, Player, random);
  const click = (label: string) =>
    root.querySelectorAll("button").find((b) => b.textContent === label)!
      .onclick!();
  expect(sounds).toHaveLength(0);
  click("Play soundtrack");
  expect(sounds[0]).toMatchObject({ paused: false, src: "audio/track-2.wav" });
  click("Mute");
  expect(sounds[0].muted).toBe(true);
  click("Unmute");
  expect(sounds[0].muted).toBe(false);
  click("d20");
  expect(sounds[0].volume).not.toBe(0.34);
  expect(sounds).toHaveLength(1);
  random.random = () => 0.99;
  click("d20");
  expect(sounds[1].src).toBe("audio/track-4.wav");
  click("Stop soundtrack");
  expect(sounds[0].paused).toBe(true);
  click("2");
  expect(root.querySelector("h1").textContent).toBe("Lake");
  expect(root.querySelector("p").textContent).toContain("Welcome");
  click("1");
  expect(root.querySelector("h1").textContent).toBe("Lake");
  const details = root.querySelectorAll("details");
  details[2].open = true;
  root
    .querySelectorAll("button")
    .find((b) => b.textContent === "○ Find a lantern")!
    .focus();
  click("○ Find a lantern");
  expect(root.querySelectorAll("details")[2].open).toBe(true);
  expect(stub.activeElement.textContent).toBe("✓ Find a lantern");
  click("Visit Hill");
  expect(root.querySelector("h1").textContent).toBe("Hill");
  click("Visit Port");
  click("Return to Hill");
  click("Return to Lake");
  expect(root.querySelector("h1").textContent).toBe("Lake");
  click("d20");
  expect(
    root.querySelectorAll("p").some((e) => e.textContent === "Boots\nCoin"),
  ).toBe(true);
  expect(
    root
      .querySelectorAll("button")
      .some((e) => e.textContent === "✓ Find a lantern"),
  ).toBe(true);
  expect(
    root.querySelectorAll("p").some((e) => /^d20 · \d+$/.test(e.textContent)),
  ).toBe(true);
});
