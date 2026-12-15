import { test, expect, type Locator } from "@playwright/test";
import type { Chat } from "../src/lib/types/chat";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let chats: Chat[] = [];
    let done: ((cancel: boolean) => void) | undefined;
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        transformCallback: () => 1,
        invoke: async (
          cmd: string,
          args: {
            file?: string;
            hit?: { relative: string };
            request: {
              tools?: { function: { name: string } }[];
              thinking: boolean;
              messages: { role: string; content: string }[];
            };
            tokens: { onmessage: (s: string) => void };
            notify: { onmessage: (s: string) => void };
            cancel: boolean;
            name: string;
            items: unknown[];
            id: string;
            chat: Chat;
          },
        ) => {
          switch (cmd) {
            case "models":
              if (localStorage.getItem("emptyLibrary")) return [];
              return [
                {
                  id: "small",
                  name: "Qwen3.5-2B-Q4_K_M",
                  size: 1280000000,
                  thinking: true,
                },
                {
                  id: "other",
                  name: "Other",
                  size: 2000000000,
                  thinking: false,
                },
              ];
            case "document":
              localStorage.setItem("document", JSON.stringify(args));
              return { file: args.file };
            case "list_files":
              return { matches: ["A.md", "B.md"], limited: false, skipped: 0 };
            case "move_copies":
              localStorage.setItem("move", JSON.stringify(args));
              return {
                moved: [
                  "Archive/Screenshot A copy.png",
                  "Archive/Screenshot B copy.png",
                ],
              };
            case "duplicate_files":
              localStorage.setItem("copies", JSON.stringify(args));
              return {
                receipt: "test-batch",
                created: ["Screenshot A copy.png", "Screenshot B copy.png"],
              };
            case "list_images":
              if (localStorage.getItem("testCopies"))
                return {
                  matches: [
                    "Screenshot A.png",
                    "Screenshot B.png",
                    "Screenshot A copy.png",
                    "family.jpg",
                  ],
                  limited: false,
                  skipped: 0,
                };
              return {
                matches: ["Sunset.JPG", "Lake.heic"],
                skipped: 0,
                limited: false,
              };
            case "edit_match":
              localStorage.setItem("edited", JSON.stringify(args));
              return true;
            case "find_folders":
              localStorage.setItem("search", JSON.stringify(args));
              return {
                hits: [
                  { location: "downloads", relative: "Travel/Archive" },
                  { location: "documents", relative: "Books/Archive" },
                ],
                skipped: 0,
                limited: false,
              };
            case "choose_workspace":
              localStorage.setItem("choice", JSON.stringify(args));
              return {
                id: "test-folder",
                path: args.hit?.relative ?? "Example folder",
                desktop: true,
              };
            case "forget_workspace":
              localStorage.removeItem("choice");
              return;
            case "file_action":
              localStorage.setItem("lastAction", JSON.stringify(args));
              if (localStorage.getItem("testCopies"))
                return { matches: [], limited: false, skipped: 0 };
              return {
                edit_allowed: localStorage.getItem("packing") === "one",
                created: false,
                limited: false,
                skipped: 0,
                matches:
                  localStorage.getItem("packing") === "one"
                    ? ["Travel/packing.md"]
                    : localStorage.getItem("packing")
                      ? ["Travel/packing.md", "Other/packing.txt"]
                      : ["example.txt"],
              };
            case "voice_status":
              return { whisper: true, model: true, playback: true };
            case "dictate":
              args.notify.onmessage("recording");
              return new Promise((resolve) => {
                done = (cancel) => resolve(cancel ? null : "test sentence");
              });
            case "speak":
              return new Promise((resolve) => {
                done = () => resolve(null);
              });
            case "voice_control":
              done?.(args.cancel);
              return;
            case "ready":
              return true;
            case "load_collection":
              return JSON.parse(localStorage.getItem(args.name) ?? "[]");
            case "save_collection":
              localStorage.setItem(args.name, JSON.stringify(args.items));
              return;
            case "history":
              return chats;
            case "reply":
              if (localStorage.getItem("autoSearch")) {
                localStorage.setItem(
                  "autoRequest",
                  JSON.stringify(args.request),
                );
                return {
                  calls: [
                    {
                      type: "function",
                      function: { name: "list_files", arguments: "{}" },
                    },
                  ],
                };
              }
              if (localStorage.getItem("testCopies")) {
                const request = args.request;
                localStorage.setItem("lastCall", JSON.stringify(request));
                const count = request.messages.filter(
                  (m) => m.role === "tool",
                ).length;
                const proposal =
                  count === 0
                    ? {
                        name: "search_files",
                        arguments: '{"query":"screenshots"}',
                      }
                    : count === 1
                      ? { name: "list_images", arguments: "{}" }
                      : { name: "duplicate_files", arguments: '{"ids":[1,2]}' };
                return { calls: [{ type: "function", function: proposal }] };
              }
              if (localStorage.getItem("packing")) {
                args.tokens.onmessage(
                  JSON.stringify({
                    kind: "edit",
                    value: "packing",
                    before: null,
                    after: "Raincoat",
                  }),
                );
                return true;
              }
              args.tokens.onmessage("Example ");
              args.tokens.onmessage("reply");
              return true;
            case "save_chat":
              chats = [
                args.chat,
                ...chats.filter((c) => c.id !== args.chat.id),
              ];
              return true;
            case "delete_chat":
              chats = chats.filter((c) => c.id !== args.id);
              return true;
            default:
              throw Error(cmd);
          }
        },
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "What’s on your mind?" }),
  ).toBeVisible();
});
test("model picker, attached code, saved chat and deletion", async ({
  page,
}) => {
  const field = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await page.getByText("Review code", { exact: true }).click();
  await expect(field).toHaveValue(/Review this/);
  await page.locator("input[type=file]").setInputFiles({
    name: "hello.ts",
    mimeType: "text/plain",
    buffer: Buffer.from("let hello = true"),
  });
  await expect(page.getByText("hello.ts")).toBeVisible();
  await field.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  await page.getByText("New chat").click();
  await page.getByText("Qwen 3.5 2B").click();
  await page.getByText("Other", { exact: true }).click();
  await expect(page.getByRole("switch")).toHaveCount(0);
  await page.getByRole("searchbox").fill("Example");
  await page
    .getByRole("navigation")
    .getByText(/Review this/)
    .click();
  await expect(page.getByText("Example reply")).toBeVisible();
  await page.getByRole("button", { name: /^Delete Review/ }).click();
  await page.getByRole("button", { name: "Delete chat", exact: true }).click();
  await expect(page.getByText("No matching chats.")).toBeVisible();
});
for (const width of [1440, 580]) {
  test("layout and Cinders at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 550 : 840 });
    await page.reload();
    await page.getByRole("textbox", { name: "Message Ashkeeper" }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath("home.png") });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    if (width === 580)
      await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByText("Cinders", { exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test("dictation edits a draft, cancels and stops playback", async ({
  page,
}) => {
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Insert here");
  await input.evaluate((e: HTMLTextAreaElement) => e.setSelectionRange(7, 11));
  const mic = page.getByRole("button", { name: "Dictate message" });
  await mic.click();
  await page.getByText("Done", { exact: true }).click();
  await expect(input).toHaveValue("Insert test sentence");
  await mic.click();
  await expect(page.getByText(/Listening/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(input).toHaveValue("Insert test sentence");
  await expect(input).toBeEditable();
  await input.press("Enter");
  await page.getByRole("button", { name: "Read aloud" }).click();
  await page.getByRole("button", { name: "Stop reading" }).click();
  await expect(mic).toBeEnabled();
});

test("custom Cinder survives reload, edits and deletion", async ({ page }) => {
  const show = () =>
    page.getByRole("button", { name: "Cinders", exact: true }).click();
  await show();
  await page.getByText("New Cinder").click();
  await page.getByLabel("Name", { exact: true }).fill("Proofread");
  await page
    .getByLabel("Instructions", { exact: true })
    .fill("Only correct typos.");
  await page.getByRole("button", { name: "Save and use" }).click();
  await expect(page.getByTitle("Remove Cinder")).toContainText("Proofread");
  await page.reload();
  await show();
  await page.getByRole("button", { name: "Edit Proofread" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Proofreader");
  await page.getByRole("button", { name: "Save and use" }).click();
  await show();
  await page.getByRole("button", { name: "Edit Proofreader" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete Cinder" }).click();
  await expect(page.getByTitle("Remove Cinder")).toHaveCount(0);
});

test("filenames stay out of chat until added to the draft", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Bonfires" }).click();
  await page.getByText("New Bonfire").click();
  await page.getByLabel("Name", { exact: true }).fill("Find examples");
  await page.getByLabel("Step 1").selectOption("find");
  await page.getByLabel("Filename contains").fill("example");
  await page.getByText("Save Bonfire").click();
  await page.getByText("Choose folder and run").click();
  await expect(page.getByText("example.txt")).toBeVisible();
  await expect(page.locator("textarea")).toHaveValue("");
  await page.getByText("Add filenames to draft").click();
  await expect(
    page.getByRole("textbox", { name: "Message Ashkeeper" }),
  ).toHaveValue("example.txt");
});

test("a saved Bonfire runs both steps and appends the answer without sending", async ({
  page,
}) => {
  const show = () => page.getByRole("button", { name: "Bonfires" }).click();
  await show();
  await page.getByText("New Bonfire").click();
  await page.getByLabel("Name", { exact: true }).fill("Code teacher");
  await page.getByText("Add step", { exact: true }).click();
  await page
    .getByLabel("Step 2", { exact: true })
    .selectOption({ label: "Explain a topic" });
  await page.getByText("Add step", { exact: true }).click();
  await page.getByRole("button", { name: "Remove step 3" }).click();
  await page.getByText("Save Bonfire").click();
  await expect(page.getByText("Run Bonfire")).toBeVisible();
  await page.reload();
  await show();
  await page.getByText("Code teacher").click();
  await page.getByLabel("Starting text").fill("let a = 0");
  await page.getByText("Run Bonfire").click();
  await expect(page.getByText("Done", { exact: true })).toHaveCount(2);
  await page.getByText("Append result to draft").click();
  await expect(
    page.getByRole("textbox", { name: "Message Ashkeeper" }),
  ).toHaveValue("Example reply");
});

test("a fresh library offers both verified model sizes", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("emptyLibrary", "yes"));
  await page.reload();
  await page.getByRole("button", { name: "Choose model" }).last().click();
  await expect(page.getByText("Download 1.28 GB")).toBeVisible();
  await expect(page.getByText("Download 2.74 GB")).toBeVisible();
});

test("reusable command has one input and forgets access on close", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const open = () => page.getByRole("button", { name: "Bonfires" }).click();
  await expect(
    page.getByRole("button", { name: "Commands", exact: true }),
  ).toHaveCount(0);
  await open();
  await page.getByText("New Bonfire").click();
  await page.getByLabel("Name", { exact: true }).fill("Plan trip");
  await page.getByLabel("Step 1").selectOption("create");
  await page.getByLabel("New folder name").fill("{input}");
  await page.getByText("Add step", { exact: true }).click();
  await page.getByLabel("Step 2", { exact: true }).selectOption("append");
  await page.getByLabel("Existing note").fill("Trips.md");
  await page.getByLabel("Text to add").fill("Planned {input}");
  await page.getByText("Save Bonfire").click();
  await expect(page.getByLabel("Input for this run")).toBeVisible();
  await page.reload();
  await open();
  await page.getByRole("button", { name: /^Plan trip / }).click();
  await page.getByLabel("Input for this run").fill("Prague");
  await page.getByText("Ask before each step").click();
  await page
    .getByRole("combobox", { name: "Create folder", exact: true })
    .selectOption("block");
  const button = page.getByText("Choose folder and run");
  await expect(button).toBeDisabled();
  await page
    .getByRole("combobox", { name: "Create folder", exact: true })
    .selectOption("allow");
  await button.click();
  await expect(page.getByText("Added text to “Trips.md”.")).toBeVisible();
  await expect(page.getByText("Created “Prague”.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("choice")))
    .toBeNull();
  await open();
  await page.getByRole("button", { name: /^Plan trip / }).click();
  await expect(page.getByText("Ask before each step")).toBeVisible();
  await expect(page.getByText("Disconnect", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("commands.png") });
});

test("split Desktop in ordinary chat resolves Desktop by name before listing images", async ({
  page,
}) => {
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Find all images on the d esktop");
  await input.press("Enter");
  await expect(page.getByText("Sunset.JPG", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("choice")!)),
  ).toMatchObject({ location: "desktop", permissions: { find: "ask" } });
  await expect(page.getByText("Example reply")).toHaveCount(0);
});

test("the Desktop image request runs through ordinary chat and shows real tool results", async ({
  page,
}, info) => {
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Can you list all files on my desktop that are images?");
  await input.press("Enter");
  await expect(page.getByText("Sunset.JPG", { exact: true })).toBeVisible();
  await expect(page.getByText("Lake.heic", { exact: true })).toBeVisible();
  await expect(page.getByText("Example reply")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Local only" })).toBeVisible();
  await expect(
    page.getByText("Name a folder in chat", { exact: false }),
  ).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("desktop.png") });
  await page.getByRole("button", { name: "New chat" }).first().click();
  await expect(page.getByRole("button", { name: "Local only" })).toHaveCount(0);
});
test("manual file edits search, disambiguate and save the reviewed text", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("packing", "true"));
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Find my packing list and add a raincoat");
  await input.press("Enter");
  const selector = page.getByRole("combobox", { name: "Choose the note" });
  await expect(selector).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("edited"))).toBeNull();
  await selector.selectOption("Travel/packing.md");
  await page.getByLabel("Text to append").fill("Yellow raincoat");
  await page.getByRole("button", { name: "Review change" }).click();
  await expect(page.getByText(/Updated “Travel/)).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("edited")!).edit),
  ).toEqual({
    file: "Travel/packing.md",
    before: null,
    after: "Yellow raincoat",
  });
});

