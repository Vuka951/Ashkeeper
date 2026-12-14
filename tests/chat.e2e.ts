import { test, expect } from "@playwright/test";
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
            case "choose_workspace":
              return { id: "test-folder", path: "Example folder" };
            case "forget_workspace":
              return;
            case "file_action":
              return {
                created: false,
                limited: false,
                skipped: 0,
                matches: ["example.txt"],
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
  await page.getByText("File agent", { exact: true }).click();
  await page.getByLabel("Filename contains").fill("example");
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
  const open = () => page.getByText("File agent", { exact: true }).click();
  await open();
  await page.getByLabel("Action 1").selectOption("create");
  await page.getByLabel("New folder name").fill("{input}");
  await page.getByText("Add step", { exact: true }).click();
  await page.getByLabel("Action 2").selectOption("append");
  await page.getByLabel("Existing note").fill("Trips.md");
  await page.getByLabel("Text to add").fill("Planned {input}");
  await page.getByText("Save command", { exact: true }).click();
  await page.getByLabel("Command name").fill("Plan trip");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("Saved commands")).toBeVisible();
  await page.reload();
  await open();
  await page.getByLabel("Saved commands").selectOption({ label: "Plan trip" });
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
  await open();
  await expect(page.getByText("Ask before each step")).toBeVisible();
  await expect(page.getByText("Disconnect", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("commands.png") });
});
