import { test, expect } from "vitest";
import {
  resolveNotes,
  equivalentNoteIds,
  conflictOptions,
  type Memory,
} from "../src/lib/queries/memory";
import {
  routingInput,
  plannerGuide,
  instructions,
} from "../src/lib/utils/router";
import { chooseRoleModel } from "../src/lib/utils/models";
import type { Message } from "../src/lib/types/chat";
const notes: Memory[] = [
  { id: 1, text: "My favourite colour is blue", project: null },
  { id: 2, text: "Favorite color: green", project: null },
  { id: 3, text: "Favorite color = blue.", project: null },
  { id: 4, text: "Favorite color = red", project: "A" },
];
test("Conflicting defaults vanish when a project overrides the same key", () => {
  expect(
    resolveNotes(notes, "A", "Favorite colour?").chosen.map((n) => n.id),
  ).toEqual([4]);
  expect(resolveNotes(notes, "A", "Favorite colour?").pairs).toEqual([]);
  expect(resolveNotes(notes, "B", "Favorite colour?").pairs).toEqual([
    "1 and 2",
  ]);
  expect(
    resolveNotes(notes, "B", "Favorite colour?").chosen.map((n) => n.id),
  ).toEqual([1, 2]);
});
test("Inline choices cannot expose expired, excluded or other assistants' private notes", () => {
  const check = (all: Memory[], excluded: number[] = []) =>
    conflictOptions(all, "B", "Writer", ["1 and 2"], excluded);
  expect(check(notes)).toHaveLength(1);
  expect(check(notes, [2])).toHaveLength(0);
  expect(
    check([notes[0], { ...notes[1], tag: "@only Composer" }]),
  ).toHaveLength(0);
  expect(check([notes[0], { ...notes[1], expires: 1 }])).toHaveLength(0);
  expect(
    check([notes[0], { ...notes[1], text: "Language: German" }]),
  ).toHaveLength(0);
});
test("Small context planner preserves strongest earlier references and numbers", () => {
  const history: Message[] = Array.from({ length: 500 }, (_, id) => ({
    role: "assistant",
    content: "",
    media: {
      id,
      kind: "image",
      seed: 1,
      prompt: id === 5 ? "Amber waterfall" : "waterfall",
    },
  }));
  const request = "Change the amber waterfall to blue";
  const json = routingInput(
    request,
    history,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    2048,
  );
  const payload = JSON.parse(json);
  expect(payload.request).toBe(request);
  expect(payload.assets.map((a: { source: number }) => a.source)).toEqual([
    6, 498, 499, 500,
  ]);
  expect(json.length).toBeLessThan(3101);
  expect(plannerGuide(2048).length).toBeLessThan(instructions.length / 2);
  for(const tool of ["undo","redo","extendSong","extractStem","adaptiveScore","reference"])expect(plannerGuide(2048)).toContain(tool);
const loaded=JSON.parse(routingInput(request+" "+"x".repeat(1320),history,undefined,undefined,Array(65).fill("a".repeat(70)),undefined,undefined,2048));
expect(loaded.assets.map((a:{source:number})=>a.source)).toEqual(expect.arrayContaining([6,500]));
expect(plannerGuide(4096)).toBe(instructions);
});
test("8 GiB automatic model selection reserves space for the desktop and media", () => {
  const models = [1.28e9, 2.74e9].map((size) => ({
    id: String(size),
    size,
    thinking: false,
    name: "Qwen",
  }));
  expect(chooseRoleModel(models, "writer", 8 * 2 ** 30)).toBe(models[0]);
  expect(chooseRoleModel(models, "writer", 16 * 2 ** 30)).toBe(models[1]);
});
test("A rejected note cannot reappear through duplicate phrasing", () => {
  const exclude = equivalentNoteIds(notes, notes[0]);
  expect(exclude).toEqual([1, 3]);
  const result = resolveNotes(
    notes.filter((n) => !exclude.includes(n.id)),
    "B",
    "Which color?",
  );
  expect(result.pairs).toEqual([]);
  expect(result.chosen.map((n) => n.id)).toEqual([2]);
});
