import { expect, test } from "vitest";
import { taskAgenda, type AgendaView } from "../src/lib/utils/taskAgenda";

const tasks = [
  "",
  "2027-01-03",
  "2026-12-27",
  "2027-01-04",
  "2026-12-26",
  "2026-12-25",
].map((due, i) => ({
  id: String(i),
  title: String(i),
  done: i === 5,
  due: due || undefined,
}));
function ids(view: AgendaView) {
  return taskAgenda(tasks, view, new Date(2026, 11, 27, 23)).map((t) => t.id);
}
test("agenda orders dated work, respects inclusive and exclusive bounds and leaves the source alone", () => {
  expect(ids("All")).toEqual(["4", "2", "1", "3", "0", "5"]);
  expect(ids("Due now")).toEqual(["4", "2"]);
  expect(ids("Next 7 days")).toEqual(["1"]);
  expect(ids("Open")).toHaveLength(5);
  expect(ids("Undated")).toEqual(["0"]);
  expect(ids("Done")).toEqual(["5"]);
  expect(tasks[0].id).toBe("0");
});
