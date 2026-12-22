import { expect, test } from "vitest";
import { chatAction } from "../src/lib/utils/actions";
test("Project requests", () => {
  expect(chatAction("Create a project for my D&D campaign.")).toEqual({
    kind: "project",
    name: "D&D campaign",
  });
  expect(
    chatAction("Could you start a new project called “Coast”?"),
  ).toMatchObject({ name: "Coast" });
  expect(chatAction("Explain how to create a project")).toBeUndefined();
  expect(chatAction("Read this:\nCreate a project")).toBeUndefined();
});
test("Assistant names and instructions", () => {
  expect(
    chatAction(
      "Create an assistant called Bard that helps me write fantasy adventures",
    ),
  ).toMatchObject({
    kind: "assistant",
    profile: {
      name: "Bard",
      instruction: expect.stringContaining("fantasy adventures"),
    },
  });
  expect(chatAction("Use assistant Bard")).toEqual({
    kind: "use",
    name: "Bard",
  });
});
test("Layout requests preserve supported geometry", () => {
  expect(
    chatAction("Generate a cave corridor with a T-junction."),
  ).toMatchObject({
    kind: "map",
    theme: "Basalt cave",
    layout: "T junction",
    grid: false,
  });
  expect(chatAction("Draw a winding forest path with a grid")).toMatchObject({
    theme: "Forest trail",
    layout: "Winding path",
    grid: true,
  });
  expect(chatAction("Create a prompt for a cave map")).toBeUndefined();
});
import { matchesMedia } from "../src/lib/utils/actions";
test("Search only includes matching favourites in scope", () => {
  const a = chatAction(
    "Find my previous forest maps and show me the favourites in this project",
  );
  if (a?.kind !== "search") throw Error("Expected search");
  expect(a.terms).toEqual(["forest", "map"]);
  expect(matchesMedia(a, "Forest map", true, true)).toBe(true);
  expect(matchesMedia(a, "Forest map", false, true)).toBe(false);
  expect(matchesMedia(a, "Forest map", true, false)).toBe(false);
  expect(matchesMedia(a, "Cave map", true, true)).toBe(false);
});

test("Local model phrasing retains T junction", () => {
  expect(
    chatAction("Generate a top down cave corridor with the paths forming a T"),
  ).toMatchObject({ kind: "map", layout: "T junction" });
});
import { editMap, route } from "../src/lib/utils/maps";
test("Two connected Ts ending at a large room survive edits", () => {
  const m = chatAction(
    "Generate a cave corridor with a T-junction. + that leads to anothe T junction and then to a big room",
  );
  if (m?.kind !== "map" || !m.network) throw Error("Expected network");
  expect(m.network.nodes.filter((n) => /^T /.test(n.label))).toHaveLength(2);
  expect(m.network.nodes.at(-1)?.radius).toBe(19);
  expect(route(m.network, 0, 5)).toEqual([0, 1, 3, 5]);
  expect(editMap("Add a lake", [m])).toMatchObject({
    lake: true,
    network: m.network,
  });
  expect(
    editMap("Make the second junction further away", [m])?.network?.nodes[3].y,
  ).toBeGreaterThan(m.network.nodes[3].y);
});
import { steps } from "../src/lib/utils/plan";
test("Chat music, SFX and vocals", () => {
  expect(
    steps(
      "Generate a 30 second song with vocals. Lyrics: Sing a song\nMake me smile",
    )?.[0],
  ).toMatchObject({
    type: "song",
    lyrics: "Sing a song\nMake me smile",
    seconds: 30,
  });
  expect(
    steps(
      "Create a project called Coast; generate a cave map with eight rooms; write an introduction; compose music; generate a sound effect of wind",
    )?.map((t) => t.type),
  ).toEqual(["project", "map", "text", "music", "sfx"]);
});

import { lyricSubtitles } from "../src/lib/utils/plan";
test("Estimated lyrics ignore section markers and end at clip length", () => {
  expect(lyricSubtitles("[Verse]\nMorning\n\n[Chorus]\nNight", 65)).toBe(
    "1\n00:00:00,000 --> 00:00:32,500\nMorning\n\n2\n00:00:32,500 --> 00:01:05,000\nNight\n",
  );
});

