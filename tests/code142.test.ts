import { expect, test } from "vitest";
import { attachmentText } from "../src/lib/utils/files";
const file = {
  name: "lib.rs",
  text: Array.from({ length: 5000 }, (_, i) => "row " + (i + 1)).join("\r\n"),
};
test("line questions preserve exact one-based locations and handle CRLF", () => {
  expect(attachmentText(file, "Review lines 4678–4679")).toBe(
    "4678 | row 4678\n4679 | row 4679",
  );
  expect(attachmentText(file, "Explain line 4800")).toContain(
    "4799 | row 4799",
  );
  expect(attachmentText(file, "Check line 5001")).toContain("beyond");
  expect(attachmentText(file, "Check lines 33 to 3")).toContain("Invalid");
});
test("minified lines stay bounded and prose is left alone", () => {
  expect(
    attachmentText({ ...file, text: "a".repeat(500000) }, "Check line 1")
      .length,
  ).toBeLessThan(3850);
  expect(attachmentText({ name: "poem.txt", text: "night" }, "line 1")).toBe(
    "night",
  );
});