test("always allow runs a single match but asks when several notes match", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("packing", "one"));
  await expect(
    page.getByRole("button", { name: "Computer commands" }),
  ).toHaveCount(0);
  await expect(page.getByLabel("File permissions")).toHaveCount(0);
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Find my packing list and add a raincoat");
  await input.press("Enter");
  await expect(page.getByText(/Updated “Travel/)).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("choice")!).permissions.edit,
    ),
  ).toEqual("ask");
  await page.evaluate(() => {
    localStorage.setItem("packing", "two");
    localStorage.removeItem("edited");
  });
  await input.fill("Find my packing list and add a raincoat");
  await input.press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Choose the note" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText(/Edit canceled/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("edited"))).toBeNull();
});
test("image lists and named commands work before choosing a model", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("emptyLibrary", "yes");
    localStorage.setItem(
      "commands",
      JSON.stringify([
        {
          id: "demo",
          name: "Plan a trip",
          steps: [{ kind: "create", value: "{input}" }],
        },
      ]),
    );
  });
  await page.reload();
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("List all images on my desktop");
  await input.press("Enter");
  await expect(page.getByText("Sunset.JPG", { exact: true })).toBeVisible();
  await input.fill("Plan a trip: Vienna");
  await input.press("Enter");
  await expect(page.getByText("Created folder “Vienna”.")).toBeVisible();
});

