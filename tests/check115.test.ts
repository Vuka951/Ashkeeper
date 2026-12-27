import { expect, test } from "vitest";
import { checkAnswer, checkRequest } from "../src/lib/queries/checkAnswer";
import { defaults } from "../src/lib/utils/inference";
import type { reply } from "../src/lib/queries/desktop";
const messages = [
  { role: "system", content: "Stay local" },
  { role: "user", content: "What is 4+4?" },
];
test("explicit check uses a bounded draft and only streams the reviewed answer", async () => {
  const seen: string[] = [];
  let text = "";
  const generate: typeof reply = async (request) => {
    seen.push(request.messages.at(-1)!.content);
    if (seen.length === 1) expect(request.settings?.max_tokens).toBe(512);
    request.emit(seen.length === 1 ? "5" : "8");
    return {
      context: 4096,
      prompt_tokens: null,
      completion_tokens: null,
      elapsed_ms: 0,
      first_ms: null,
      tokens_per_second: null,
      dropped: 0,
      truncated: false,
    };
  };
  await checkAnswer(
    {
      messages,
      model: "a",
      settings: defaults,
      thinking: true,
      emit: (chunk) => (text += chunk),
    },
    () => false,
    generate,
  );
  expect(seen).toHaveLength(2);
  expect(seen[1]).toContain('"5"');
  expect(seen[1]).toMatch(/What is 4\+4\?$/);
  expect(text).toBe("8");
  expect(messages[1].content).toBe(seen[0]);
});
test("stops and ordinary text never trigger another pass", async () => {
  expect(checkRequest("Example /check the name")).toBeUndefined();
  expect(checkRequest("/check my work")).toBe("my work");
  let calls = 0;
  await checkAnswer(
    { messages, model: "a", thinking: false, emit: () => {} },
    () => false,
    async () => {
      calls++;
      return null;
    },
  );
  expect(calls).toBe(1);
});
test("an already stopped check never starts inference", async () => {
  const result = await checkAnswer(
    { messages, model: "a", thinking: false, emit: () => {} },
    () => true,
    async () => {
      throw Error("unexpected generation");
    },
  );
  expect(result).toBeNull();
});
