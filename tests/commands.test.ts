import { test, expect, vi } from "vitest";
import {
  defaults,
  expand,
  ready,
  suggestion,
  type Command,
} from "../src/lib/utils/plan";
import { execute } from "../src/lib/queries/agent";
import { invoke } from "@tauri-apps/api/core";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
const trip: Command = {
  id: "travel",
  name: "Plan trip",
  steps: [
    { kind: "create", value: "{input}" },
    { kind: "append", value: "Trips.md", text: "Planned {input}" },
  ],
};
test("suggestions select saved steps but cannot grant permissions or write a new operation", () => {
  const picked = suggestion('{"command":1,"input":"Prague"}', [trip]);
  expect(expand(picked.command.steps, picked.input)[1]).toEqual({
    kind: "append",
    value: "Trips.md",
    text: "Planned Prague",
  });
  for (const bad of [
    '{"command":1,"input":"x","allow":true}',
    '{"command":3,"input":"x"}',
    '{"kind":"append","value":"Trips.md","text":"x"}',
  ])
    expect(() => suggestion(bad, [trip])).toThrow();
  expect(ready(expand(trip.steps, "../x"), defaults)).toBe(false);
  expect(
    ready(expand(trip.steps, "Oslo"), { ...defaults, append: "block" }),
  ).toBe(false);
  expect(ready(expand(trip.steps, "Oslo"), defaults)).toBe(true);
});
test("a refusal ends a sequence immediately", async () => {
  const call = vi.mocked(invoke).mockResolvedValueOnce(null);
  const record = vi.fn();
  await expect(
    execute({
      steps: expand(trip.steps, "Oslo"),
      id: "folder",
      record,
      signal: new AbortController().signal,
    }),
  ).rejects.toThrow("declined");
  expect(call).toHaveBeenCalledTimes(1);
  expect(record).not.toHaveBeenCalled();
});

test("quoted command numbers work and an echoed command name leaves the argument blank", () => {
  expect(suggestion('{"command":"1","input":"Prague"}', [trip])).toEqual({
    command: trip,
    input: "Prague",
  });
  expect(suggestion('{"command":"1","input":"Plan trip"}', [trip]).input).toBe(
    "",
  );
  expect(() =>
    suggestion('{"command":"1.0","input":"Prague"}', [trip]),
  ).toThrow();
});
