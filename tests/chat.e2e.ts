import { test, expect } from "@playwright/test";
import type { Chat } from "../src/lib/types/chat";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let chats: Chat[] = [];
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        transformCallback: () => 1,
        invoke: async (
          cmd: string,
          args: {
            tokens: { onmessage: (s: string) => void };
            id: string;
            chat: Chat;
          },
        ) => {
          switch (cmd) {
            case "models":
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
            case "ready":
              return true;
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
  await page
    .locator("input[type=file]")
    .setInputFiles({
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
