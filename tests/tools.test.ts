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

test("capability questions and the screenshot typo never touch the disk", async () => {
  const opts = args();
  for (const task of [
    "can you reanem files?",
    "Can you rename files?",
    "What commands do you have?",
    "What can you do with files?",
  ]) {
    expect(await runComputer({ ...opts, task })).toContain("rename one");
  }
  expect(
    await runComputer({ ...opts, task: "Can you delete files?" }),
  ).toContain("can’t delete");
  expect(
    await runComputer({
      ...opts,
      commands: [
        {
          id: "trip",
          name: "Plan a trip",
          steps: [{ kind: "create", value: "{input}" }],
        },
      ],
      task: "Show my commands",
    }),
  ).toContain("Plan a trip (Create folder)");
  expect(opts.connect).not.toHaveBeenCalled();
  expect(ipc).not.toHaveBeenCalled();
  expect(calls).not.toHaveBeenCalled();
});
test("ordinary chat proposals only get read tools", async () => {
  const opts = { ...args(), task: "Where might my tax records be?" };
  ipc.mockResolvedValueOnce({
    matches: ["Taxes.pdf"],
    limited: false,
    skipped: 0,
  });
  expect(
    await runComputer({
      ...opts,
      proposal: packet("search_files", { query: "Tax" }),
    }),
  ).toContain("Taxes.pdf");
  await runComputer({
    ...opts,
    proposal: packet("rename_file", { file: "Taxes.pdf", to: "Else.pdf" }),
  });
  expect(ipc).toHaveBeenCalledTimes(1);
  expect(calls).not.toHaveBeenCalled();
});
test("numbered file follow-ups resolve the selected result and use the new name", async () => {
  const memory: ToolMemory = {};
  const opts = { ...args(), memory };
  ipc.mockResolvedValueOnce({
    matches: ["A.md", "B.md"],
    limited: false,
    skipped: 0,
  });
  expect(
    await runComputer({ ...opts, task: "What files are in Downloads?" }),
  ).toContain("B.md");
  expect(await runComputer({ ...opts, task: "Open it" })).toContain(
    "Which file",
  );
  ipc.mockResolvedValueOnce({ file: "C.md" });
  expect(
    await runComputer({ ...opts, task: "Rename file 2 to C.md" }),
  ).toContain("C.md");
  expect(ipc).toHaveBeenLastCalledWith("document", {
    id: "grant",
    file: "B.md",
    request: { kind: "rename", to: "C.md" },
  });
  ipc.mockResolvedValueOnce({ file: "C.md", text: "# trip" });
  expect(await runComputer({ ...opts, task: "Preview it" })).toContain(
    "# trip",
  );
  ipc.mockResolvedValueOnce(null);
  expect(await runComputer({ ...opts, task: "Open it" })).toContain("Canceled");
  expect(ipc).toHaveBeenLastCalledWith("document", {
    id: "grant",
    file: "C.md",
    request: { kind: "open" },
  });
  expect(calls).not.toHaveBeenCalled();
});
test("new notes are explicit and a partial filename cannot choose between matches", async () => {
  const opts = { ...args(), memory: {} };
  ipc.mockResolvedValueOnce({ file: "Trip.md" });
  await runComputer({
    ...opts,
    task: "Create a note called Trip.md in Documents",
  });
  expect(ipc).toHaveBeenLastCalledWith("document", {
    id: "grant",
    file: "Trip.md",
    request: { kind: "create_note", text: "" },
  });
  ipc.mockResolvedValueOnce({
    matches: ["Paris/Trip.md", "Rome/Trip.md"],
    limited: false,
    skipped: 0,
  });
  expect(await runComputer({ ...opts, task: "Open Trip.md" })).toContain(
    "Choose a file by number",
  );
  expect(ipc).toHaveBeenCalledTimes(2);
});

test("edit, preview and open the note made in this chat", async () => {
  const opts = { ...args(), connectedId: "grant", memory: {} };
  ipc.mockResolvedValueOnce({ file: "Trip.md" });
  await runComputer({ ...opts, task: "Create a note called Trip.md" });
  ipc.mockResolvedValueOnce(true);
  expect(
    await runComputer({ ...opts, task: "Append Pack a coat to it" }),
  ).toContain("Updated");
  expect(ipc).toHaveBeenLastCalledWith("edit_match", {
    id: "grant",
    edit: { file: "Trip.md", before: null, after: "Pack a coat" },
  });
  ipc.mockResolvedValueOnce({ file: "Trip.md", text: "Pack a coat" });
  expect(await runComputer({ ...opts, task: "Read it" })).toContain(
    "Pack a coat",
  );
  ipc.mockResolvedValueOnce({
    matches: ["Trip.md"],
    limited: false,
    skipped: 0,
  });
  ipc.mockResolvedValueOnce({ file: "Trip.md" });
  expect(
    await runComputer({ ...opts, task: "Find Trip.md and open it" }),
  ).toContain("default app");
});

test("a copy plan only offers tools that can continue through verification", () => {
  expect(
    catalog("Duplicate the screenshots on Desktop", []).map(
      (t) => t.function.name,
    ),
  ).toEqual(["search_files", "list_images", "duplicate_files"]);
});