import { forAssistant } from "../src/lib/queries/memory";
test("Assistant notes are excluded from other and general prompts", () => {
  const note = {
    text: "Song in C major",
    project: null,
    id: 1,
    tag: "High · @only Composer",
  };
  expect(forAssistant(note)).toBe(false);
  expect(forAssistant(note, "Artist")).toBe(false);
  expect(forAssistant(note, "composer")).toBe(true);
  expect(forAssistant({ ...note, tag: "Style" })).toBe(true);
});

test("File locations do not trigger media history", () => {
  for (const q of [
    "Find all images on the desktop",
    "Show music in my Downloads folder",
    "List images in /Users/example",
  ])
    expect(chatAction(q)).toBeUndefined();
  expect(chatAction("Find my favourite music")?.kind).toBe("search");
});

import { decide } from "../src/lib/utils/router";
test("Validated tool choice follows model intent even without command words", () => {
  const run = (tool: string, seconds = 0) =>
    decide(
      JSON.stringify({ steps: [{ tool, args: "", seconds }] }),
      "A quiet moment by the sea",
      [],
    );
  expect(run("music", 120)).toMatchObject({
    kind: "plan",
    tasks: [{ type: "music", seconds: 120 }],
  });
  expect(run("image")).toMatchObject({
    kind: "plan",
    tasks: [{ type: "image" }],
  });
  expect(run("chat")).toEqual({ kind: "chat" });
  expect(() => run("delete")).toThrow();
  expect(() => run("music", 121)).toThrow();
});
test("Directional and compound map changes keep original intact", () => {
  const m = chatAction(
    "Generate a cave corridor with two T junctions and a big room",
  );
  if (m?.kind !== "map") throw Error();
  const n = m.network!.nodes.findIndex((t) => t.label === "T 2");
  const y = m.network!.nodes[n].y;
  expect(
    editMap("Move the second junction north", [m])!.network!.nodes[n].y,
  ).toBeLessThan(y);
  expect(
    editMap("Move the second junction south", [m])!.network!.nodes[n].y,
  ).toBeGreaterThan(y);
  const next = editMap(
    "Add a room east of the second junction and add a lake",
    [m],
  )!;
  expect(next.network!.links.at(-1)![0]).toBe(n);
  expect(next.network!.nodes.at(-1)!.x).toBeGreaterThan(m.network!.nodes[n].x);
  expect(next.lake).toBe(true);
  expect(m.network!.nodes[n].y).toBe(y);
});

import {
  checkNetwork,
  addPoint,
  floorNetwork,
  validNetwork,
} from "../src/lib/utils/maps";
test("Stairs connect floors while rendering only local corridors", () => {
  const net = addPoint(
    { nodes: [{ label: "Start", x: 10, y: 50 }], links: [] },
    0,
    "Stairs",
  );
  expect(checkNetwork(net)).toEqual([]);
  expect(validNetwork(net)).toBe(true);
  expect(validNetwork({ ...net, links: [[0, 55]] })).toBe(false);
  expect(floorNetwork(net, 1).nodes).toHaveLength(1);
  expect(floorNetwork(net, 0).links).toHaveLength(0);
  expect(checkNetwork({ ...net, links: [] })).toContain(
    "Stairs 1 is unreachable from the entrance.",
  );
});

test("Model-directed audio edits preserve lyrics and use the new tempo", () => {
  const selected = decide(
    JSON.stringify({
      steps: [{ tool: "editAudio", args: "slow violin", seconds: 0 }],
    }),
    "Try 70 bpm",
    [
      {
        role: "assistant",
        content: "",
        media: {
          id: 5,
          prompt: "Folk",
          seed: 15,
          kind: "audio",
          lyrics: "Sing",
        },
        audio: [
          {
            id: 5,
            prompt: "Folk",
            seconds: 42,
            analysis: "",
            kind: "music",
            seed: 15,
          },
        ],
      },
    ],
  );
  expect(selected).toMatchObject({
    kind: "plan",
    tasks: [{ type: "song", lyrics: "Sing", tempo: 70, seconds: 42 }],
  });
});