test("a model can retry a miss and copy both screenshots by result ID", async ({
  page,
}, info) => {
  await page.evaluate(() => localStorage.setItem("testCopies", "true"));
  await expect(
    page.getByRole("button", { name: "Computer commands" }),
  ).toHaveCount(0);
  await expect(page.getByLabel("File permissions")).toHaveCount(0);
  await page.getByRole("switch", { name: "Reasoning" }).click();
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill(
    "can you duplicate the screenshots on desktop so there are copies of both",
  );
  await input.press("Enter");
  await expect(
    page.getByText("Screenshot B copy.png", { exact: true }),
  ).toBeVisible();
  const [chosen, request, copies] = await page.evaluate(() =>
    ["choice", "lastCall", "copies"].map((k) =>
      JSON.parse(localStorage.getItem(k)!),
    ),
  );
  expect(chosen).toMatchObject({
    location: "desktop",
    permissions: { chat: true, duplicate: "ask" },
  });
  expect(request.thinking).toBe(true);
  expect(
    request.messages.filter((m: { role: string }) => m.role === "tool"),
  ).toHaveLength(2);
  expect(JSON.stringify(request.messages)).toContain("Screenshot B.png");
  expect(JSON.stringify(request.messages)).not.toContain("family.jpg");
  expect(copies).toEqual({
    id: "test-folder",
    names: ["Screenshot A.png", "Screenshot B.png"],
    review: false,
  });
  await page.screenshot({ path: info.outputPath("copies.png") });
  await input.fill("Now move those copies into a new folder called Archive");
  await input.press("Enter");
  await expect(
    page.getByText("Archive/Screenshot B copy.png", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("move")!)),
  ).toEqual({
    id: "test-folder",
    receipt: "test-batch",
    folder: "Archive",
    newFolder: true,
    review: false,
  });
  await input.fill("Move those copies to Another");
  await input.press("Enter");
  await expect(page.getByText(/I don’t have those results/)).toBeVisible();
});

