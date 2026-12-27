import { test, expect } from "vitest";
import { calculate } from "../src/lib/utils/calculation";
test("chat calculations preserve entered decimal precision and operator order", () => {
  for (const [text, expected] of [
    ["0.1+0.2", "0.3"],
    ["-2 * (3+4) + 10 ÷ 2", "-9"],
    [".5×-2", "-1"],
    ["1/3", "1/3 ≈ 0.333333333333"],
    ["9007199254740993 + 1", "9007199254740994"],
  ]) {
    expect(calculate(text).value).toBe(expected);
  }
});
test("declines names, ambiguous arithmetic, division by zero and unbounded input", () => {
  for (const input of [
    "1 1",
    "1/0",
    "()",
    "1.1.1",
    "12(3)",
    "eval(1)",
    "1e3",
    "2**5",
    "(".repeat(22) + "1" + ")".repeat(22),
    "1".repeat(241),
  ])
    expect(() => calculate(input)).toThrow();
});
test("shows each reduction in calculation order without rounding subsequent input", () => {
  const { steps, value } = calculate("1/3*3+2");
  expect(steps[0]).toContain("(1) / (3)");
  expect(steps).toHaveLength(3);
  expect(value).toBe("3");
});
test("distinguishes percent of, discounts and signed relative change", () => {
  expect(calculate("12.5% of 80").value).toBe("10");
  expect(calculate("12.5% off 80").value).toBe("70");
  expect(calculate("percent change from 20 to 15").value).toBe("(-25)%");
  expect(() => calculate("percent change from 0 to 1")).toThrow();
});
test("converts like units across metric and customary scales", () => {
  expect(calculate("1 mi to m").value).toBe("1609.344 m");
  expect(calculate("12 in in ft").value).toBe("1 ft");
  expect(calculate("1 lb to kg").value).toBe("0.45359237 kg");
  expect(calculate("1.5h to min").value).toBe("90 min");
  expect(() => calculate("12 m to kg")).toThrow("matching");
});
test("uses civil calendar days across leap years and daylight saving time", () => {
  expect(calculate("2024-02-28 + 1 day").value).toBe("2024-02-29");
  expect(calculate("2024-03-01 - 2 days").value).toBe("2024-02-28");
  expect(calculate("days from 2025-03-08 to 2025-03-10").value).toBe("2 days");
  expect(() => calculate("2025-02-29 + 1 day")).toThrow();
  expect(() => calculate("9999-12-31 + 1 day")).toThrow();
});
test("includes the local offset on each side of a repeated hour", () => {
  expect(calculate("2025-11-02 05:30 UTC to America/New_York").value).toBe(
    "2025-11-02 01:30 GMT-04:00",
  );
  expect(calculate("2025-11-02 06:30 UTC to America/New_York").value).toBe(
    "2025-11-02 01:30 GMT-05:00",
  );
  expect(() => calculate("2025-11-02 06:30 UTC to Unknown/Place")).toThrow();
});
test("adds elapsed time without wrapping at midnight", () => {
  expect(calculate("duration 23:59:58 + 0:00:03 + 1:15").value).toBe(
    "25:15:01",
  );
  expect(() => calculate("duration 1:70")).toThrow();
});
import { calculationRequest } from "../src/lib/utils/calculationRequest";
test("routes whole direct questions while preserving prose and pasted instructions", () => {
  expect(calculationRequest("What is 12.5% of 120?")).toBe("12.5% of 120");
  expect(calculationRequest("Convert 15 min to s")).toBe("15 min to s");
  expect(calculationRequest("calculate 2 + 3")).toBe("2 + 3");
  for (const draft of [
    "What is 2025-03-02?",
    "What is 12/25?",
    "What is 2+2 in Python?",
    "Here: /calc 2+2",
    "/calculate 20",
    "convert 1 MB to bytes",
    "what is 2+2?\nwrite a poem",
  ])
    expect(calculationRequest(draft)).toBeUndefined();
});
test("compares exact results even if their rounded approximations match", () => {
  expect(calculate("0.1+0.2=0.3").value).toBe("Equal");
  expect(calculate("1/3=0.333333333333").value).toBe("Different");
  expect(calculate("1/3=7/21").value).toBe("Equal");
  expect(() => calculate("2=2=2")).toThrow();
});
test("respects SI prefix case and rejects ambiguous ISO arithmetic", () => {
  for (const bad of [
    "1 Mg to kg",
    "1 ML to L",
    "1 Ms to min",
    "2025-03-02 + 1",
  ]) {
    expect(() => calculate(bad)).toThrow();
    expect(calculationRequest("Calculate " + bad)).toBeUndefined();
  }
  expect(calculate("1 mL to L").value).toBe("0.001 L");
  expect(calculationRequest("Calculate 7-5")).toBe("7-5");
  expect(calculationRequest("Calculate (2)*3")).toBe("(2)*3");
  expect(
    calculate("percent change from " + "1".repeat(120) + " to 2").value,
  ).toContain("%");
});
import { localCommandNotice } from "../src/lib/utils/calculationRequest";
test("local commands cannot fall through to model requests or the queue", () => {
  expect(localCommandNotice(" /CALC 2+3", true, false)).toMatch(/attachment/);
  for (const command of ["/calc", "/code fix"])
    expect(localCommandNotice(command, false, true)).toMatch(/Wait/);
  expect(localCommandNotice("/code fix", true, false)).toBeUndefined();
  expect(localCommandNotice("Discuss /calc", true, true)).toBeUndefined();
});