import {
  dateName,
  initialCalendar,
  updateWorld,
  worldContext,
  family,
} from "../src/lib/utils/world";
test("Project changes keep earlier knowledge and exclude presenter notes", () => {
  const old = updateWorld([], "Character | Borin | At the forge", { cues: [] });
  old[0].notes = "private target";
  const next = updateWorld(old, "Character | Borin | Left town", {
    music: 8,
    cues: [5],
  });
  expect(next).toHaveLength(1);
  expect(worldContext(next, "Where is Borin?").join()).toContain("Left town");
  expect(worldContext(next, "Where is Borin?").join()).not.toContain("private");
  expect(next[0].music).toBe(8);
  expect(dateName({ ...initialCalendar, day: 120 })).toBe(
    "Year 2 · First Moon · 1",
  );
  expect(family([{ ...old[0], parents: [old[0].id] }], old[0].id)).toHaveLength(
    0,
  );
});
import { mapRequest } from "../src/lib/utils/actions";
test("A negative description does not create terrain or a room", () => {
  expect(mapRequest("Cave without a lake or mushrooms")).toMatchObject({
    lake: false,
    mushrooms: false,
    layout: "Straight",
  });
  for (const dir of ["north", "south", "west", "east"]) {
    const nodes = mapRequest(
      "Two T junctions, second leading " + dir + " to a big room",
    ).network!.nodes;
    const t = nodes.find((x) => x.label === "T 2")!,
      room = nodes.at(-1)!;
    expect(
      {
        north: t.y - room.y,
        south: room.y - t.y,
        east: room.x - t.x,
        west: t.x - room.x,
      }[dir],
    ).toBeGreaterThan(0);
  }
});
test("Project evidence keeps a match at the end of long records", () => {
  const entries = updateWorld(
    [],
    "Character | Borin | " + "story ".repeat(200) + "In Ashford",
    { cues: [] },
  );
  expect(worldContext(entries, "Ashford")[0]).toContain("In Ashford");
});
test("Plans carry an older source, and navigation after generation", () => {
  const steps = [
    { tool: "editImage", args: "night", seconds: 0, source: 1 },
    { tool: "open", args: "canvas", seconds: 0 },
  ];
  expect(
    decide(
      JSON.stringify({ steps }),
      "Change the first image to night",
      ["a", "b"].map((id) => ({
        role: "assistant",
        content: "",
        images: [{ id, name: id, thumb: "" }],
        media: { kind: "image", id: 1, seed: 1, prompt: id },
      })),
    ),
  ).toMatchObject({ kind: "plan", tasks: [{ imageId: "a", after: "canvas" }] });
});
import { spaceRooms } from "../src/lib/utils/maps";
import { battlemap, printMap } from "../src/lib/utils/mapPack";
test("New rooms link to the new node even when the target is earlier", () => {
  const m = mapRequest("two T junctions and a chamber");
  const net = editMap("Add a room east of the first junction", [m])!.network!;
  expect(net.links.at(-1)).toEqual([1, net.nodes.length - 1]);
  const spaced = spaceRooms({
    nodes: [
      { label: "a", x: 50, y: 50, radius: 8 },
      { label: "b", x: 50, y: 50, radius: 8 },
    ],
    links: [[0, 1]],
  });
  expect(checkNetwork(spaced)).toEqual([]);
});
test("Tabletop metadata excludes hidden doors and lights, PDF has four valid tiles", async () => {
  const recipe = mapRequest("two T junctions and a chamber");
  const nodes = recipe.network!.nodes;
  nodes[0].feature = "Torch";
  nodes[1].feature = "Door";
  nodes[1].secret = true;
  const pixels = new Uint8ClampedArray(36);
  pixels[16] = 255;
  const pack = battlemap(recipe, "test", 768, pixels, 3);
  expect(pack.portals).toHaveLength(0);
  expect(pack.lights).toHaveLength(1);
  expect(pack.line_of_sight).toHaveLength(4);
  const pdf = await printMap("dGVzdA==", 768, false, 2).text();
  expect(pdf).toContain("/Count 4");
  expect(
    pdf.slice(Number(pdf.split("startxref\n")[1].split("\n")[0]), -1),
  ).toMatch(/^xref/);
});
test("Campaign simulation requires a bounded day count and a review plan", () => {
  const run = (args: string) =>
    decide(
      JSON.stringify({ steps: [{ tool: "advance", args, seconds: 0 }] }),
      "Advance by a week",
      [],
    );
  expect(run("7")).toMatchObject({
    kind: "plan",
    tasks: [{ days: 7, type: "world" }],
  });
  expect(run("0").kind).toBe("clarify");
  expect(run("2026").kind).toBe("clarify");
});
import { routingInput } from "../src/lib/utils/router";
test("Legacy tool transcripts stay out of routing, including bookmarked results", () => {
  const data = routingInput("Hello", [
    { role: "user", content: "private request" },
    {
      role: "assistant",
      tool: true,
      bookmarked: true,
      content: "private result",
    },
  ]);
  expect(data).not.toContain("private");
});
test("Encounter planning passes the original brief through specialist review", () => {
  const selection = decide(
    JSON.stringify({
      steps: [{ tool: "encounter", args: "tavern", seconds: 0 }],
    }),
    "Abandoned mine",
    [],
  );
  if (selection.kind !== "plan") throw Error();
  expect(selection.tasks.map((t) => t.expert)).toEqual([
    "Dungeon Master",
    "Author",
    "Cartographer",
    "Composer",
    "Researcher",
  ]);
  expect(selection.tasks[2].prompt).toContain("Abandoned mine");
});

