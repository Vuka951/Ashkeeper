import { type ToolMemory } from "../src/lib/queries/toolMemory";
import { test, expect, vi, beforeEach } from "vitest";
import { reply } from "../src/lib/queries/desktop";
import { invoke } from "@tauri-apps/api/core";
import { runComputer } from "../src/lib/queries/chatTools";
import {
  catalog,
  decodeCall,
  selectedNames,
} from "../src/lib/utils/toolCatalog";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("../src/lib/queries/desktop", () => ({ reply: vi.fn() }));
const task = "Duplicate both screenshots on Desktop";
const matches = ["Screenshot A.png", "Screenshot B.png", "Sunset.jpg"];
const args = () => ({
  task,
  model: "test",
  thinking: false,
  progress: vi.fn(),
  commands: [],
  signal: new AbortController().signal,
  automatic: true,
  connect: vi.fn(async () => ({ id: "grant", desktop: true, path: "Desktop" })),
  review: vi.fn(),
  pick: vi.fn(async () => [] as string[]),
});
const calls = vi.mocked(reply);
const ipc = vi.mocked(invoke);
const packet = (name: string, parameters: unknown) =>
  JSON.stringify({
    calls: [
      {
        type: "function",
        function: { name, arguments: JSON.stringify(parameters) },
      },
    ],
  });
function propose(name: string, parameters: unknown) {
  calls.mockImplementationOnce(async ({ emit }) => {
    emit(packet(name, parameters));
    return true;
  });
}
beforeEach(() => {
  vi.resetAllMocks();
});
test("rejects foreign tools, extra keys, invalid IDs and attempts to escalate a search", () => {
  expect(
    decodeCall(
      packet("duplicate_files", { ids: [1] }),
      catalog("Find notes", []),
      0,
    ),
  ).toBeNull();
  expect(
    decodeCall(
      packet("search_files", { query: "x", path: "/" }),
      catalog(task, []),
      0,
    ),
  ).toBeNull();
  for (const ids of [[1, 1], [0], [4], ["1"], ["../file"], []])
    expect(selectedNames(ids, matches)).toBeNull();
});
test("permission denial and cancellation stop the loop", async () => {
  propose("list_images", {});
  ipc.mockResolvedValueOnce(null);
  expect(await runComputer(args())).toContain("canceled");
  expect(calls).toHaveBeenCalledTimes(1);
  const controller = new AbortController();
  propose("list_images", {});
  ipc.mockImplementationOnce(async () => {
    controller.abort();
    return { matches };
  });
  expect(await runComputer({ ...args(), signal: controller.signal })).toContain(
    "Stopped",
  );
  expect(calls).toHaveBeenCalledTimes(2);
  expect(ipc).toHaveBeenCalledTimes(2);
});
test("ambiguous screenshots always require a choice", async () => {
  const options = args();
  propose("list_images", {});
  propose("duplicate_files", { ids: [1, 2] });
  ipc.mockResolvedValueOnce({ matches: [...matches, "Screenshot C.jpg"] });
  expect(await runComputer(options)).toContain("No copies made");
  expect(options.pick).toHaveBeenCalledOnce();
  expect(ipc).toHaveBeenCalledTimes(1);
});
test("bounds repeated searches and a misbehaving model cannot trigger writes", async () => {
  const options = args();
  for (let i = 0; i < 8; i++) propose("search_files", { query: "same" });
  ipc.mockResolvedValue({ matches: [], skipped: 0, limited: false });
  await runComputer(options);
  expect(calls.mock.calls.length).toBeLessThanOrEqual(4);
  expect(ipc.mock.calls.map((c) => c[0])).toEqual([
    "file_action",
    "list_images",
  ]);
});
test("partial copy errors report the verified names without repeating writes", async () => {
  propose("list_images", {});
  propose("duplicate_files", { ids: [1, 2] });
  ipc
    .mockResolvedValueOnce({ matches, skipped: 0, limited: false })
    .mockResolvedValueOnce({
      created: ["Screenshot A copy.png"],
      error: "Stopped at B.",
    });
  const result = await runComputer(args());
  expect(result).toContain("Screenshot A copy.png");
  expect(result).toContain("Stopped at B.");
  expect(ipc).toHaveBeenCalledTimes(2);
});
test("a negative instruction cannot trigger a duplicate", async () => {
  await runComputer({ ...args(), task: "Do not duplicate the screenshots" });
  expect(ipc).not.toHaveBeenCalled();
  expect(calls).not.toHaveBeenCalled();
});

test("finding existing copies cannot create files", async () => {
  for (const task of [
    "Find copies of both screenshots",
    "List duplicate screenshots on desktop",
    "How do I copy screenshots?",
  ]) {
    await runComputer({ ...args(), task });
  }
  expect(ipc).not.toHaveBeenCalled();
  expect(calls).not.toHaveBeenCalled();
});
test("a Desktop copy request cannot run in another folder", async () => {
  propose("list_images", {});
  const options = args();
  options.connect.mockResolvedValue({
    id: "elsewhere",
    desktop: false,
    path: "Downloads",
  });
  expect(await runComputer(options)).toContain("choose Desktop");
  expect(ipc).not.toHaveBeenCalled();
});
test("screenshot lists leave out other photos", async () => {
  ipc.mockResolvedValueOnce({ matches, limited: false, skipped: 0 });
  const text = await runComputer({
    ...args(),
    task: "List screenshots on my desktop",
  });
  expect(text).toContain("Screenshot A.png");
  expect(text).not.toContain("Sunset.jpg");
  expect(calls).not.toHaveBeenCalled();
});

