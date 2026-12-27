import { test, expect } from "vitest";
import { nearbySources } from "../src/lib/utils/sourceLinks";
const files = [
  "app/main.ts",
  "app/helper.ts",
  "app/tool/index.js",
  "data.json",
  "unrelated.ts",
].map((path) => ({ path, file: new File([], path) }));
test("uses relative names only and leaves other contents unread", () => {
  const text = `import {f} from './helper.js';
 export {x} from "./tool";
 const a = require('../data.json');
 const loop = import("./main");
 import 'unrelated'; import '../../unrelated.ts';`;
  expect(
    nearbySources({ text, name: "app/main.ts" }, files).map((f) => f.path),
  ).toEqual(["app/helper.ts", "app/tool/index.js", "data.json"]);
});