import { imageScene, mediaSettings } from "../src/lib/utils/mediaPlan";

test("Image settings retain exclusions, size, seed and overhead framing across engine fallback", () => {
  const request = "A house from above with no roads, seed 0";
  const result = decide(
    JSON.stringify({
      steps: [
        {
          tool: "image",
          args: "house",
          seconds: 0,
          seed: 42,
          image: {
            model: "dreamshaper",
            style: "overhead",
            frame: "wide",
            negative: "roads",
            detail: 7,
          },
        },
      ],
    }),
    request,
    [],
  );
  if (result.kind !== "plan") throw Error();
  const t = result.tasks[0];
  expect(t).toMatchObject({ seed: 0, expert: "Artist", prompt: request });
  const scene = imageScene(t, t.prompt, t.seed!, ["turbo"]);
  expect(scene).toMatchObject({
    variant: "turbo",
    controls: { negative: "roads", steps: 7, size: [768, 512] },
  });
  expect(scene.prompt).toContain(request);
  expect(scene.prompt).toContain("directly above");
  expect(() => imageScene(t, request, 42, [])).toThrow(/Install/);
});

test("Settings validation strips unsafe engine options and preserves explicit user preferences", () => {
  expect(
    mediaSettings(
      "image",
      { seed: -1, image: { detail: 999, negative: "<lora:fake>", denoise: 0 } },
      "house",
    ),
  ).toEqual({ image: {} });
  expect(
    mediaSettings(
      "song",
      { language: "FR", tempo: 88, key: "A major" },
      "92 BPM in D minor",
    ),
  ).toEqual({ language: "fr", tempo: 92, key: "D minor" });
  expect(
    mediaSettings("song", { language: "aaa", tempo: 241, key: "Z sharp" }, ""),
  ).toEqual({});
});

test("Image combinations resolve actual prior results, keep separate edits distinct, and reject missing pictures", () => {
  const images = ["Borin", "City", "River", "Cave", "Gates", "Sun"].map(
    (id) => ({
      role: "assistant" as const,
      content: "",
      images: [{ id, name: id, thumb: "" }],
      media: { kind: "image" as const, id: 1, seed: 1, prompt: id },
    }),
  );
  const step = { tool: "editImage", args: "night", seconds: 0 };
  const select = (steps: unknown[]) =>
    decide(JSON.stringify({ steps }), "First image and second image", images);
  expect(select([{ ...step, sources: [1, 3, 2, 2] }])).toMatchObject({
    tasks: [{ imageId: "Borin", additionalImageIds: ["River", "City"] }],
  });
  expect(
    select([
      { ...step, source: 1 },
      { ...step, source: 2 },
    ]),
  ).toMatchObject({ tasks: [{ imageId: "Borin" }, { imageId: "City" }] });
  expect(() => select([{ ...step, sources: [1, 7] }])).toThrow();
  const input = JSON.parse(
    routingInput(
      "Bring back Borin",
      images,
      undefined,
      undefined,
      undefined,
      undefined,
      { image: ["turbo"], music: false, sfx: true, song: false },
    ),
  );
  expect(input.available.image).toEqual(["turbo"]);
  expect(input.assets[0]).toMatchObject({ source: 1, summary: "Borin" });
});

import { canRecover } from "../src/lib/queries/background";
test("Recover only interrupted independent media once", () => {
  const task = { type: "image" as const, prompt: "Cabin", seconds: 1 };
  const job = {
    interrupted: true,
    jobId: "queued",
    request: "Cabin",
    tasks: [task],
    done: [],
  };
  expect(canRecover(job)).toBe(true);
  for (const data of [
    { ...job, interrupted: false },
    { ...job, tasks: [task, task] },
    { ...job, tasks: [{ ...task, edit: true }] },
    { ...job, tasks: [{ ...task, type: "world" as const }] },
    { ...job, waiting: [job] },
  ])
    expect(canRecover(data)).toBe(false);
});

