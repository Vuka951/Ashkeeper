import { expect, test } from "vitest";
import {
  toolOverview,
  guideMatches,
  guideAction,
  helpQuestion,
  openRequest,
  helpPrompt,
} from "../src/lib/utils/guide";
test.each([
  ["Where is my workspace?", "workspace"],
  ["Where are the assistants?", "cinders"],
  ["How do I make a cave map in Ashkeeper?", "canvas"],
  ["/help voice conversation", "voice"],
  ["/help", "guide"],
])("Guide answers %s", (q, panel) => {
  const query = helpQuestion(q)!;
  const hits = guideMatches(query);
  expect(guideAction(hits[0])?.panel).toBe(panel);
  const messages = helpPrompt(query, hits);
  expect(messages).toHaveLength(2);
  expect(messages[1].content).toContain(hits[0].name);
});
test("Only whole navigation requests open tools", () => {
  expect(openRequest("Show me the assistants")).toBe("cinders");
  expect(openRequest("Can you open my workspace?")).toBe("workspace");
  expect(openRequest("Open Canvas and erase the image")).toBeUndefined();
  expect(openRequest("Explain this: open Library")).toBeUndefined();
  expect(helpQuestion("How do I paint a canvas with oils?")).toBeUndefined();
  expect(guideMatches("xyzzy")).toEqual([]);
});

test("Specific help omits incidental mentions and help examples", () => {
  expect(
    guideMatches("How do I make a cave map in Ashkeeper?").map((h) => h.name),
  ).toEqual(["Top-down cave maps"]);
});

test("The short help tour distinguishes installed and missing tools", () => {
  const q = helpQuestion("/help")!;
  const hits = guideMatches(q);
  expect(hits.map((item) => item.name)).toEqual([
    "Ask Ashkeeper for help",
    "Finding tools",
  ]);
  const answer = toolOverview({
    image: [],
    music: true,
    sfx: true,
    song: false,
  });
  expect(answer).toContain(
    "Ready to generate** · instrumental music, sound effects",
  );
  expect(answer).toContain(
    "Check setup** · images (Canvas) in Settings → Model library.",
  );
  expect(answer).toContain(
    "Songs with vocals require the optional ACE-Step engine",
  );
  const [, question] = helpPrompt(q, hits);
  expect(question.content).toContain(q);
});

test("City help and cave help lead to different tools", () => {
  expect(guideMatches("How do I make a city map?")[0]?.name).toBe(
    "Illustrated and playable maps",
  );
});

test.each([
  ["How can I fix a possible mismatch?", "Fix a possible mismatch"],
  ["Where can I view artwork fullscreen?", "View artwork fullscreen"],
  ["How do I resume queued messages?", "Resume queued messages"],
  ["How do connected creations work?", "Connected creations"],
])("Fireside help finds %s", (q, name) => {
  expect(guideMatches(q)[0]?.name).toBe(name);
});

test.each([
  ["patch review", "Patch review and unified diffs"],
  ["acceptance checks", "Code syntax and acceptance checks"],
  ["CSV", "Explore CSV and TSV records"],
  ["calc", "Local calculator and /calc"],
  ["dictation review", "Dictation review and corrections"],
  ["calendar tasks", "Import calendar tasks"],
  ["time zones", "Calendar arithmetic, elapsed time and time zones"],
  ["animated PNG", "Animated PNG and frame export"],
  ["preview memory", "Preview memory and review preferences"],
  ["code workshop", "Code workshop and /code"],
  ["related source files", "Choose related source files"],
  ["mac window tools", "Mac window tools"],
  ["project tasks", "Project tasks and checklists"],
  ["agenda", "Agenda and prerequisites"],
  ["check an answer", "Check an answer"],
  ["team", "Team planning and review"],
  ["keeper outfit", "Keeper personality, outfit and camp"],
  ["redact a screenshot", "Screenshot privacy and redaction"],
  ["animate an image", "Animate an image and save video"],
  ["compare documents", "Compare documents and inspect code lines"],
  ["balance vocals", "Balance vocals and backing"],
  ["rewind", "Travel between map pins and rewind"],
])("Offline help finds %s", (query, title) => {
  expect(guideMatches(helpQuestion("/help " + query)!)[0]?.name).toBe(title);
});
