import { crc32, inflateSync } from "node:zlib";
import { expect, test, vi } from "vitest";
import { encodeLoop } from "../src/lib/utils/weatherPng";

test("Animated PNG chunks have valid checksums, frame times, stream order and self-contained frames", async () => {
  const png = await encodeLoop(
    2,
    1,
    (ms) => new Uint8ClampedArray([ms / 125, 2, 3, 255, 1, 2, 3, 255]),
    new AbortController().signal,
  );
  const raw = Buffer.from(await png.arrayBuffer());
  expect(raw.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  let offset = 8,
    sequence = 0,
    frames = 0;
  while (offset < raw.length) {
    const n = raw.readUInt32BE(offset),
      tag = raw.subarray(offset + 4, offset + 8).toString("ascii");
    const payload = raw.subarray(offset + 8, offset + 8 + n);
    expect(crc32(raw.subarray(offset + 4, offset + 8 + n))).toBe(
      raw.readUInt32BE(offset + 8 + n),
    );
    if (tag === "acTL") expect(payload.readUInt32BE(0)).toBe(32);
    if (tag === "fcTL" || tag === "fdAT")
      expect(payload.readUInt32BE(0)).toBe(sequence++);
    if (tag === "fcTL") expect(payload.readUInt16BE(22)).toBe(8);
    if (tag === "IDAT" || tag === "fdAT") {
      expect(tag).toBe(frames ? "fdAT" : "IDAT");
      const row = inflateSync(payload.subarray(frames ? 4 : 0));
      expect(Array.from(row)).toEqual([
        1,
        frames,
        2,
        3,
        255,
        (1 - frames) & 255,
        0,
        0,
        0,
      ]);
      frames++;
    }
    offset += n + 12;
  }
  expect(offset).toBe(raw.length);
  expect(frames).toBe(32);
  expect(raw.subarray(-8, -4).toString()).toBe("IEND");
});
test("Animation stops between frames and rejects oversized or incomplete frame sources", async () => {
  const job = new AbortController();
  const draw = vi.fn(() => {
    job.abort();
    return new Uint8ClampedArray(4);
  });
  await expect(encodeLoop(300, 300, draw, job.signal)).rejects.toThrow(
    "dimensions",
  );
  await expect(
    encodeLoop(1, 1, () => new Uint8ClampedArray(3), job.signal),
  ).rejects.toThrow("Incomplete");
  await expect(encodeLoop(1, 1, draw, job.signal)).rejects.toThrow();
  expect(draw).toHaveBeenCalledOnce();
});