test("find a folder and connect by number without opening the picker", async ({
  page,
}) => {
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Find a folder called Archive");
  await input.press("Enter");
  await expect(
    page.getByText("2. Documents/Books/Archive", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("choice"))).toBeNull();
  await input.fill("Use folder 2");
  await input.press("Enter");
  await expect(page.getByText(/Connected to “Books/)).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("choice")!)),
  ).toMatchObject({
    hit: { location: "documents", relative: "Books/Archive" },
  });
  await page.getByRole("button", { name: "Local only" }).click();
  await page.getByRole("menuitem", { name: "Disconnect" }).click();
  await input.fill("Use folder 2");
  await input.press("Enter");
  await expect(page.getByText(/Find a folder first/)).toBeVisible();
});

test("plain chat knows the commands and can choose a search with no mode switch", async ({
  page,
}, info) => {
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("can you reanem files?");
  await input.press("Enter");
  await expect(page.getByText(/I can rename one/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("choice"))).toBeNull();
  await page.evaluate(() => localStorage.setItem("autoSearch", "1"));
  await input.fill("Anything waiting for me in Downloads?");
  await input.press("Enter");
  await expect(page.getByText("B.md", { exact: true })).toBeVisible();
  const request = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("autoRequest")!),
  );
  expect(request.messages[0].content).toContain("rename one");
  expect(
    request.tools.map((t: { function: { name: string } }) => t.function.name),
  ).toEqual(["search_files", "list_images", "list_files", "find_folders"]);
  await input.fill("Open the second one");
  await input.press("Enter");
  await expect(page.getByText(/to the default app/)).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("document")!)),
  ).toMatchObject({ file: "B.md", request: { kind: "open" } });
  await expect(
    page.getByRole("button", { name: "Computer commands" }),
  ).toHaveCount(0);
  await expect(page.getByLabel("File permissions")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("implicit.png") });
});

