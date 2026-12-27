import { readFileSync } from "node:fs";
import { test, expect } from "vitest";

test("the desktop release and both lockfiles match the npm version", () => {
  const read = (file: string) => readFileSync(file, "utf8");
  const { version } = JSON.parse(read("package.json"));
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  const lock = JSON.parse(read("package-lock.json"));
  expect(lock.version).toBe(version);
  expect(lock.packages[""].version).toBe(version);
  expect(JSON.parse(read("src-tauri/tauri.conf.json")).version).toBe(version);
  for (const file of ["Cargo.toml", "Cargo.lock"]) {
    const app = read("src-tauri/" + file)
      .split(/^\[+package\]+\s*$/m)
      .filter((section) => /^name = "ashkeeper"$/m.test(section));
    expect(app, file).toHaveLength(1);
    expect(app[0].match(/^version = "([^"]+)"$/m)?.[1], file).toBe(version);
  }
});
