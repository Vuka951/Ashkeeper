import { test, expect } from "vitest";
import { privateLocations } from "../src/lib/utils/sourcePrivacy";
test("review messages expose locations and never the matched literals", () => {
  expect(
    privateLocations({ name: "a.ts", text: '\nconst apiKey = "sample-value"' }),
  ).toEqual(["a.ts · line 2"]);
  expect(
    privateLocations({
      name: "a",
      text: "",
      documents: [
        { name: "b", text: '{"password": "sample"}' },
        { name: "c", text: "// Authorization: Bearer demo" },
      ],
    }),
  ).toEqual(["b · line 1", "c · line 1"]);
  expect(
    privateLocations({ name: "a", text: "const apiKey = process.env.KEY" }),
  ).toEqual([]);
});