async function checkFormControls(scope: Locator) {
  const fields = scope.locator(
    'select:visible, input:not([type]):visible, input[type="text"]:visible, textarea:visible',
  );
  await expect(fields.first()).toBeVisible();
  const sizes = await fields.evaluateAll((nodes) =>
    nodes.map((el) => {
      const style = getComputedStyle(el);
      return {
        tag: el.tagName,
        height: el.getBoundingClientRect().height,
        radius: style.borderRadius,
        padding: style.paddingLeft,
        font: style.fontSize,
        appearance: style.appearance,
        box: style.boxSizing,
      };
    }),
  );
  for (const field of sizes) {
    expect(field).toMatchObject({
      height: field.tag === "TEXTAREA" ? 96 : 40,
      radius: "8px",
      padding: "12px",
      font: "14px",
      box: "border-box",
    });
    if (field.tag === "SELECT") expect(field.appearance).toBe("none");
  }
  expect(
    await scope.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
}

for (const width of [1440, 580]) {
  test("shared form controls at " + width, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    const dialog = page.getByRole("dialog");
    async function open(name: string) {
      if (width === 580)
        await page.getByRole("button", { name: "Show sidebar" }).click();
      await page.getByRole("button", { name, exact: true }).click();
      await expect(dialog).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
    }
    await open("Bonfires");
    await dialog.getByText("New Bonfire").click();
    await dialog.getByLabel("Name", { exact: true }).fill("Find receipts");
    await dialog.getByLabel("Step 1").selectOption("find");
    const action = dialog.getByLabel("Step 1");
    const input = dialog.getByLabel("Filename contains");
    await action.focus();
    await page.screenshot({ path: info.outputPath("controls.png") });
    await checkFormControls(dialog);
    const box = await action.boundingBox();
    expect(await input.boundingBox()).toMatchObject({
      x: box!.x,
      width: box!.width,
    });
    await input.focus();
    expect(await action.boundingBox()).toEqual(box);
    const run = dialog.getByRole("button", { name: "Save Bonfire" });
    await expect(run).toBeInViewport({ ratio: 0.99 });
    expect((await run.boundingBox())?.height).toBe(40);
    await action.selectOption("append");
    await checkFormControls(dialog);
    await dialog.getByLabel("Existing note").fill("Trips.md");
    await dialog.getByLabel("Text to add").fill("{input}");
    await run.click();
    await dialog.getByText("Ask before each step").click();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    await open("Voice");
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    await open("Cinders");
    await page.getByText("New Cinder").click();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    await open("Bonfires");
    await page.getByText("New Bonfire").click();
    await checkFormControls(dialog);
  });
}

