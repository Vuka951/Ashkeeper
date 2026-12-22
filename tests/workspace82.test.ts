import { expect, test, vi } from "vitest";
import { fitPanel, shiftPanel } from "../src/lib/utils/panelBounds";
import {
  takeDrag,
  clearDrag,
  dragAsset,
  beginDrag,
} from "../src/components/chat/shelfDrag";

test("Workspace movement and resizing stay inside the viewport", () => {
  const box = { left: 300, top: 100, width: 550, height: 400 };
  expect(shiftPanel(box, false, 1200, 600, 1024, 768)).toEqual({
    ...box,
    left: 466,
    top: 360,
  });
  expect(shiftPanel(box, false, -1200, -600, 1024, 768)).toEqual({
    ...box,
    left: 8,
    top: 8,
  });
  expect(shiftPanel(box, true, 1200, 600, 1024, 768)).toEqual({
    ...box,
    width: 716,
    height: 660,
  });
  expect(shiftPanel(box, true, -1200, -600, 1024, 768)).toEqual({
    ...box,
    width: 430,
    height: 300,
  });
  expect(fitPanel({ ...box, width: 900, height: 900 }, 580, 520)).toEqual({
    left: 8,
    top: 8,
    width: 564,
    height: 504,
  });
});
test("A media drop requires a current handle and loads only after acceptance", async () => {
  let key = "";
  const transfer = {
    setData: (_: string, v: string) => {
      key = v;
    },
    getData: () => key,
  } as unknown as DataTransfer;
  let loads = 0;
  const item = {
    id: 1,
    kind: "music" as const,
    prompt: "Wind",
    seconds: 20,
    seed: 1,
    created: 0,
    elapsed: 0,
  };
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => fn());
  beginDrag(
    transfer,
    async () => {
      loads++;
      return { name: "Studio", text: "Wind" };
    },
    item,
  );
  vi.unstubAllGlobals();
  expect(dragAsset()).toBe(item);
  expect(key).not.toContain("Wind");
  expect(
    takeDrag({ getData: () => "other" } as unknown as DataTransfer),
  ).toBeUndefined();
  expect(loads).toBe(0);
  const load = takeDrag(transfer)!;
  clearDrag();
  expect(takeDrag(transfer)).toBeUndefined();
  expect((await load()).name).toBe("Studio");
  expect(loads).toBe(1);
});
