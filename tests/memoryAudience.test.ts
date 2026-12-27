import { expect, it } from "vitest";
import { memoryAudience, forAssistant } from "../src/lib/queries/memory";

const note = (tag: string) => ({ id: 1, text: "private", tag, project: null });
it("fails closed on malformed assistant restrictions and normalizes valid tags", () => {
  for (const tag of [
    "@only",
    "@onlyWriter",
    "@Only  ",
    "High · @only: Writer",
    "tag @only Writer",
    "Low · @only A\nB",
    "@only A @only B",
  ]) {
    expect(memoryAudience(note(tag))).toBeNull();
    expect(forAssistant(note(tag))).toBe(false);
    expect(forAssistant(note(tag), "Writer")).toBe(false);
  }
  for (const tag of [
    " @only Writer ",
    "Low · @Only   writer",
    "High·@ONLY Writer",
  ]) {
    expect(forAssistant(note(tag), "writer")).toBe(true);
    expect(forAssistant(note(tag), "Reader")).toBe(false);
    expect(forAssistant(note(tag))).toBe(false);
  }
  expect(forAssistant(note("@only Éva"), "E\u0301va")).toBe(true);
  expect(forAssistant(note("Style"))).toBe(true);
});