test("file and text Bonfires share one library and edits reach chat without a model", async ({
  page,
}, info) => {
  await page.evaluate(() => {
    localStorage.setItem("emptyLibrary", "yes");
    localStorage.setItem(
      "commands",
      JSON.stringify([
        {
          id: "file",
          name: "Plan trip",
          steps: [{ kind: "create", value: "{input}" }],
        },
      ]),
    );
    localStorage.setItem(
      "workflows",
      JSON.stringify([
        {
          id: "text",
          name: "Teach me",
          steps: [
            { name: "Review", instruction: "Review" },
            { name: "Explain", instruction: "Explain" },
          ],
        },
      ]),
    );
  });
  await page.reload();
  const open = () => page.getByRole("button", { name: "Bonfires" }).click();
  await open();
  await expect(page.getByRole("button", { name: /^Teach me / })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Plan trip / })).toBeVisible();
  await expect(page.getByRole("dialog").locator("div").first()).toHaveCSS(
    "opacity",
    "1",
  );
  await page.screenshot({ path: info.outputPath("library.png") });
  await page.getByLabel("Edit Plan trip").click();
  await page.getByLabel("Name", { exact: true }).fill("Trip folder");
  await page.getByText("Save Bonfire").click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(
    page.getByRole("button", { name: /^Trip folder / }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Trip folder: Vienna");
  await input.press("Enter");
  await expect(page.getByText("Created folder “Vienna”.")).toBeVisible();
  await open();
  await page.getByLabel("Edit Trip folder").click();
  await page.getByLabel("Step 1").selectOption({ label: "Review code" });
  await page.getByText("Add step", { exact: true }).click();
  const copy = page.getByRole("button", { name: "Save a copy" });
  await expect(copy).toBeDisabled();
  await page.getByLabel("Name", { exact: true }).fill("Review trip");
  await copy.click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(
    page.getByRole("button", { name: /^Review trip / }),
  ).toBeVisible();
  await page.getByLabel("Edit Trip folder").click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete Bonfire" }).click();
  await expect(page.getByRole("button", { name: /^Trip folder / })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: /^Teach me / })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("commands")))
    .toBe("[]");
});

test("Cinder output waits for review before a file step", async ({
  page,
}, info) => {
  const open = () => page.getByRole("button", { name: "Bonfires" }).click();
  await open();
  await page.getByText("New Bonfire").click();
  await page.getByLabel("Name", { exact: true }).fill("Save explanation");
  await page.getByLabel("Step 1").selectOption({ label: "Explain a topic" });
  await page.getByText("Add step").click();
  await page.getByLabel("Step 2", { exact: true }).selectOption("append");
  await page.getByLabel("Existing note").fill("Study.md");
  await page.getByLabel("Text to add").fill("{input}");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: info.outputPath("mixed.png") });
  await page.getByText("Save Bonfire").click();
  await expect(page.getByText("Run Bonfire")).toBeVisible();
  await page.reload();
  await open();
  await page.getByRole("button", { name: /^Save explanation / }).click();
  await page.getByLabel("Starting text").fill("How do trees grow?");
  await page.getByText("Run Bonfire").click();
  await page.getByText("Review file steps").click();
  const field = page.getByLabel("Input for this run");
  await expect(field).toHaveValue("Example reply");
  const run = page.getByText("Choose folder and run");
  await field.fill("x".repeat(501));
  await expect(run).toBeDisabled();
  await field.fill("Reviewed reply");
  expect(
    await page.evaluate(() => [
      localStorage.getItem("choice"),
      localStorage.getItem("lastAction"),
    ]),
  ).toEqual([null, null]);
  await run.click();
  await expect(page.getByText("Added text to “Study.md”.")).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("lastAction")!)),
  ).toMatchObject({
    action: { kind: "append", value: "Study.md", text: "Reviewed reply" },
  });
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByText("New Bonfire")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("choice"))).toBeNull();
});
