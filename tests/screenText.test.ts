import { expect, vi, test, afterEach } from "vitest";
import { screenRegion, screenLines } from "../src/lib/utils/screenText";
afterEach(() => vi.unstubAllGlobals());
test("Only pixels in the selected area are prepared for OCR", () => {
  const source = {
    width: 800,
    height: 640,
    toDataURL: vi.fn(),
  } as unknown as HTMLCanvasElement;
  const drawImage = vi.fn();
  const crop = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage }),
    toDataURL: () => "data:image/png;base64,region",
  };
  vi.stubGlobal("document", { createElement: () => crop });
  expect(screenRegion(source, { left: 150, top: 45, w: 120, h: 75 })).toBe(
    "region",
  );
  expect(crop).toMatchObject({ width: 120, height: 75 });
  expect(drawImage).toHaveBeenCalledWith(source, -150, -45);
  expect(source.toDataURL).not.toHaveBeenCalled();
  for (const x of [-1, 0.5, NaN, 790])
    expect(() =>
      screenRegion(source, { left: x, top: 0, w: 40, h: 8 }),
    ).toThrow();
});
test("Screen text is bounded and removes hidden control codes", () => {
  expect(screenLines("File\r\n \nTools\u202e\0\n项目 2\u2028Save")).toEqual([
    "File",
    "Tools",
    "项目 2",
    "Save",
  ]);
  for (const raw of ["  ", "a".repeat(8001), "a\n".repeat(121)])
    expect(() => screenLines(raw)).toThrow();
});
import { chosenLines, privateLine } from "../src/lib/utils/screenText";
test("Unmarked selection omits privacy hints, preserves line order and distinguishes repeated lines", () => {
  const lines = [
    "Save",
    "Password: abc",
    "Export",
    "Save",
    "a@b",
    "Code 1 2 3 4 5 6",
    "API_KEY = secret",
  ];
  expect(lines.map(privateLine)).toEqual([
    false,
    true,
    false,
    false,
    true,
    true,
    true,
  ]);
  expect(chosenLines(lines, new Set([3, 2, 99]))).toBe("Export\nSave");
  expect(chosenLines(lines, new Set())).toBe("");
});
