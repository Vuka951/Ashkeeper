import { test, expect } from "vitest";
import {
  weather,
  videoSize,
  particles,
  particleAt,
  loopMs,
} from "../src/lib/utils/weatherAnimation";
test("Even frame dimensions fit a 768-pixel side and preserve orientation", () => {
  for (const [w, h] of [
    [512, 512],
    [1536, 256],
    [2048, 1024],
    [831, 1279],
    [3, 7],
  ]) {
    const [x, y] = videoSize(w, h);
    expect(Math.max(x, y)).toBeLessThanOrEqual(768);
    expect((x % 2) + (y % 2)).toBe(0);
    expect(Math.sign(x - y)).toBe(Math.sign(w - h));
  }
});
test("Animation particles stay bounded and repeat exactly for preview and export", () => {
  for (const effect of weather) {
    const field = particles(effect);
    expect(field.length).toBeLessThanOrEqual(240);
    expect(field).toEqual(particles(effect));
    for (const p of field) {
      expect(particleAt(p, effect, 0)).toEqual(particleAt(p, effect, loopMs));
      for (let time = 0; time < loopMs; time += 50) {
        const { x, y, alpha } = particleAt(p, effect, time);
        if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1 && alpha >= 0 && alpha <= 1))
          throw Error("Particle out of range");
      }
    }
  }
});
test("Wind direction and particle density preserve seamless loops", () => {
  for (const effect of weather) {
    const dense = particles(effect, "Dense");
    expect(dense.length).toBeLessThanOrEqual(360);
    expect(dense.slice(0, particles(effect).length)).toEqual(particles(effect));
    expect(particles(effect, "Sparse").length).toBeLessThan(
      particles(effect).length,
    );
    for (const direction of [-1, 0, 1] as const) {
      const sample = { ...dense[0], start: 0.4, lane: 0.5 };
      expect(particleAt(sample, effect, 0, direction)).toEqual(
        particleAt(sample, effect, loopMs, direction),
      );
      const dx =
        particleAt(sample, effect, 0, direction).x -
        particleAt(sample, effect, 0, 0).x;
      expect(Math.sign(dx)).toBe(direction);
    }
  }
});
