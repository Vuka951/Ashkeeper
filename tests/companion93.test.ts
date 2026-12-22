import { test, expect } from "vitest";
import {
  contextAllowance,replyRecovery,
  projectExcerpts,
  recentWork,
} from "../src/lib/utils/companion";
import { resolveNotes } from "../src/lib/queries/memory";
import { prompt } from "../src/lib/utils/prompt";
import { routingInput, decide } from "../src/lib/utils/router";
import type { Message } from "../src/lib/types/chat";

const image: Message = {
  role: "assistant",
  tool: true,
  content: "private transcript",
  media: { id: 5, kind: "image", seed: 15, prompt: "autumn cabin" },
  images: [{ id: "old", name: "private filename", thumb: "private image" }],
};
const song: Message = {
  role: "assistant",
  tool: true,
  content: "private transcript",
  media: {
    id: 9,
    kind: "audio",
    seed: 1,
    prompt: "campfire song",
    lyrics: "private lyrics",
  },
  audio: [
    {
      id: 9,
      kind: "music",
      seed: 1,
      prompt: "campfire song",
      analysis: "private",
      seconds: 29,
    },
  ],
};

test("The Keeper can discuss recent results without raw media, lyrics or historical tool logs", () => {
  const prior: Message[] = [
    { role: "user", content: "Please draw" },
    image,
    { role: "user", content: "Sing" },
    song,
  ];
  const [system] = prompt(prior, "How long is it?", null, null);
  expect(system.content).toContain("by the fire");
  expect(system.content).toContain("autumn cabin");
  expect(system.content).toContain("29s");
  expect(system.content).not.toContain("private");
  expect(
    recentWork([
      { ...image, stopped: true },
      { ...song, interrupted: true },
    ]),
  ).toBe("");
  expect(
    recentWork([
      ...prior,
      ...new Array(10).fill({ role: "user", content: "text" }),
    ]),
  ).toBe("");
  expect(
    prompt(prior, "Read this", null, { name: "paper", text: "A book" })[0]
      .content,
  ).not.toContain("campfire song");
  expect(
    prompt(prior, "Read this", null, null, [
      { shelf: "Work", part: 1, name: "Readme", page: null, text: "Book" },
    ])[0].content,
  ).not.toContain("campfire song");
});

test("Router excludes interrupted results and links the same numbered result it described", () => {
  const prior: Message[] = [
    { role: "user", content: "old" },
    image,
    { role: "user", content: "private" },
    { ...song, interrupted: true },
  ];
  const input = JSON.parse(routingInput("Vary that", prior));
  expect(input.latestResult).toBe("image");
  expect(input.assets).toHaveLength(1);
  expect(JSON.stringify(input)).not.toContain("private");
  const edit = JSON.stringify({
    steps: [{ tool: "editImage", args: "night", seconds: 0 }],
  });
  expect(decide(edit, "Vary that", prior)).toMatchObject({
    kind: "plan",
    tasks: [{ imageId: "old", prompt: "autumn cabin · night" }],
  });
  expect(decide(edit, "Vary that", [])).toMatchObject({ kind: "clarify" });
  expect(decide(edit, "Vary that", prior, true)).toMatchObject({
    kind: "plan",
    tasks: [{ imageId: undefined, prompt: "night" }],
  });
});

test("Tool selection distinguishes vocals from other tracks and ignores private content", () => {
  const data = JSON.parse(routingInput("Make it longer", [song]));
  expect(data.assets[0].summary).toContain("song, 29s, campfire song");
  expect(JSON.stringify(data)).not.toContain("private");
  expect(() =>
    decide(
      JSON.stringify({
        steps: [
          { tool: "open", args: "studio", seconds: 0 },
          { tool: "sfx", args: "thunder", seconds: 3 },
        ],
      }),
      "intro",
      [],
    ),
  ).toThrow(/destination/);
});

test("Only relevant active notebook pages and project excerpts enter a reply", () => {
  const project = {
    name: "Castle",
    id: "x",
    shelves: [],
    instructions: "",
    canvas: "",
    studio: "",
    prompts: "secret",
    notes: "Knights keep a saffron flag",
    workspace: {
      pages: [
        { id: "p", title: "Silver Bridge", text: "Nara stands by the water." },
        { id: "q", title: "Instructions", text: "secret" },
      ],
    },
  };
  expect(projectExcerpts(project, "Tell me about Silver Bridge")).toEqual([
    "Silver Bridge · Nara stands by the water.",
  ]);
  expect(projectExcerpts(project, "Where is the saffron flag?")).toEqual([
    "Workspace notes · Knights keep a saffron flag",
  ]);
  expect(projectExcerpts(project, "What time is it?")).toEqual([]);
  expect(projectExcerpts(project, "Nara", true)).toEqual([
    "Silver Bridge · Nara stands by the water.",
  ]);
});

test("Small contexts select relevant memories without cutting conflicting pairs in half", () => {
  const notes = [
    "Old notes on a rose garden",
    "Language: German",
    "Language: Greek",
    "Home: Coast",
  ].map((text, id) => ({ id, text, project: null }));
  const both = resolveNotes(notes, undefined, "What language?", 36);
  expect(both.chosen.map((m) => m.id)).toEqual([1, 2]);
  expect(both.pairs).toEqual(["1 and 2"]);
  const neither = resolveNotes(notes, undefined, "What language?", 18);
  expect(neither.pairs).toEqual([]);
  expect(neither.chosen.map((m) => m.id)).toEqual([3]);
});

test("Reply recovery preserves unfamiliar errors and distinguishes interrupted replies", () => {
  expect(replyRecovery("The reply was interrupted.", true)).toContain(
    "Continue",
  );
  expect(replyRecovery("Lost contact with llama-server.", false)).toContain(
    "Try again",
  );
  expect(
    replyRecovery("The question and instructions fill this context.", false),
  ).toContain("Context size");
  expect(replyRecovery("Choose a model", false)).toBe("Choose a model");
});

test("compact prompts prioritize recall and skip interrupted turns",()=>{
 const ordinary=contextAllowance(2048,1536,"Who?",false)
 const recall=contextAllowance(2048,1536,"Who?",true)
 expect(recall.evidence).toBeGreaterThan(ordinary.evidence)
 expect(recall.memory+recall.evidence).toBeLessThan(465)
 expect(recentWork([image],80)).toBe("")
 expect(JSON.stringify(prompt([{role:"user",content:"torn question"},{role:"assistant",content:"torn answer",interrupted:true}],"Hello",null,null))).not.toContain("torn")
})