import { chooseRoleModel } from "../src/lib/utils/models";
test("Bound automatic model choices by available device size", () => {
  const models = ["Qwen 2B", "Qwen 4B", "Qwen Embedding", "Llama 70B"].map(
    (name, i) => ({
      name,
      id: name,
      size: [1.4e9, 2.7e9, 1e9, 37e9][i],
      thinking: true,
    }),
  );
  expect(chooseRoleModel(models, "planner", 16e9)).toBe(models[0]);
  expect(chooseRoleModel(models, "writer", 16e9)).toBe(models[1]);
  expect(chooseRoleModel(models, "writer", 8e9)).toBe(models[0]);
  expect(chooseRoleModel(models, "writer")).toBeUndefined();
});

test("Recording edits bind the chosen local recording and preserve its metadata", () => {
  const history = [
    {
      role: "assistant" as const,
      content: "",
      media: {
        id: 5,
        prompt: "Jazz",
        kind: "audio" as const,
        lyrics: "Hello",
        seed: 31,
      },
      audio: [
        {
          kind: "music" as const,
          id: 5,
          prompt: "Jazz",
          seconds: 20,
          analysis: "",
          seed: 31,
        },
      ],
    },
  ];
  const route = (tool: string, args: string) =>
    decide(
      JSON.stringify({ steps: [{ tool, args, seconds: 0 }] }),
      "Recording edit",
      history,
    );
  expect(
    decide(
      JSON.stringify({
        steps: [{ tool: "extendSong", args: "", seconds: 30 }],
      }),
      "Extend by 30 seconds",
      history,
    ),
  ).toMatchObject({ tasks: [{ recording: { extra: 30 } }] });
  expect(route("extractStem", "extend")?.kind).toBe("clarify");
  expect(route("extendSong", "World")).toMatchObject({
    kind: "plan",
    tasks: [
      {
        recording: { edit: "extend", id: 5, next: "World" },
        lyrics: "Hello\nWorld",
      },
    ],
  });
  expect(route("extractStem", "vocals")).toMatchObject({
    kind: "plan",
    tasks: [{ recording: { edit: "vocals", id: 5 } }],
  });
  expect(route("extractStem", "something else")?.kind).toBe("clarify");
  expect(route("adaptiveScore", "Forest")).toMatchObject({
    tasks: [{ score: "Explore" }, { score: "Danger" }],
  });
});

import { resolveNotes } from "../src/lib/queries/memory";
test("Suppress conflicting global notes only for the matching project", () => {
  const notes = [
    { id: 1, project: null, text: "Colour: green" },
    { id: 2, project: "camp", text: "Colour: blue" },
    { id: 3, project: "camp", text: "Colour: amber" },
  ];
  const selection = resolveNotes(notes, "camp", "What colour?");
  expect(selection.chosen.map((n) => n.id)).toEqual([2, 3]);
  expect(selection.pairs).toEqual(["2 and 3"]);
  expect(
    resolveNotes(notes, "other", "colour").chosen.map((n) => n.id),
  ).toEqual([1]);
});
test("Recover multi-step creations after completed steps but never replay writes", () => {
  const t = { type: "image" as const, prompt: "Cabin", seconds: 1 };
  const job = {
    interrupted: true,
    resumeSteps: true,
    jobId: "x",
    request: "A cabin",
    tasks: [t, t],
    done: [{ content: "Done" }],
  };
  expect(canRecover(job)).toBe(true);
  expect(canRecover({ ...job, done: [...job.done, ...job.done] })).toBe(false);
  expect(canRecover({ ...job, tasks: [t, { ...t, type: "world" }] })).toBe(
    false,
  );
});
test("Music follows an earlier image when the planner links them", () => {
  const route = JSON.stringify({
    steps: [
      {
        tool: "music",
        args: "soft soundtrack",
        reference: "image",
        seconds: 10,
      },
    ],
  });
  const answer = decide(route, "Score this", [
    {
      role: "assistant",
      content: "",
      media: { id: 5, prompt: "Frozen valley", kind: "image", seed: 31 },
    },
  ]);
  expect(answer).toMatchObject({
    kind: "plan",
    tasks: [{ prompt: "soft soundtrack · Frozen valley" }],
  });
});