test("qualified requests leave the choice to the user", async () => {
  const options = args();
  propose("list_images", {});
  propose("duplicate_files", { ids: [1, 2] });
  ipc.mockResolvedValueOnce({ matches, skipped: 0, limited: false });
  await runComputer({
    ...options,
    task: "Duplicate both screenshots from yesterday",
  });
  expect(options.pick).toHaveBeenCalledOnce();
  expect(ipc).toHaveBeenCalledTimes(1);
});
test("a negative instruction cannot trigger a proposed folder creation", async () => {
  propose("create_folder", { name: "Images" });
  await runComputer({
    ...args(),
    task: "Do not create a folder called Images",
  });
  expect(ipc).not.toHaveBeenCalled();
});

test("follow-ups use a live receipt and never accept names from the model", async () => {
  const memory: ToolMemory = {};
  const opts = { ...args(), memory, connectedId: "grant" };
  ipc.mockResolvedValueOnce({ matches, skipped: 0, limited: false });
  await runComputer({ ...opts, task: "List screenshots on Desktop" });
  expect(await runComputer({ ...opts, task: "what did you find?" })).toContain(
    "Screenshot A.png",
  );
  ipc.mockResolvedValueOnce({
    created: ["Screenshot A copy.png", "Screenshot B copy.png"],
    receipt: "abcd",
  });
  opts.pick.mockResolvedValueOnce(matches.slice(0, 2));
  await runComputer({ ...opts, task: "duplicate those" });
  const task = "Now move those copies into a new folder called Archive";
  expect(await runComputer({ ...opts, task, connectedId: "other" })).toContain(
    "don’t have",
  );
  await runComputer({ ...opts, task: "Move those copies into ../Desktop" });
  expect(ipc).toHaveBeenCalledTimes(2);
  ipc.mockResolvedValueOnce(null);
  expect(await runComputer({ ...opts, task })).toContain("canceled");
  ipc.mockResolvedValueOnce({
    moved: ["Archive/Screenshot A copy.png", "Archive/Screenshot B copy.png"],
  });
  expect(await runComputer({ ...opts, task })).toContain(
    "Archive/Screenshot B copy.png",
  );
  expect(await runComputer({ ...opts, task })).toContain("don’t have");
  expect(ipc).toHaveBeenCalledTimes(4);
  expect(calls).not.toHaveBeenCalled();
});

test("the Desktop screenshot wording and common locations use the OS resolver", async () => {
  const options = args();
  ipc.mockResolvedValue({ matches, limited: false, skipped: 0 });
  for (const [text, location] of [
    ["can you tell me what images i have on the desktop", "desktop"],
    ["Show pictures in Downloads", "downloads"],
    ["List images in the Pictures folder", "pictures"],
    ["List screenshots in Documents", "documents"],
  ]) {
    await runComputer({ ...options, task: text });
    expect(options.connect).toHaveBeenLastCalledWith(location);
  }
  expect(calls).not.toHaveBeenCalled();
});
test("find subfolders by name within a live grant and ask on ambiguous follow-ups", async () => {
  const memory: ToolMemory = {};
  const opts = { ...args(), memory, connectedId: "grant" };
  const hits = [
    { location: null, relative: "Books/Archive" },
    { location: null, relative: "Work/Archive" },
  ];
  ipc.mockResolvedValueOnce({ hits, limited: false, skipped: 0 });
  const text = await runComputer({
    ...opts,
    task: "Find a folder called Archive",
  });
  expect(text).toContain("Books/Archive");
  expect(ipc).toHaveBeenCalledWith("find_folders", {
    id: "grant",
    query: "Archive",
  });
  expect(await runComputer({ ...opts, task: "Use that folder" })).toContain(
    "Which one",
  );
  expect(await runComputer({ ...opts, task: "Use folder 3" })).toContain(
    "Choose a number",
  );
  expect(opts.connect).not.toHaveBeenCalled();
  await runComputer({ ...opts, task: "Use folder 2" });
  expect(opts.connect).toHaveBeenCalledWith(undefined, hits[1]);
});
test("a local model can call find_folders but cannot supply a path", async () => {
  const opts = args();
  const task = "Could you look around for folders about books?";
  propose("find_folders", { query: "books" });
  ipc.mockResolvedValueOnce({ hits: [], limited: false, skipped: 0 });
  await runComputer({ ...opts, task });
  expect(ipc).toHaveBeenCalledWith("find_folders", {
    query: "books",
    id: undefined,
  });
  propose("find_folders", { query: "../books" });
  expect(await runComputer({ ...opts, task })).toContain("without a path");
  expect(ipc).toHaveBeenCalledTimes(1);
});

test("a named image folder resolves a single exact match and stops on ambiguity", async () => {
  const options = { ...args(), task: "Show images in the Travel folder" };
  const hit = { location: "documents", relative: "Books/Travel" };
  ipc.mockResolvedValueOnce({ hits: [hit], limited: false, skipped: 0 });
  ipc.mockResolvedValueOnce({ matches, limited: false, skipped: 0 });
  expect(await runComputer(options)).toContain("Sunset.jpg");
  expect(options.connect).toHaveBeenCalledWith(undefined, hit);
  ipc.mockResolvedValueOnce({
    hits: [hit, { location: "pictures", relative: "Travel" }],
    limited: false,
    skipped: 0,
  });
  expect(await runComputer(options)).toContain("Use folder 1");
  expect(options.connect).toHaveBeenCalledTimes(1);
  expect(ipc).toHaveBeenCalledTimes(3);
});
