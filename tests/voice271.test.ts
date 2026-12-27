import { expect, test } from "vitest";
import { sameDraft } from "../src/lib/utils/dictationEdit";
test("never insert or undo speech after an edit, unmount or chat switch", () => {
  const field = {
    value: "hello",
    isConnected: true,
    selectionStart: 2,
    selectionEnd: 5,
  };
  expect(sameDraft(field, field, "hello")).toBe(true);
  expect(sameDraft(field, { ...field }, "hello")).toBe(false);
  expect(sameDraft(field, null, "hello")).toBe(false);
  expect(sameDraft(field, field, "edited")).toBe(false);
  field.isConnected = false;
  expect(sameDraft(field, field, "hello")).toBe(false);
});
