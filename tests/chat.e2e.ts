import app from "../src-tauri/tauri.conf.json" with { type: "json" };
import { zipSync, strToU8 } from "fflate";
import { test, expect, type Locator } from "@playwright/test";
import type { Chat } from "../src/lib/types/chat";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("test-fireside"))
      localStorage.setItem("chat.view", "classic");
    if (!sessionStorage.getItem("useDefaults")) {
      localStorage.setItem("creation.mode", "Manual");
      if (!localStorage.getItem("compact.navigation"))
        localStorage.setItem("compact.navigation", "no");
    }
    if (!sessionStorage.getItem("firstRun"))
      localStorage.setItem("setup.complete", "yes");
    let chats: Chat[] = JSON.parse(localStorage.getItem("priorChats") ?? "[]");
    const trash = new Map<string, Chat>();
    let done: ((cancel: boolean) => void) | undefined;
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        transformCallback: () => 1,
        invoke: async (
          cmd: string,
          args: {
            query?: string;
            title?: string;
            pinned?: boolean;
            archived?: boolean;
            action?: string;
            library: string;
            change: {
              type: string;
              value: number | boolean;
              id: number;
              names: string[];
            };
            request: {
              messages: { role: string; content: string }[];
              thinking: boolean;
              canvas_prompt?: boolean;
            };
            source: string;
            variant: "2B" | "4B" | "dreamshaper" | "turbo" | "rousk" | "pira";
            progress: { onmessage: (n: number) => void };
            frames?: { onmessage: (png: string) => void };
            tokens: { onmessage: (s: string) => void };
            notify: { onmessage: (s: string) => void };
            cancel: boolean;
            items: unknown[];
            id: string;
            chat: Chat | string;
            uploads: { id: string; png: string }[];
          },
        ) => {
          if (
            cmd === "reply" &&
            args.request &&
            "route" in args.request &&
            args.request.route
          ) {
            const q = JSON.parse(args.request.messages.at(-1)!.content).request;
            if (sessionStorage.getItem("delayVoiceTool")) {
              sessionStorage.setItem("routingVoice", "yes");
              await new Promise<void>((resolve) =>
                window.addEventListener("releaseVoiceRoute", () => resolve(), {
                  once: true,
                }),
              );
            }
            const canned: Record<string, string[][]> = {
              "what tools do you have access to": [["help", "overview"]],
              "Draw a misty port and score it": [
                ["image", "misty port"],
                ["music", "soft instrumental", "image"],
              ],
              "Make something": [["clarify", "Which medium?"]],
              "Make something\nWhich medium?\nUse your best judgment": [
                ["map", "A cave"],
              ],
              "Make a three floor house map": [
                ["designMap", "three floor house map"],
              ],
              "Extend this song": [["extendSong"]],
              "Mix cavern music, dripping ambience and a bat screech": [
                [
                  "soundscape",
                  "Haunting cave strings | Drops in a cavern | Bat screech",
                ],
              ],
              "Make an adaptive score": [["adaptiveScore", "cave exploration"]],
              "Generate a top-down map of a city": [["map", "cave corridor"]],
              "Generate a top-down map of a city with a river": [
                ["image", "city with a river"],
              ],
              "Make a playable walled city map with a river": [
                ["map", "walled city"],
              ],
              "Top down house": [["image", "Top down house"]],
              "Relight this picture": [["editImage", "Relight this picture"]],
              "Show my campaign branches": [["branches"]],
              "Open backups": [["open", "data"]],
              "Undo last turn": [["undo"]],
              "Redo last turn": [["redo"]],
              "Open my journal": [["open", "journal"]],
              "Open my workspace": [["open", "workspace"]],
              "Open projects": [["open", "projects"]],
              "Create a project for my D&D campaign": [
                ["project", "D&D campaign"],
              ],
              "Create an assistant that helps me write fantasy adventures": [
                ["assistant", "write fantasy adventures"],
              ],
              "Create an assistant to explain poetry": [
                ["assistant", "explain poetry"],
              ],
              "Use assistant Bard": [["use", "Bard"]],
              "Generate a cave corridor with a T-junction": [["map"]],
              "Generate a cave corridor with a T-junction. + that leads to anothe T junction and then to a big room":
                [["map"]],
              "Add a lake": [["editMap"]],
              "Find my previous forest maps and show me the favourites": [
                ["search", "forest"],
              ],
              "Show my workspace beside chat": [["shelf"]],
              "Generate a song with vocals about caves. Lyrics: Walk with me": [
                ["song"],
              ],
              "Generate an image of a forest and then compose 10 seconds of music and generate a sound effect of thunder":
                [
                  ["image", "Generate an image of a forest"],
                  ["music", "music"],
                  ["sfx", "thunder"],
                ],
            };
            args.tokens.onmessage(
              JSON.stringify({
                steps: (canned[q] ?? [["chat"]]).map(
                  ([tool, args = "", reference]) => ({
                    tool,
                    args,
                    reference,
                    seconds: 0,
                  }),
                ),
              }),
            );
            return { truncated: false };
          }
          const calls = JSON.parse(sessionStorage.getItem("ipc") ?? "[]");
          const pendingRead =
            cmd === "workspace_record" &&
            "kind" in args &&
            args.kind === "pending-plan" &&
            "data" in args &&
            args.data === null;
          sessionStorage.setItem(
            "ipc",
            JSON.stringify([...calls, pendingRead ? "read_pending_plan" : cmd]),
          );
          switch (cmd) {
            case "plugin:event|listen":
              return 1;
            case "notepad_activity":
            case "notepad_project":
            case "plugin:event|unlisten":
              return null;
            case "notepad_cards":
              return [{ id: "doc:1", kind: "Document", title: "Harbour map" }];
            case "notepad_data": {
              type Note = { id: string; title: string; text: string };
              const change = (
                args as unknown as {
                  change:
                    | ({ revision: string | null } & (
                        | { page: Note; new: boolean }
                        | { board: string[] }
                        | { prompts: string }
                      ))
                    | null;
                }
              ).change;
              const book: {
                name: string;
                notes: string;
                revision: string | null;
                pages: Note[];
                prompts: string;
                board: string[];
              } = JSON.parse(
                sessionStorage.getItem("test-notes") ??
                  '{"name":"Coast","notes":"Quay","revision":null,"pages":[],"prompts":"","board":[]}',
              );
              if (change) {
                if (change.revision !== book.revision)
                  throw Error("Stale note");
                if ("prompts" in change) book.prompts = change.prompts;
                else if ("board" in change) book.board = change.board;
                else if (!change.page.id) book.notes = change.page.text;
                else if (change.new) book.pages.push(change.page);
                else
                  book.pages = book.pages.map((p) =>
                    p.id === change.page.id ? change.page : p,
                  );
                book.revision = crypto.randomUUID();
                sessionStorage.setItem("test-notes", JSON.stringify(book));
              }
              return book;
            }
            case "workspace_record": {
              const { scope, kind, data } = args as unknown as {
                scope: string;
                kind: string;
                data: string | null;
              };
              const key = "work." + scope + "." + kind;
              if (data === null) return localStorage.getItem(key);
              localStorage.setItem(key, data);
              return null;
            }
            case "vault_status":
              return {
                protected: !!sessionStorage.getItem("protected"),
                locked: !!sessionStorage.getItem("locked"),
              };
            case "unlock":
              sessionStorage.removeItem("locked");
              return;
            case "lock_screen":
              sessionStorage.setItem("locked", "1");
              return;
            case "review_media":
              return [
                {
                  source: "Canvas",
                  count: 2,
                  duplicates: 1,
                  bytes: 13000,
                  detached: 0,
                },
              ];
            case "share_media":
              sessionStorage.setItem("sharing", String(args.action));
              return { changed: 2, compacted: true, freed: 12000 };
            case "storage_info":
              return {
                sharing: {
                  enabled: sessionStorage.getItem("sharing") === "share",
                  count: 2,
                  bytes: 13000,
                  saved: 13000,
                },
                database: 1024,
                sizes: { Chats: 120 },
                root: "/local",
                folder: "/local/models",
                interval: 0,
                days: 0,
              };
            case "campaign_branches": {
              const { action } = args as unknown as { action: string };
              return action === "list"
                ? []
                : [
                    {
                      id: "b1",
                      name: "Coast branch",
                      undo: false,
                      time: 1,
                      count: 0,
                      calendar: null,
                      entries: [],
                    },
                  ];
            }
            case "incremental_backup": {
              const { action } = args as unknown as { action: string };
              if (action === "verify") return { verified: 2 };
              return {
                token: "test",
                name: "test.ashhistory",
                versions: Array.from(
                  { length: action === "append" ? 2 : 1 },
                  (_, i) => ({
                    id: i + 1,
                    time: 1000,
                    added: i ? 0 : 10000,
                    total: 10000,
                  }),
                ),
              };
            }
            case "backup_data":
              return "/backup.ashkeeper";
            case "export_chat":
              return true;
            case "storage_policy":
              return;
            case "model_assets":
              return {
                linked: ["other"],
                sizes: {
                  encoder: 639150592,
                  whisper: 147951465,
                  kokoro: localStorage.getItem("kokoro") ? 412000000 : 0,
                  music: localStorage.getItem("needsMusic") ? 0 : 919193814,
                  sfx: 919193814,
                  shared: 785533888,
                  adapter: localStorage.getItem("adapter") ? 668227264 : 0,
                },
                vision: [
                  {
                    id: "adapter",
                    name: "Qwen3.5-2B-Q4_K_M",
                    model: "small",
                    bytes: 668227264,
                  },
                ],
              };
            case "setup_device":
              return {
                ocr: true,
                ram: (sessionStorage.getItem("roomForChat") ? 24 : 8) * 2 ** 30,
                free: localStorage.getItem("lowSpace") ? 1e8 : 30e9,
                cpu: "Apple M1",
                os: "macos",
                arch: "aarch64",
                python: false,
                package: 22754654,
              };
            case "install_python":
              return;
            case "memories":
            case "save_memory":
            case "delete_memory": {
              const a = args as unknown as {
                project: string | null;
                id: number | null;
                text: string;
              };
              type Note = { project: string | null; id: number; text: string };
              const notes: Note[] = JSON.parse(
                localStorage.getItem("memories") ?? "[]",
              );
              if (cmd === "memories")
                return notes.filter(
                  (m) => m.project === null || m.project === a.project,
                );
              const next = notes.filter((m) => m.id !== a.id);
              if (cmd === "save_memory")
                next.unshift({ ...a, id: a.id ?? Date.now() });
              localStorage.setItem("memories", JSON.stringify(next));
              return;
            }
            case "load_projects":
              return JSON.parse(localStorage.getItem("projects") ?? "[]");
            case "save_project": {
              const { project } = args as unknown as {
                project: { id: string };
              };
              const { expected, undo } = args as unknown as {
                expected: unknown;
                undo?: { op: string; token: string | null };
              };
              const undoKey = "work." + project.id + ".project-undo-v1";
              const saved: {
                past: unknown[];
                future: unknown[];
                present: unknown;
                token: string;
              } | null = JSON.parse(localStorage.getItem(undoKey) ?? "null");
              if (undo?.op === "disable") localStorage.removeItem(undoKey);
              else if (undo?.op === "enable" || undo?.op === "clear")
                localStorage.setItem(
                  undoKey,
                  JSON.stringify({
                    token: crypto.randomUUID(),
                    past: [],
                    future: [],
                    present: null,
                  }),
                );
              else if (saved) {
                if (undo?.op === "undo") {
                  saved.past.pop();
                  saved.future.unshift(expected);
                } else if (undo?.op === "redo") {
                  saved.past.push(expected);
                  saved.future.shift();
                } else {
                  saved.past.push(expected);
                  saved.future = [];
                }
                saved.present = project;
                saved.token = crypto.randomUUID();
                localStorage.setItem(undoKey, JSON.stringify(saved));
              }
              const rows = JSON.parse(localStorage.getItem("projects") ?? "[]");
              localStorage.setItem(
                "projects",
                JSON.stringify([
                  project,
                  ...rows.filter((p: { id: string }) => p.id !== project.id),
                ]),
              );
              return;
            }
            case "delete_project": {
              const rows = JSON.parse(localStorage.getItem("projects") ?? "[]");
              localStorage.setItem(
                "projects",
                JSON.stringify(
                  rows.filter((p: { id: string }) => p.id !== args.id),
                ),
              );
              chats = chats.map((c) =>
                c.project === args.id ? { ...c, project: undefined } : c,
              );
              return;
            }
            case "shelves":
              return {
                installed: true,
                books: JSON.parse(localStorage.getItem("testBooks") ?? "[]"),
              };
            case "revisions":
            case "watches":
              return [];
            case "pin_folder":
              return;
            case "linked_folder":
              return null;
            case "discover":
              return [
                {
                  category: "Documents",
                  title: "guide",
                  text: "A lantern nearby",
                },
              ];
            case "branches":
              return [];
            case "scan_folder":
              return [{ name: "Folder/notes.md", digest: "hash" }];
            case "folder_file":
              return new TextEncoder().encode("From the folder").buffer;
            case "forget_folder":
              return;
            case "read_passages":
              return [
                {
                  book: 12,
                  name: "guide.md",
                  part: 1,
                  text: localStorage.getItem("excerpt"),
                },
              ];
            case "import_document": {
              if ("replace" in args && args.replace)
                localStorage.setItem("replaced", String(args.replace));
              const { name, shelf, pages } = args as unknown as {
                name: string;
                shelf: string;
                pages: { text: string }[];
              };
              localStorage.setItem(
                "testBooks",
                JSON.stringify([
                  {
                    name,
                    shelf,
                    parts: 1,
                    id: 12,
                    digest: "digest" in args ? args.digest : null,
                  },
                ]),
              );
              localStorage.setItem("excerpt", pages[0].text);
              return 12;
            }
            case "search_library":
              return [
                {
                  name: "guide.md",
                  book: 12,
                  shelf: "Campaign",
                  part: 1,
                  page: null,
                  text: localStorage.getItem("excerpt"),
                },
              ];
            case "remove_document":
              localStorage.removeItem("testBooks");
              return;
            case "vision_status":
              return {
                installed: !!localStorage.getItem("adapter"),
                bytes: 668227264,
              };
            case "install_vision":
              localStorage.setItem("adapter", "yes");
              return;
            case "extract_text":
              return "Invoice KJ-70429";
            case "hub_search":
              if (args.source === "image-xl")
                return [{ title: "Sky", id: "sky", bytes: 12000000000 }];
              if (args.source === "lora-xl")
                return [{ title: "Stone", id: "stone", bytes: 400000000 }];
              if (args.source === "image")
                return [{ title: "Oak", id: "oak", bytes: 2132000000 }];
              return args.source === "hf"
                ? [{ title: "example/Model", id: "project", bytes: 0 }]
                : args.source === "files"
                  ? [{ title: "New.gguf", id: "chat", bytes: 700000000 }]
                  : [{ title: "Ink", id: "ink", bytes: 4500000 }];
            case "hub_download":
              if (["stone", "sky"].includes(args.id)) {
                localStorage.setItem(args.id, "yes");
                return;
              }
              if (args.id === "oak") {
                localStorage.setItem("oak", "yes");
                return;
              }
              if (args.id === "ink") localStorage.setItem("ink", "yes");
              else
                localStorage.setItem(
                  "testLibrary",
                  JSON.stringify([
                    {
                      id: "chat",
                      name: "New",
                      size: 700000000,
                      thinking: true,
                    },
                  ]),
                );
              return;
            case "remove_model":
              if (args.id === "asset:music") {
                localStorage.setItem("needsMusic", "yes");
                return;
              }
              if (args.id === "asset:adapter") {
                localStorage.removeItem("adapter");
                return;
              }
              if (args.id === "asset:kokoro") {
                localStorage.removeItem("kokoro");
                return;
              }
              localStorage.setItem("testLibrary", "[]");
              return;
            case "history_preferences":
            case "update_history": {
              const key = "prefs." + args.library;
              const prefs = JSON.parse(
                localStorage.getItem(key) ?? '{"limit":20,"favourites":[]}',
              );
              if (cmd === "update_history") {
                const c = args.change;
                prefs.groups ??= {};
                if (c.type === "collections") prefs.groups[c.id] = c.names;
                else if (c.type === "limit") prefs.limit = c.value;
                else
                  prefs.favourites = c.value
                    ? [...prefs.favourites, c.id]
                    : prefs.favourites.filter((n: number) => n !== c.id);
                localStorage.setItem(key, JSON.stringify(prefs));
              }
              return prefs;
            }
            case "studio_status":
              return {
                supported: true,
                runtime: true,
                music: localStorage.getItem("needsMusic") ? 919193814 : 0,
                sfx: 0,
              };
            case "studio_install":
              localStorage.removeItem("needsMusic");
              return;
            case "studio_save":
              return true;
            case "studio_history":
              return JSON.parse(localStorage.getItem("takes") ?? "[]");
            case "studio_delete":
              localStorage.setItem(
                "takes",
                JSON.stringify(
                  JSON.parse(localStorage.getItem("takes") ?? "[]").filter(
                    (t: { id: string }) => t.id !== args.id,
                  ),
                ),
              );
              return;
            case "song_tools":
              return { extend: true, extract: false };
            case "edit_take":
              localStorage.setItem("editedTake", JSON.stringify(args));
              return { ...args.request, id: Date.now(), seconds: 45 };
            case "song_ready":
              return true;
            case "sing":
            case "studio_render": {
              localStorage.setItem("take", JSON.stringify(args.request));
              if (localStorage.getItem("waitStudio"))
                return new Promise((resolve) => {
                  done = () => resolve(null);
                });
              const take = {
                ...args.request,
                id: Date.now(),
                created: Date.now(),
                elapsed: 2.4,
              };
              localStorage.setItem(
                "takes",
                JSON.stringify([
                  take,
                  ...JSON.parse(localStorage.getItem("takes") ?? "[]"),
                ]),
              );
              return take;
            }
            case "listen":
              return "Possible sounds detected locally: piano. Peak -6.5 dBFS at 1.21 s.";
            case "stage_displays":
              return ["Main", "Second"];
            case "show_stage":
              sessionStorage.setItem("audience", JSON.stringify(args));
              return null;
            case "chat_audio":
            case "edit_song":
            case "studio_audio": {
              const bytes = 2 * 44100 * 4;
              const wav = new ArrayBuffer(44 + bytes);
              const view = new DataView(wav);
              const header = new Uint8Array(wav);
              header.set(new TextEncoder().encode("RIFF    WAVEfmt "));
              header.set(new TextEncoder().encode("data"), 36);
              for (const [offset, n] of [
                [4, bytes + 36],
                [16, 16],
                [24, 44100],
                [28, 176400],
                [40, bytes],
              ])
                view.setUint32(offset, n, true);
              for (const [offset, n] of [
                [20, 1],
                [22, 2],
                [32, 4],
                [34, 16],
              ])
                view.setUint16(offset, n, true);
              const samples = new Int16Array(wav, 44);
              for (let i = 0; i < samples.length; i++)
                samples[i] = Math.sin(i / 30) * 12000;
              return wav;
            }
            case "resources":
              return {
                cpu: 32,
                used: 4 * 2 ** 30,
                total: 8 * 2 ** 30,
                engines: [{ name: "ashkeeper", bytes: 1000 }],
              };
            case "canvas_status":
              return {
                checkpoints: localStorage.getItem("sky")
                  ? [{ title: "Sky", id: "sdxl-sky", bytes: 12000000000 }]
                  : localStorage.getItem("oak")
                    ? [{ title: "Oak", id: "sd15-oak", bytes: 2132000000 }]
                    : [],
                community: localStorage.getItem("twoAdapters")
                  ? [
                      { title: "Ink", id: "addon-ink", bytes: 4500000 },
                      { title: "Chalk", id: "addon-chalk", bytes: 5600000 },
                    ]
                  : localStorage.getItem("stone")
                    ? [
                        {
                          title: "Stone",
                          id: "xladdon-stone",
                          bytes: 400000000,
                        },
                      ]
                    : localStorage.getItem("ink")
                      ? [{ title: "Ink", id: "addon-ink", bytes: 4500000 }]
                      : [],
                ready: !localStorage.getItem("noEngine"),
                installed: JSON.parse(localStorage.getItem("art") ?? "[]"),
                loras: JSON.parse(localStorage.getItem("loras") ?? "[]"),
              };
            case "download_image_model": {
              if (localStorage.getItem("downloadFail"))
                throw Error("Download interrupted. Try again.");
              const lora = args.variant === "rousk" || args.variant === "pira";
              args.progress.onmessage(lora ? 4000000 : 500000000);
              const key = lora ? "loras" : "art";
              const art = JSON.parse(localStorage.getItem(key) ?? "[]");
              localStorage.setItem(key, JSON.stringify([...art, args.variant]));
              return;
            }
            case "keep_map": {
              const { data, request } = args as unknown as {
                data: string;
                request: unknown;
              };
              const entries = JSON.parse(
                localStorage.getItem("gallery") ?? "[]",
              );
              const id = Date.now();
              localStorage.setItem(
                "gallery",
                JSON.stringify([
                  { id, request, thumbnail: data, created: id, seconds: 0 },
                  ...entries,
                ]),
              );
              const prefs = JSON.parse(
                localStorage.getItem("prefs.canvas") ??
                  '{"limit":20,"favourites":[]}',
              );
              prefs.favourites.push(id);
              localStorage.setItem("prefs.canvas", JSON.stringify(prefs));
              return id;
            }
            case "canvas_history":
              return JSON.parse(localStorage.getItem("gallery") ?? "[]");
            case "canvas_image":
              return JSON.parse(localStorage.getItem("gallery") ?? "[]").find(
                (e: { id: string }) => e.id === args.id,
              ).thumbnail;
            case "canvas_delete":
              localStorage.setItem(
                "gallery",
                JSON.stringify(
                  JSON.parse(localStorage.getItem("gallery") ?? "[]").filter(
                    (e: { id: string }) => e.id !== args.id,
                  ),
                ),
              );
              return;
            case "render_image": {
              args.frames?.onmessage(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+sL1kAAAAASUVORK5CYII=",
              );
              localStorage.setItem("render", JSON.stringify(args.request));
              if (localStorage.getItem("waitRender")) {
                return new Promise((resolve) => {
                  done = () => resolve(null);
                });
              }
              const preview = {
                id: Date.now(),
                png:
                  sessionStorage.getItem("testPng") ??
                  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+sL1kAAAAASUVORK5CYII=",
                seconds: 9.12,
              };
              localStorage.setItem(
                "gallery",
                JSON.stringify([
                  {
                    id: preview.id,
                    created: Date.now(),
                    seconds: preview.seconds,
                    thumbnail: preview.png,
                    request: args.request,
                  },
                  ...JSON.parse(localStorage.getItem("gallery") ?? "[]"),
                ]),
              );
              return preview;
            }
            case "stop":
              done?.(true);
              return;
            case "export_png":
              localStorage.setItem("exportId", String(args.id));
              return true;
            case "transfer_prepare":
            case "transfer_finish":
            case "hub_pin":
              return;
            case "transfer_control":
              if (args.action === "cancel")
                window.dispatchEvent(new Event("cancel-download"));
              return;
            case "download": {
              if (localStorage.getItem("queueTest")) {
                args.progress.onmessage(0);
                await new Promise((resolve) => setTimeout(resolve, 480));
              }
              if (localStorage.getItem("downloadFail"))
                throw Error("Download interrupted. Try again.");
              const size = args.variant === "2B" ? 1280835840 : 2740937888;
              args.progress.onmessage(size / 2);
              if (localStorage.getItem("pauseDownload")) {
                await new Promise<void>((resolve) =>
                  window.addEventListener("finish-download", () => resolve(), {
                    once: true,
                  }),
                );
              }
              const library = JSON.parse(
                localStorage.getItem("testLibrary") ?? "[]",
              );
              library.push({
                id: args.variant,
                name: "Qwen3.5-" + args.variant + "-Q4_K_M",
                size,
                thinking: true,
              });
              localStorage.setItem("testLibrary", JSON.stringify(library));
              return args.variant;
            }
            case "on_battery":
              return sessionStorage.getItem("testBattery") === "yes";
            case "release_inactive_model":
              sessionStorage.setItem(
                "releasedFor",
                (args as unknown as { selected: string }).selected,
              );
              return true;
            case "models":
              if (localStorage.getItem("testLibrary"))
                return JSON.parse(localStorage.getItem("testLibrary")!);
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
            case "download_kokoro":
              if (localStorage.getItem("voiceFail"))
                throw Error("Voice download failed");
              localStorage.setItem("kokoro", "yes");
              return;
            case "voice_session":
            case "speech_begin":
              return;
            case "speech_append": {
              const sentence = (args as unknown as { text: string | null })
                .text;
              if (sentence) localStorage.setItem("spokenChunk", sentence);
              return;
            }
            case "voice_status":
              return {
                whisper: true,
                model: true,
                playback: true,
                speakers: ["Daniel", "Samantha", "Alice"],
                locales: { Daniel: "en_GB", Samantha: "en_US", Alice: "it_IT" },
                kokoro: localStorage.getItem("kokoro") === "yes",
              };
            case "dictate":
              if ((args as unknown as { reply?: unknown }).reply) {
                args.notify.onmessage("speaking");
                const next = localStorage.getItem("talkOver");
                if (next) {
                  localStorage.removeItem("talkOver");
                  args.notify.onmessage("recording");
                  return next;
                }
                return new Promise((resolve) => {
                  done = () => resolve(null);
                });
              }
              args.notify.onmessage("recording");
              if (
                (args as unknown as { automatic?: boolean }).automatic &&
                localStorage.getItem("utterance")
              ) {
                const value = localStorage.getItem("utterance");
                localStorage.removeItem("utterance");
                return value;
              }
              return new Promise((resolve) => {
                done = (cancel) => resolve(cancel ? null : "test sentence");
              });
            case "offline_example": {
              const { task } = args as unknown as { task: { id: string } };
              if (task.id === "ocr") throw Error("Sample number missed.");
              if (task.id === "voice") return "four";
              if (task.id === "art") return "Rendered a test image.";
              return "Checked " + task.id;
            }
            case "offline_mic": {
              if (localStorage.getItem("denyMic"))
                throw Error("Allow microphone access in privacy settings.");
              args.notify.onmessage("recording");
              args.notify.onmessage("transcribing");
              return "What is two plus two?";
            }
            case "speak":
              if (sessionStorage.getItem("replayNext")) {
                sessionStorage.removeItem("replayNext");
                localStorage.setItem("utterance", "Repeat that.");
                return;
              }
              if (localStorage.getItem("diagnostic")) return;
              localStorage.setItem(
                "previewVoice",
                (args as unknown as { speaker: string }).speaker,
              );
              return new Promise((resolve) => {
                done = () => resolve(null);
              });
            case "voice_control":
              done?.(args.cancel);
              return;
            case "ready":
              return true;
            case "load_cinders":
              return JSON.parse(localStorage.getItem("cinders") ?? "[]");
            case "save_cinders":
              localStorage.setItem("cinders", JSON.stringify(args.items));
              return;
            case "creation_notes_for_chat":
              return [["Mountain trip", "image", "blue owl watching"]];
            case "latest_release":
              return { version: "1.2.3", signed: true };
            case "download_update": {
              return new Promise((resolve) => {
                window.addEventListener(
                  "cancel-installer",
                  () => resolve(false),
                  { once: true },
                );
                (
                  args.progress as unknown as {
                    onmessage: (bytes: number[]) => void;
                  }
                ).onmessage([1048576, 2097152]);
              });
            }
            case "cancel_update":
              window.dispatchEvent(new Event("cancel-installer"));
              return;
            case "journal_page": {
              const { shelf, index } = args as typeof args & {
                shelf: string;
                index: number;
              };
              const needle = args.query?.trim().toLowerCase() ?? "";
              const records: unknown[] =
                shelf === "Maps"
                  ? chats.flatMap((c) =>
                      c.messages.flatMap((m, hit) =>
                        m.map
                          ? [
                              {
                                id: c.id,
                                hit,
                                caption: m.content,
                                title: c.title,
                                archived: c.archived,
                              },
                            ]
                          : [],
                      ),
                    )
                  : shelf === "Chats"
                    ? chats.map((chat) => {
                        const hit = needle
                          ? chat.messages.findIndex((m) =>
                              m.content.toLowerCase().includes(needle),
                            )
                          : -1;
                        return { ...chat, hit: hit < 0 ? null : hit };
                      })
                    : JSON.parse(
                        localStorage.getItem(
                          shelf === "Pictures"
                            ? "gallery"
                            : shelf === "Audio"
                              ? "takes"
                              : "projects",
                        ) ?? "[]",
                      );
              const rows = records.filter((row) =>
                JSON.stringify(row).toLowerCase().includes(needle),
              );
              return {
                items: rows.slice(index * 12, (index + 1) * 12),
                more: rows.length > (index + 1) * 12,
              };
            }
            case "history": {
              const query = args?.query?.toLowerCase() ?? "";
              return chats
                .flatMap(({ messages, ...rest }) => {
                  const hit = query
                    ? messages.findIndex((m) =>
                        m.content.toLowerCase().includes(query),
                      )
                    : -1;
                  return hit < 0 && !rest.title.toLowerCase().includes(query)
                    ? []
                    : [
                        {
                          ...rest,
                          hit: hit < 0 ? null : hit,
                          preview: messages[hit]?.content,
                        },
                      ];
                })
                .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
            }
            case "load_chat":
              return chats.find((c) => c.id === args.id);
            case "organize_chat":
              chats = chats.map((c) =>
                c.id === args.id
                  ? {
                      ...c,
                      title: args.title!,
                      pinned: args.pinned,
                      archived: args.archived,
                    }
                  : c,
              );
              return;
            case "undo_delete":
              chats.push(trash.get(args.id)!);
              trash.delete(args.id);
              return;
            case "reply":
              if (localStorage.getItem("beforeFirst"))
                return new Promise((resolve) => {
                  done = () => resolve(null);
                });
              if (sessionStorage.getItem("measure-stream")) {
                for (let i = 0; i < 100; i++) {
                  await new Promise<void>((resolve) =>
                    requestAnimationFrame(() => resolve()),
                  );
                  args.tokens.onmessage(
                    " Firelight " + i + (i % 10 === 9 ? "\n\n" : ""),
                  );
                }
                return true;
              }
              if (localStorage.getItem("previewStream")) {
                args.tokens.onmessage("First **word**.");
                return new Promise((resolve) => {
                  window.addEventListener(
                    "next-frame",
                    () => {
                      args.tokens.onmessage(" Second");
                      args.tokens.onmessage(" sentence.");
                    },
                    { once: true },
                  );
                  window.addEventListener(
                    "end-frame",
                    () => {
                      args.tokens.onmessage(" Last.");
                      resolve(true);
                    },
                    { once: true },
                  );
                });
              }
              if (localStorage.getItem("interrupt")) {
                args.tokens.onmessage("Partial response");
                window.addEventListener(
                  "late-token",
                  () => args.tokens.onmessage("late reply"),
                  { once: true },
                );
                return new Promise((_, reject) =>
                  window.addEventListener(
                    "interrupt",
                    () => reject("Connection lost"),
                    { once: true },
                  ),
                );
              }
              if (localStorage.getItem("limited")) {
                args.tokens.onmessage("Incomplete");
                return { truncated: true };
              }
              // Do not let the test recorder itself persist temporary chat text.
              if (!sessionStorage.getItem("skipRequestRecorder"))
                localStorage.setItem(
                  "lastRequest",
                  JSON.stringify(args.request),
                );
              if (
                sessionStorage.getItem("checkVision") &&
                "images" in args.request &&
                Array.isArray(args.request.images) &&
                args.request.images.length
              ) {
                args.tokens.onmessage(
                  "REVIEW: The river appears to be missing.",
                );
                return { truncated: false };
              }
              if (args.request.canvas_prompt) {
                if (localStorage.getItem("waitRewrite"))
                  return new Promise((resolve) => {
                    done = () => resolve(false);
                  });
                args.tokens.onmessage(
                  localStorage.getItem("rewrite") ??
                    "Two islands with rocky shores, a single oak bridge across the channel, no people.",
                );
                return true;
              }
              if (localStorage.getItem("slowSpeech")) {
                args.tokens.onmessage("First sentence.");
                args.tokens.onmessage(" Next");
                return new Promise((resolve) =>
                  window.addEventListener(
                    "finishReply",
                    () => {
                      args.tokens.onmessage(" sentence!");
                      resolve(true);
                    },
                    { once: true },
                  ),
                );
              }
              const sample = localStorage.getItem("sampleReply");
              if (sample) {
                args.tokens.onmessage(sample);
                return true;
              }
              args.tokens.onmessage("Example ");
              args.tokens.onmessage("reply");
              if (localStorage.getItem("stats"))
                return {
                  context: 8192,
                  elapsed_ms: 1250,
                  first_ms: 300,
                  prompt_tokens: 123,
                  completion_tokens: 25,
                  tokens_per_second: 20,
                  dropped: 2,
                  truncated: false,
                };
              return true;
            case "chat_image":
              return localStorage.getItem(args.chat + "-" + args.id);
            case "save_chat":
              if (localStorage.getItem("saveFailure"))
                throw Error("Disk unavailable");
              if (typeof args.chat === "string") throw Error("Expected chat");
              const savedId = args.chat.id;
              for (const image of args.uploads)
                localStorage.setItem(args.chat.id + "-" + image.id, image.png);
              localStorage.setItem("savedVision", JSON.stringify(args.chat));
              chats = [args.chat, ...chats.filter((c) => c.id !== savedId)];
              return true;
            case "delete_chat":
              trash.set(
                args.id,
                chats.find((c) => c.id === args.id)!,
              );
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
  ).toBeVisible({ timeout: 15000 });
});
for (const width of [580, 1440]) {
  test("Drop files into the composer at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    const entry = page.getByRole("textbox", { name: "Message Ashkeeper" });
    await entry.fill("Check this file.");
    async function drop(name: string) {
      await entry.evaluate((target, name) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(
          new File(["hello"], name, { type: "text/plain" }),
        );
        for (const event of ["dragover", "drop"])
          target.dispatchEvent(
            new DragEvent(event, {
              dataTransfer,
              bubbles: true,
              cancelable: true,
            }),
          );
      }, name);
    }
    await drop("first.txt");
    await expect(page.getByText("first.txt")).toBeVisible();
    await drop("second.txt");
    await expect(page.getByText(/Remove the current attachment/)).toBeVisible();
    await expect(page.getByText("first.txt")).toBeVisible();
    await expect(entry).toHaveValue("Check this file.");
  });
}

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
  await page.getByText(/Preview excerpts/).click();
  await expect(page.getByText("let hello = true")).toBeVisible();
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
  await expect(
    page.getByRole("article").getByText("Example reply"),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Options for Review/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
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
    const label = page.getByTitle("Ashkeeper version");
    await expect(label).toHaveText("v" + app.version);
    await expect(label).toBeInViewport({ ratio: 1 });
    await page
      .getByRole("button", { name: "Simplify sidebar", exact: true })
      .click();
    await expect(page.getByTitle("Open Canvas", { exact: true })).toHaveCount(
      0,
    );
    await page
      .getByRole("button", { name: "Show creative tools", exact: true })
      .click();
    await label.click();
    await expect(
      page.getByRole("dialog").getByText("What’s new · " + app.version),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    if (width === 580 && !(await label.isVisible()))
      await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: "Settings" }).click();
    const settings = page.getByRole("dialog");
    await settings.getByRole("button", { name: "System monitor" }).click();
    await expect(settings.getByRole("meter", { name: "RAM" })).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
    for (const name of ["CPU history", "RAM history"])
      await expect(
        settings.getByRole("img", { name }).locator("rect").first(),
      ).toBeVisible();
    await settings.getByLabel("Pause monitor").click();
    await settings.getByLabel("Resume monitor").click();
    await settings.getByRole("button", { name: "System monitor" }).click();
    await settings.getByText(/About Ashkeeper ·/).click();
    await checkFormControls(settings, true);
    const startup = settings.getByLabel(
      "Check GitHub for new releases on startup",
    );
    await expect(startup).not.toBeChecked();
    await settings.getByText("Check GitHub Releases").click();
    await settings.getByText("Save verified installer").click();
    await expect(settings.getByLabel("Installer download")).toHaveAttribute(
      "value",
      "1048576",
    );
    await settings.getByText("Cancel download").click();
    await expect(settings.getByText("Download cancelled. No installer was saved.")).toBeVisible();
    await expect(settings.getByText("Save verified installer")).toBeEnabled();
    await startup.focus();
    await expect(startup).toBeFocused();
    await checkFormControls(settings, true);
    await settings.getByText(/About Ashkeeper ·/).click();
    await page.getByRole("button", { name: "Cinders", exact: true }).click();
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
  const show = async () => {
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Cinders", exact: true }).click();
  };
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

test("a fresh library offers both verified model sizes", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("emptyLibrary", "yes"));
  await page.reload();
  await page.getByRole("button", { name: "Choose model" }).last().click();
  await expect(
    page.getByRole("button", { name: "Download Qwen 3.5 2B · 1.28 GB" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download Qwen 3.5 4B · 2.74 GB" }),
  ).toBeVisible();
});

for (const width of [580, 1440]) {
  test(
    "quick downloads and model switching at " + width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => localStorage.setItem("testLibrary", "[]"));
      await page.reload();
      await page.getByRole("button", { name: "Choose model" }).first().click();
      await page
        .getByRole("menuitem", { name: /^Download Qwen 3.5 2B/ })
        .click();
      const small = page.getByRole("button", {
        name: "Qwen 3.5 2B",
        exact: true,
      });
      await small.click();
      await expect(
        page.getByRole("menuitem", { name: /^Download Qwen 3.5 2B/ }),
      ).toHaveCount(0);
      await page.getByRole("menuitem", { name: "Manage models" }).click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("button", { name: "Selected Qwen 3.5 2B" }),
      ).toHaveAttribute("aria-pressed", "true");
      const large = dialog.getByRole("button", {
        name: /^Download Qwen 3.5 4B/,
      });
      await expect(dialog.getByRole("status")).toContainText("5 installed");
      await expect(dialog.getByRole("status")).toContainText("5 missing");
      await large.focus();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: info.outputPath("quick-" + width + ".png"),
      });
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await large.click();
      await page
        .getByRole("button", { name: "Qwen 3.5 4B", exact: true })
        .click();
      await expect(
        page.getByRole("menuitem", { name: /Download/ }),
      ).toHaveCount(0);
      await page.getByRole("menuitem", { name: "Manage models" }).click();
      await expect(
        dialog
          .getByRole("list", { name: "Quick downloads" })
          .getByRole("img", { name: "Installed", exact: true }),
      ).toHaveCount(2);
      await dialog.getByRole("button", { name: "Use Qwen 3.5 2B" }).click();
      await expect(small).toBeVisible();
      expect(
        await page.evaluate(() =>
          JSON.parse(sessionStorage.getItem("ipc")!).filter(
            (c: string) => c === "download",
          ),
        ),
      ).toHaveLength(2);
    },
  );
}
test("a failed download can retry in the background without switching models", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem(
      "testLibrary",
      JSON.stringify([
        { id: "custom", name: "Other", size: 500000000, thinking: false },
      ]),
    );
    localStorage.setItem("downloadFail", "yes");
  });
  await page.reload();
  const current = page.getByRole("button", { name: "Other", exact: true });
  await current.click();
  await page.getByRole("menuitem", { name: /^Download Qwen 3.5 2B/ }).click();
  await expect(page.getByRole("alert")).toContainText("Download interrupted");
  await page.evaluate(() => {
    localStorage.removeItem("downloadFail");
    localStorage.setItem("pauseDownload", "yes");
  });
  await page.getByRole("button", { name: /^Download Qwen 3.5 2B/ }).click();
  await expect(page.getByRole("progressbar")).toHaveJSProperty("position", 0.5);
  await expect(
    page.getByRole("button", { name: /^Download Qwen 3.5 4B/ }),
  ).toBeEnabled();
  await page.keyboard.press("Escape");
  await current.click();
  await expect(
    page.getByRole("menuitem", { name: /View download/ }),
  ).toContainText("50%");
  await page.evaluate(() => window.dispatchEvent(new Event("finish-download")));
  await expect(
    page.getByRole("menuitem", { name: "Qwen 3.5 2B", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(current).toBeVisible();
});
async function checkFormControls(scope: Locator, checkboxOnly = false) {
  if (checkboxOnly) {
    const box = scope.locator('input[type="checkbox"]:visible').first();
    await expect(box).toBeVisible();
    expect(await box.boundingBox()).toMatchObject({ width: 16, height: 16 });
    expect(
      await scope.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    return;
  }
  const fields = scope.locator(
    'select:visible, input.form-field[type="file"]:visible, input[type="search"]:visible, input:not([type]):visible, input[type="text"]:visible, input[type="number"]:visible, input[type="password"]:visible, textarea:visible',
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
  test("Detached notebook controls at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.goto("/?notepad");
    const editor = page.getByRole("main");
    const notes = editor.getByRole("textbox", { name: "Project notes" });
    await expect(notes).toHaveValue("Quay");
    await checkFormControls(editor);
    const select = editor.getByRole("combobox", { name: "Notebook" });
    await select.focus();
    await checkFormControls(editor);
    await notes.focus();
    await checkFormControls(editor);
    await notes.fill("Old harbour");
    await expect(editor.getByRole("status")).toHaveText("Saved locally");
    await editor.getByRole("button", { name: "New page" }).click();
    await checkFormControls(editor);
    const title = editor.getByRole("textbox", { name: "Page title" });
    await title.focus();
    await checkFormControls(editor);
    const body = editor.getByRole("textbox", { name: "Page text" });
    await body.focus();
    await checkFormControls(editor);
    await body.fill("Dockside tavern");
    await title.fill("Harbour");
    await expect(editor.getByRole("status")).toHaveText("Saved locally");
    await page.reload();
    await expect(notes).toHaveValue("Old harbour");
    await select.selectOption({ label: "Harbour" });
    await expect(body).toHaveValue("Dockside tavern");
    const prompts = editor.getByRole("button", { name: "Prompts" });
    await prompts.click();
    const text = editor.getByRole("textbox", { name: /Saved prompts/ });
    await checkFormControls(editor);
    await text.focus();
    await checkFormControls(editor);
    await text.fill("Map a coast");
    const board = editor.getByRole("button", { name: "Board" });
    await board.click();
    await editor.getByText("Add to board").click();
    await editor.getByRole("button", { name: /Prompt .*Map a coast/ }).click();
    await editor
      .getByRole("button", { name: /Document .*Harbour map/ })
      .click();
    await editor.getByRole("button", { name: "Move earlier" }).last().click();
    await expect(editor.getByRole("status")).toHaveText("Saved locally");
    await editor.getByLabel("Undo board edit").click();
    await expect(editor.getByRole("article").first()).toContainText(
      "Map a coast",
    );
    await editor.getByLabel("Redo board edit").click();
    await expect(editor.getByRole("status")).toHaveText("Saved locally");
    await page.reload();
    await board.click();
    await expect(editor.getByRole("article").first()).toContainText(
      "Harbour map",
    );
    await prompts.click();
    await expect(text).toHaveValue("Map a coast");
    await page.evaluate(() => {
      const latest = JSON.parse(sessionStorage.getItem("test-notes")!);
      sessionStorage.setItem(
        "test-notes",
        JSON.stringify({
          ...latest,
          revision: "newer",
          prompts: "Night harbour",
        }),
      );
    });
    await text.fill("Keep my unsaved draft");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor.getByRole("alert")).toContainText("Stale note");
    await expect(text).toHaveValue("Keep my unsaved draft");
    await expect(board).toBeDisabled();
    await editor.getByRole("button", { name: "Discard edits" }).click();
    await editor.getByRole("button", { name: "Refresh workspace" }).click();
    await expect(text).toHaveValue("Night harbour");
  });
  test("shared form controls at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    const dialog = page.getByRole("dialog");
    async function open(name: string) {
      if (width === 580)
        await page.getByRole("button", { name: "Show sidebar" }).click();
      if (
        [
          "Voice",
          "Cinders",
          "Model library",
          "Model controls",
          "Data and storage",
        ].includes(name)
      )
        await page.getByRole("button", { name: "Settings" }).click();
      await page.getByRole("button", { name, exact: true }).click();
      await expect(dialog).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
    }
    const input = page.getByLabel("Message Ashkeeper");
    await input.fill("Rename example");
    await input.press("Enter");
    await expect(page.getByText("Example reply")).toBeVisible();
    await page.getByLabel("Edit message").click();
    await checkFormControls(dialog);
    await dialog.getByLabel("Your message").focus();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    if (width === 580) await page.getByLabel("Show sidebar").click();
    await page.getByLabel("Options for Rename example").click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await checkFormControls(dialog);
    await dialog.getByLabel("Chat title").focus();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    if (width === 580) await page.getByLabel("Hide sidebar").click();
    await open("Studio");
    await checkFormControls(dialog);
    await dialog.getByLabel("Audio model").focus();
    await checkFormControls(dialog);
    const tabs = dialog.getByRole("navigation", { name: "Studio views" });
    const before = await tabs.boundingBox();
    await dialog.getByRole("button", { name: /^history$/i }).click();
    expect((await tabs.boundingBox())?.y).toBe(before?.y);
    await checkFormControls(dialog);
    await dialog.getByRole("button", { name: "Filters", exact: true }).click();
    await dialog.getByLabel("Search history").focus();
    await checkFormControls(dialog);
    await dialog.getByLabel("All models").focus();
    await checkFormControls(dialog);
    await dialog.getByLabel("History limit").focus();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    await open("Model library");
    await dialog.getByRole("button", { name: "Search Hugging Face" }).click();
    await checkFormControls(dialog);
    await dialog.getByRole("textbox").focus();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await open("Canvas");
    await dialog.getByRole("button", { name: "History", exact: true }).click();
    await checkFormControls(dialog);
    await dialog.getByRole("button", { name: "Filters", exact: true }).click();
    await dialog.getByLabel("Search history").focus();
    await checkFormControls(dialog);
    await dialog.getByLabel("All models").focus();
    await checkFormControls(dialog);
    await dialog.getByLabel("History limit").focus();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "Models", exact: true }).click();
    await checkFormControls(dialog);
    await dialog.getByLabel("Model family").focus();
    await checkFormControls(dialog);
    await dialog.getByRole("textbox").focus();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "LoRAs", exact: true }).click();
    await checkFormControls(dialog);
    await dialog.getByRole("textbox").focus();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");

    await checkFormControls(dialog);
    await dialog.getByLabel("Preset").focus();
    await checkFormControls(dialog);
    await dialog.getByLabel("Preset").selectOption("Fantasy illustration");
    await dialog.getByLabel("Image model").focus();
    await checkFormControls(dialog);
    await page.keyboard.press("Escape");
    await open("Data and storage");
    await dialog.getByText(/Password and encryption/).click();
    await dialog.getByText("Project recall and storage checks").click();
    await expect(
      dialog.getByRole("button", {
        name: /Search by meaning in project recall/,
      }),
    ).toHaveAttribute("aria-pressed", "false");
    await dialog.getByText("Browse backup and recover a chat").click();
    await checkFormControls(dialog);
    await dialog.getByText("Recover one project", { exact: true }).click();
    await checkFormControls(dialog);
    await dialog.getByLabel("Project name in backup").focus();
    await checkFormControls(dialog);
    for (const field of await dialog.locator("select,input").all()) {
      await field.focus();
      await checkFormControls(dialog);
    }
    await page.keyboard.press("Escape");
    await open("Model controls");
    await checkFormControls(dialog);
    await dialog.getByText("Sampling and performance").click();
    await checkFormControls(dialog);
    for (const field of await dialog.locator("select,input,textarea").all()) {
      await field.focus();
      await checkFormControls(dialog);
    }
    await page.keyboard.press("Escape");
    await open("Voice");
    const language = dialog.getByLabel("Dictation language");
    await language.focus();
    await checkFormControls(dialog);
    const box = await language.boundingBox();
    const speed = dialog.getByLabel("Reading speed");
    expect(await speed.boundingBox()).toMatchObject({
      x: box!.x,
      width: box!.width,
    });
    await speed.focus();
    expect(await language.boundingBox()).toEqual(box);
    await page.keyboard.press("Escape");
    await open("Cinders");
    await page.getByText("New Cinder").click();
    await dialog.getByText("Assistant settings").click();
    await checkFormControls(dialog);
    await dialog.getByLabel("Assistant temperature").selectOption("0.5");
    await checkFormControls(dialog);
    await dialog.getByText("Assistant settings").click();
    await checkFormControls(dialog);
    const save = dialog.getByRole("button", { name: "Save and use" });
    expect((await save.boundingBox())?.height).toBe(40);
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport({ ratio: 0.99 });
  });
}

test("file requests are chat messages and only selected attachments supply content", async ({
  page,
}) => {
  await expect(
    page.getByRole("button", {
      name: /Bonfires|Commands|File agent|Manage folder access/,
    }),
  ).toHaveCount(0);
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await page.getByRole("switch").click();
  await input.fill("Find all images on the desktop");
  await input.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  const request = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("lastRequest")!),
  );
  expect(Object.keys(request).sort()).toEqual([
    "messages",
    "model",
    "settings",
    "thinking",
  ]);
  expect(request.thinking).toBe(true);
  expect(request.messages.at(-1)).toEqual({
    role: "user",
    content: "Find all images on the desktop",
  });
  expect(request.messages[0].content).toContain("paperclip");
  await page.locator("input[type=file]").setInputFiles({
    name: "package.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"name":"paper-lantern"}'),
  });
  await expect(page.getByTitle("Remove attachment")).toBeVisible();
  await input.fill("What's in my package.json?");
  await input.press("Enter");
  await expect(page.getByText("Example reply")).toHaveCount(2);
  const next = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("lastRequest")!),
  );
  expect(next.messages.at(-1).content).toContain("paper-lantern");
  expect(next.messages.at(-1).content).toContain("package.json");
  const calls: string[] = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("ipc")!),
  );
  expect(calls.filter((c) => c === "reply")).toHaveLength(2);
  expect(calls.filter((c) => c === "load_cinders")).toHaveLength(1);
  expect(
    calls.filter(
      (c) =>
        ![
          "reply",
          "read_pending_plan",
          "canvas_status",
          "studio_status",
          "song_ready",
          "load_cinders",
          "save_chat",
          "load_projects",
          "memories",
          "history",
          "models",
          "ready",
          "voice_status",
          "vault_status",
        ].includes(c),
    ),
  ).toEqual([]);
});

test("old action results stay readable without entering new model prompts", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem(
      "priorChats",
      JSON.stringify([
        {
          id: "legacy",
          title: "Old conversation",
          messages: [
            { role: "user", content: "List my desktop files" },
            { role: "assistant", tool: true, content: "private-example.txt" },
          ],
        },
      ]),
    ),
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Old conversation", exact: true })
    .click();
  await expect(page.getByText("private-example.txt")).toBeVisible();
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Hello");
  await input.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  const request = await page.evaluate(() =>
    localStorage.getItem("lastRequest"),
  );
  expect(request).not.toContain("private-example.txt");
  expect(request).not.toContain("List my desktop files");
});

test("the model picker handles file questions with no model installed", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("emptyLibrary", "yes"));
  await page.reload();
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("List all files on my desktop");
  await input.press("Enter");
  await expect(
    page.getByRole("button", { name: "Download Qwen 3.5 2B · 1.28 GB" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(input).toHaveValue("List all files on my desktop");
});

for (const scanned of [true, false])
  test(
    scanned
      ? "a scanned PDF uses local OCR"
      : "a searchable PDF adds its text to the current question",
    async ({ page }) => {
      // A single synthetic page keeps the test independent of local documents.
      const stream = scanned
        ? "0 0 0 rg 10 10 30 30 re f"
        : "BT /F1 14 Tf 50 700 Td (A lantern by the lake) Tj ET";
      const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        "<< /Length " +
          stream.length +
          " >>\nstream\n" +
          stream +
          "\nendstream",
      ];
      let pdf = "%PDF-1.4\n";
      const offsets = objects.map((body, i) => {
        const start = pdf.length;
        pdf += i + 1 + " 0 obj\n" + body + "\nendobj\n";
        return String(start).padStart(10, "0") + " 00000 n \n";
      });
      const start = pdf.length;
      pdf +=
        "xref\n0 6\n0000000000 65535 f \n" +
        offsets.join("") +
        "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
        start +
        "\n%%EOF";
      await page.locator("input[type=file]").setInputFiles({
        name: "Story.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(pdf),
      });
      await expect(page.getByTitle("Remove attachment")).toBeVisible({
        timeout: 10000,
      });
      const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
      await input.fill("What is by the lake?");
      await input.press("Enter");
      await expect(page.getByText("Example reply")).toBeVisible();
      const request = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("lastRequest")!),
      );
      expect(request.messages.at(-1).content).toContain(
        scanned
          ? "[Page 1] Invoice KJ-70429"
          : "[Page 1] A lantern by the lake",
      );
    },
  );

test("going offline keeps installed models usable and reports download errors", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("downloadFail", "yes");
    window.dispatchEvent(new Event("offline"));
  });
  await page.getByRole("button", { name: "Qwen 3.5 2B", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Download Qwen 3.5 4B/ }).click();
  await expect(page.getByRole("alert")).toContainText("Download interrupted");
  await page.keyboard.press("Escape");
  const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await input.fill("Are you still there?");
  await input.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  await expect(input).toBeEditable();
});

for (const width of [580, 1440]) {
  test(
    "Canvas quick downloads, seed, export and stop at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      if (width === 580)
        await page.getByRole("button", { name: "Show sidebar" }).click();
      await page.getByRole("button", { name: "Canvas", exact: true }).click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("button", { name: /^Download SD-Turbo/ }),
      ).toBeVisible();
      await dialog
        .getByRole("button", { name: /^Download DreamShaper/ })
        .click();
      const generate = dialog.getByRole("button", { name: "Generate image" });
      await expect(generate).toBeDisabled();
      await dialog.getByRole("button", { name: "Use this prompt" }).click();
      await expect(dialog.getByLabel("Seed", { exact: true })).toHaveValue(
        "42",
      );
      await dialog.getByLabel("Image model").focus();
      await checkFormControls(dialog);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: info.outputPath("canvas-" + width + ".png"),
      });
      const help = dialog.getByRole("button", {
        name: "What does 4 steps mean?",
      });
      const tip = dialog.getByRole("tooltip");
      await help.hover();
      await expect(tip).toBeInViewport({ ratio: 1 });
      await page.screenshot({
        path: info.outputPath("draft-" + width + ".png"),
      });
      await help.click();
      await page.mouse.move(1, 1);
      await expect(tip).toBeVisible();
      await expect(
        dialog.getByRole("checkbox", { name: /Quick draft/ }),
      ).not.toBeChecked();
      await page.keyboard.press("Escape");
      await expect(tip).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await dialog.getByLabel("Seed", { exact: true }).focus();
      await help.focus();
      await expect(tip).toBeVisible();
      await dialog.getByLabel("Seed", { exact: true }).fill("-2");
      await expect(generate).toBeDisabled();
      await dialog.getByLabel("Seed", { exact: true }).fill("0");
      await dialog
        .getByRole("textbox", { name: "Prompt", exact: true })
        .fill("Tiny lantern");
      await dialog.getByLabel("Preset").selectOption("Inventory items");
      await dialog.getByRole("checkbox", { name: /Quick draft/ }).check();
      await generate.click();
      await expect(dialog.getByText(/9.1s/)).toBeVisible();
      expect(
        await page.evaluate(() => JSON.parse(localStorage.getItem("render")!)),
      ).toMatchObject({
        prompt: expect.stringMatching(/^Tiny lantern, single centered/),
        seed: 0,
        quick: true,
        variant: "dreamshaper",
      });
      await dialog.getByRole("button", { name: "Save PNG" }).click();
      await expect(dialog.getByRole("button", { name: /Saved/ })).toBeVisible();
      await dialog.getByLabel("Image model").selectOption("turbo");
      await expect(
        dialog.getByRole("checkbox", { name: /Quick draft/ }),
      ).toHaveCount(0);
      await dialog.getByRole("button", { name: "Download 1.85 GB" }).click();
      await page.evaluate(() => localStorage.setItem("waitRender", "yes"));
      await dialog.getByRole("button", { name: "Generate again" }).click();
      await dialog.getByRole("button", { name: "Stop generating" }).click();
      await expect(dialog.getByText("Generation stopped.")).toBeVisible();
      expect(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("render")!).variant,
        ),
      ).toBe("turbo");
      await dialog.getByRole("button", { name: "Back to chat" }).click();
      await expect(
        page.getByRole("button", { name: "Qwen 3.5 2B", exact: true }),
      ).toBeVisible();
    },
  );
}
test("Canvas models download separately from chat models and handle errors", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("downloadFail", "yes"));
  await page.getByRole("button", { name: "Settings" }).click();
  await page
    .getByRole("button", { name: "Model library", exact: true })
    .click();
  const download = page.getByRole("button", { name: /Download SD-Turbo/ });
  await download.click();
  await expect(page.getByRole("alert")).toContainText("Download interrupted");
  await page.evaluate(() => localStorage.removeItem("downloadFail"));
  await download.click();
  await page.getByRole("button", { name: "Open SD-Turbo in Canvas" }).click();
  await expect(page.getByLabel("Image model")).toHaveValue("turbo");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Qwen 3.5 2B", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /Turbo/ })).toHaveCount(0);
});
test("Canvas with missing runtime explains setup", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("noEngine", "yes"));
  await page.getByRole("button", { name: "Canvas", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("sd-cli");
  await expect(page.getByRole("button", { name: /Download/ })).toHaveCount(0);
});

for (const width of [1440, 580]) {
  test(
    "one quick download list shows chat and Canvas at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const installed of [false, true]) {
        await page.evaluate((installed) => {
          localStorage.setItem(
            "art",
            JSON.stringify(installed ? ["dreamshaper", "turbo"] : []),
          );
          localStorage.setItem(
            "testLibrary",
            JSON.stringify(
              installed
                ? ["2B", "4B"].map((id, i) => ({
                    id,
                    name: "Qwen3.5-" + id + "-Q4_K_M",
                    size: i ? 2740937888 : 1280835840,
                    thinking: true,
                  }))
                : [],
            ),
          );
        }, installed);
        await page.reload();
        if (width === 580)
          await page.getByRole("button", { name: "Show sidebar" }).click();
        await page.getByRole("button", { name: "Settings" }).click();
        await page
          .getByRole("button", { name: "Model library", exact: true })
          .click();
        const list = page.getByRole("list", { name: "Quick downloads" });
        const rows = list.getByRole("listitem");
        await expect(rows).toHaveCount(4);
        await expect(rows.getByRole("heading")).toHaveText([
          "Qwen 3.5 2B",
          "Qwen 3.5 4B",
          "DreamShaper 8 LCM",
          "SD-Turbo",
        ]);
        await expect(
          rows.getByRole("img", { name: installed ? "Installed" : "Missing" }),
        ).toHaveCount(4);
        for (let i = 0; i < 4; i++)
          await expect(
            rows.nth(i).getByRole("img", { name: i < 2 ? "Chat" : "Canvas" }),
          ).toBeVisible();
        await expect(
          list.getByRole("button", { name: /^Download / }),
        ).toHaveCount(installed ? 0 : 4);
        await expect(
          page.getByRole("heading", { name: "Canvas · Image models" }),
        ).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        const add = page.getByRole("button", { name: "Add a GGUF file" });
        expect((await add.boundingBox())!.y).toBeGreaterThan(
          (await rows.last().boundingBox())!.y,
        );
        await expect(rows.last()).toBeInViewport({ ratio: 0.99 });
        await page.screenshot({
          path: info.outputPath("library-" + width + "-" + installed + ".png"),
        });
        if (installed) {
          await list
            .getByRole("button", { name: "Open DreamShaper 8 LCM in Canvas" })
            .click();
          await expect(page.getByLabel("Image model")).toHaveValue(
            "dreamshaper",
          );
        }
      }
    },
  );
}

for (const width of [1440, 580]) {
  test(
    "LoRAs are optional and installed independently at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() =>
        localStorage.setItem("art", '["dreamshaper","turbo"]'),
      );
      await page.reload();
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      if (width === 580) await click("Show sidebar");
      await click("Canvas");
      await expect(
        page.getByRole("option", { name: /battle map|Dungeons/i }),
      ).toHaveCount(0);
      await click("LoRAs");
      await expect(page.getByText(/optional add-on/)).toBeVisible();
      await expect(page.getByText(/Rousk|Pira|Map LoRAs/)).toHaveCount(0);
      await page.screenshot({
        path: info.outputPath("loras-" + width + ".png"),
      });
      await page.getByText("How do I use one?").click();
      await expect(page.getByText(/low-rank adaptation/)).toBeVisible();
      await click("Browse");
      await page.getByRole("button", { name: /Ink.*MB/ }).click();
      await page.getByRole("button", { name: /Ink.*Use/ }).click();
      await expect(page.getByLabel("Preset")).toHaveValue("No preset");
      await click("Turn off Ink");
      await expect(
        page.getByRole("checkbox", { name: /Quick draft/ }),
      ).toBeVisible();
      await click("LoRAs");
      await page.getByRole("button", { name: /Ink.*Use/ }).click();
      await page.getByLabel("Image model").selectOption("turbo");
      await expect(
        page.getByRole("button", { name: "Turn off Ink" }),
      ).toHaveCount(0);
    },
  );
}

for (const width of [1440, 580]) {
  test(
    "Canvas local rewrite is optional and separate from chat at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => {
        localStorage.setItem("art", '["dreamshaper","turbo"]');
        localStorage.setItem("ink", "yes");
      });
      await page.reload();
      if (width === 580)
        await page.getByRole("button", { name: "Show sidebar" }).click();
      await page.getByRole("button", { name: "Canvas", exact: true }).click();
      const d = page.getByRole("dialog");
      const preset = d.getByRole("combobox", { name: "Preset" });
      await preset.selectOption("Fantasy illustration");
      const prompt = d.getByRole("textbox", { name: "Prompt", exact: true });
      const improve = d.getByRole("button", { name: "Improve prompt" });
      const generate = d.getByRole("button", { name: "Generate image" });
      await expect(improve).toBeDisabled();
      const original = "Top-down map of two islands, one bridge, no people";
      await prompt.fill(original);
      await improve.click();
      await expect(d.getByText("Suggestion from Qwen 3.5 2B")).toBeVisible();
      await expect(prompt).toHaveValue(original);
      await expect(generate).toBeDisabled();
      await checkFormControls(d);
      await page.screenshot({
        path: info.outputPath("rewrite-" + width + ".png"),
      });
      const request = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("lastRequest")!),
      );
      expect(request).toMatchObject({
        model: "small",
        thinking: false,
        canvas_prompt: true,
        messages: [
          {
            role: "system",
            content: expect.stringMatching(/map viewed from above/),
          },
          { role: "user", content: original },
        ],
      });
      await d.getByRole("button", { name: "Keep original" }).click();
      await expect(prompt).toHaveValue(original);
      await page.evaluate(() => localStorage.setItem("waitRewrite", "yes"));
      await improve.click();
      await expect(generate).toBeDisabled();
      await d.getByRole("button", { name: "Stop improving" }).click();
      await expect(improve).toBeEnabled();
      await page.evaluate(() => {
        localStorage.removeItem("waitRewrite");
        localStorage.setItem("rewrite", "<lora:other:1>");
      });
      await improve.click();
      await expect(d.getByRole("alert")).toContainText("usable prompt");
      await expect(prompt).toHaveValue(original);
      await page.evaluate(() => localStorage.removeItem("rewrite"));
      await improve.click();
      await d.getByRole("button", { name: "Use suggestion" }).click();
      await expect(prompt).toHaveValue(/single oak bridge/);
      await generate.click();
      await expect(d.getByText(/9.1s/)).toBeVisible();
      const render = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("render")!),
      );
      expect(render).toMatchObject({
        prompt: expect.stringMatching(/single oak bridge.*illustration$/),
      });
      expect(
        await page.evaluate(() => JSON.parse(sessionStorage.getItem("ipc")!)),
      ).not.toContain("save_chat");
    },
  );
}
test("Canvas can render without installing a chat model", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("emptyLibrary", "yes");
    localStorage.setItem("art", '["turbo"]');
  });
  await page.reload();
  await page.getByRole("button", { name: "Canvas", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Preset" })
    .selectOption("Photo study");
  await page
    .getByRole("textbox", { name: "Prompt", exact: true })
    .fill("Sunrise");
  await expect(
    page.getByRole("button", { name: "Generate image" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Get a chat model" }).click();
  await expect(
    page.getByRole("dialog", { name: "Model library" }),
  ).toBeVisible();
});

test("catalog downloads, reasoning for other models and confirmed removal", async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Settings");
  await click("Model library");
  await click("Search Hugging Face");
  await page.getByRole("textbox").fill("example");
  expect(
    await page.evaluate(() => sessionStorage.getItem("ipc")),
  ).not.toContain("hub_search");
  await click("Search");
  await click("example/Model");
  await page.getByRole("button", { name: /New.gguf/ }).click();
  await expect(
    page.getByRole("button", { name: "New.gguf Installed" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("switch")).toBeVisible();
  await click("Settings");
  await click("Model library");
  await click("Remove New");
  await click("Cancel");
  await click("Remove New");
  await click("Remove");
  await expect(page.getByRole("button", { name: "Remove New" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("testLibrary"))).toBe(
    "[]",
  );
});
test("use an installed community LoRA for a six step render", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem("art", '["turbo","dreamshaper"]'),
  );
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Canvas");
  await click("LoRAs");
  await click("Browse");
  await page.getByRole("button", { name: /Ink.*MB/ }).click();
  await page.getByRole("button", { name: /Ink.*Use/ }).click();
  await page
    .getByRole("textbox", { name: "Prompt", exact: true })
    .fill("Lantern");
  await click("Generate image");
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem("render") ?? "null")),
    )
    .toMatchObject({
      community: "addon-ink",
      variant: "dreamshaper",
      quick: false,
    });
});

test("Canvas checks LoRA support and records actual checkpoint timings", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 580, height: 520 });
  await page.evaluate(() => {
    localStorage.setItem("art", '["turbo"]');
    localStorage.setItem("ink", "yes");
  });
  await page.reload();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Show sidebar");
  await click("Canvas");
  await click("LoRAs");
  await expect(page.getByText(/SD-Turbo cannot/)).toBeVisible();
  await page.keyboard.press("Escape");
  await click("Models");
  await expect(page.getByText("No supported LoRAs")).toBeVisible();
  await expect(
    page.getByText("M1 MacBook Air test · 17 s at 6 steps"),
  ).toBeVisible();
  await expect(
    page.getByText("M1 MacBook Air test · 10 s at 4 steps"),
  ).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("image-search.png"),
  });
  await page.getByRole("textbox").fill("oak");
  await click("Search");
  await page.getByRole("button", { name: /Oak.*SD 1.5/ }).click();
  await page.getByRole("button", { name: /Oak.*Use/ }).click();
  await click("LoRAs");
  await expect(page.getByText(/match Oak/)).toBeVisible();
  await page.getByRole("button", { name: /Ink.*Use/ }).click();
  await expect(page.getByLabel("Image model")).toHaveValue("sd15-oak");
  await page
    .getByRole("textbox", { name: "Prompt", exact: true })
    .fill("Lantern");
  await click("Generate image");
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem("render") ?? "null")),
    )
    .toMatchObject({
      checkpoint: "sd15-oak",
      community: "addon-ink",
      quick: false,
    });
  await click("Models");
  await expect(
    page.getByText(/Last render on this device · 9.1 s at 16/),
  ).toBeVisible();
});
test("larger checkpoints use SDXL LoRAs and clear them when changing family", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("art", '["dreamshaper"]'));
  await page.reload();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Canvas");
  await click("Models");
  await page.getByLabel("Model family").selectOption("SDXL");
  await click("Browse");
  await page.getByRole("button", { name: /Sky.*12.00 GB/ }).click();
  await page.getByRole("button", { name: /Sky.*Use/ }).click();
  await expect(page.getByText(/1024 × 1024 PNG/)).toBeVisible();
  await click("LoRAs");
  await click("Browse");
  await page.getByRole("button", { name: /Stone.*0.40 GB/ }).click();
  await page.getByRole("button", { name: /Stone.*Use/ }).click();
  await page.getByRole("textbox", { name: "Prompt", exact: true }).fill("Town");
  await click("Generate image");
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem("render") ?? "null")),
    )
    .toMatchObject({ checkpoint: "sdxl-sky", community: "xladdon-stone" });
  await page.getByLabel("Image model").selectOption("dreamshaper");
  await expect(
    page.getByRole("button", { name: "Turn off Stone" }),
  ).toHaveCount(0);
  await click("LoRAs");
  await expect(page.getByText(/Stone · Requires SDXL/)).toBeVisible();
});

test("Studio installs on request and keeps the previous take after cancellation", async ({
  page,
}, info) => {
  await page.evaluate(() => localStorage.setItem("needsMusic", "1"));
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const d = page.getByRole("dialog");
  const button = (name: string) => d.getByRole("button", { name, exact: true });
  await d.getByText(/Install Small-Music/).click();
  await expect(button("Generate audio")).toBeDisabled();
  await page.context().setOffline(true);
  await d.getByText("Inventory chime").click();
  await expect(d.getByLabel("Audio model")).toHaveValue("sfx");
  await d.getByLabel("Seconds", { exact: true }).fill("121");
  await expect(button("Generate audio")).toBeDisabled();
  await d.getByLabel("Seconds", { exact: true }).fill("2");
  await button("Generate audio").click();
  await expect(button("Save WAV")).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("take")!)),
  ).toMatchObject({
    seed: 2718,
    kind: "sfx",
    seconds: 2,
    prompt: expect.stringContaining("metallic"),
  });
  await d.locator("audio").evaluate((el) => {
    (el as HTMLAudioElement).muted = true;
  });
  await button("Loop").click();
  await button("Play").click();
  await expect(button("Pause")).toBeVisible();
  await expect
    .poll(() =>
      d.locator("audio").evaluate((el) => (el as HTMLAudioElement).currentTime),
    )
    .toBeGreaterThan(0.05);
  await button("Pause").click();
  await expect(button("Play")).toBeVisible();
  await expect(d.getByRole("alert")).toHaveCount(0);
  await d.getByRole("slider").press("ArrowRight");
  await button("Return to start").click();
  await button("Save WAV").click();
  await expect(d.getByText("WAV saved.")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("waitStudio", "1"));
  await button("Generate another take").click();
  await button("Stop generating").click();
  await expect(d.getByText("Generation stopped.")).toBeVisible();
  await expect(button("Save WAV")).toBeEnabled();
  for (const width of [1440, 580]) {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await checkFormControls(d);
    await page.screenshot({
      path: info.outputPath("studio-" + width + ".png"),
    });
  }
});
test("Studio compares local writers without changing chat", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem(
      "testLibrary",
      JSON.stringify(
        [2, 4].map((n) => ({
          id: String(n),
          name: "Qwen3.5-" + n + "B-Q4_K_M",
          size: 1,
          thinking: true,
        })),
      ),
    );
    localStorage.setItem(
      "rewrite",
      "Improved audio prompt: Rain taps the roof.",
    );
  });
  await page.reload();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const d = page.getByRole("dialog");
  await d.getByText("Tavern ambience").click();
  for (const id of ["2", "4"]) {
    await d.getByLabel("Prompt writer").selectOption(id);
    await d.getByText("Improve prompt", { exact: true }).click();
    await expect(
      d.getByText("Rain taps the roof.", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem("lastRequest")!),
      ),
    ).toMatchObject({
      model: id,
      thinking: false,
      messages: [
        { role: "system", content: expect.stringContaining("sound sources") },
        { role: "user", content: expect.stringContaining("tavern") },
      ],
    });
    await d.getByText(id === "2" ? "Keep original" : "Use suggestion").click();
    await expect(d.locator("textarea")).toHaveValue(
      id === "2" ? /tavern/ : /Rain taps/,
    );
  }
});
test("Studio restores audio after reload without regenerating and removes a take", async ({
  page,
}) => {
  const open = () =>
    page.getByRole("button", { name: "Studio", exact: true }).click();
  await open();
  const d = page.getByRole("dialog");
  await d.getByText("Inventory chime").click();
  await d.getByText("Generate audio").click();
  await expect(d.getByText("Save WAV")).toBeVisible();
  await page.reload();
  await open();
  await d.getByRole("button", { name: /^history$/i }).click();
  // The playlist picker and the restore button share the recording title.
  await d.getByRole("button", { name: /^A magical inventory/ }).click();
  await expect(d.getByText("Save WAV")).toBeVisible();
  await expect(d.getByLabel("Seed", { exact: true })).toHaveValue("2718");
  expect(
    await page.evaluate(() =>
      JSON.parse(sessionStorage.getItem("ipc")!).filter(
        (x: string) => x === "studio_render",
      ),
    ),
  ).toHaveLength(1);
  await d.getByRole("button", { name: /^history$/i }).click();
  await d.getByRole("button", { name: /Delete A magical/ }).click();
  await d.getByText("Delete take").click();
  await expect(d.getByText("Your first take will appear here.")).toBeVisible();
});

test("Studio switches between all preset groups without a chat model", async ({
  page,
}, info) => {
  await page.evaluate(() => localStorage.setItem("emptyLibrary", "1"));
  await page.reload();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const d = page.getByRole("dialog");
  await expect(d.getByLabel("Prompt writer")).toHaveCount(0);
  for (const [scene, kind, seconds] of [
    ["Quiet study", "music", "45"],
    ["Frost spell", "sfx", "3"],
    ["Harbour at dawn", "sfx", "25"],
  ]) {
    await d.getByText(scene).click();
    await expect(d.getByLabel("Audio model")).toHaveValue(kind);
    await expect(d.getByLabel("Seconds", { exact: true })).toHaveValue(seconds);
    await expect(d.getByText("Generate audio")).toBeEnabled();
  }
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.screenshot({ path: info.outputPath("presets.png") });
});
for (const width of [580, 1440]) {
  test(
    "Canvas gallery restores exact settings and handles removed LoRAs at " +
      width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => {
        localStorage.setItem("art", '["dreamshaper","turbo"]');
        localStorage.setItem("oak", "yes");
        localStorage.setItem("ink", "yes");
      });
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      async function open() {
        await page.reload();
        if (width === 580) await click("Show sidebar");
        await click("Canvas");
      }
      await page.evaluate(async () => {
        const img = new Image();
        img.src = "/lantern.png";
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 256;
        canvas.getContext("2d")!.drawImage(img, 0, 0, 256, 256);
        sessionStorage.setItem("testPng", canvas.toDataURL().split(",")[1]);
      });
      await open();
      await page.getByLabel("Preset").selectOption("Fantasy illustration");
      await page.getByLabel("Image model").selectOption("sd15-oak");
      await click("LoRAs");
      await page.getByRole("button", { name: /Ink.*Use/ }).click();
      await page
        .getByRole("textbox", { name: "Prompt", exact: true })
        .fill("Lantern by a lake");
      await page.getByLabel("Seed", { exact: true }).fill("0");
      await click("Generate image");
      await expect(page.getByText(/9.1s/)).toBeVisible();
      const original = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("render")!),
      );
      expect(original).toMatchObject({
        checkpoint: "sd15-oak",
        community: "addon-ink",
        seed: 0,
        preset: "Fantasy illustration",
      });
      await open();
      await click("History");
      const gallery = page.getByRole("dialog", { name: "Canvas history" });
      await expect
        .poll(() =>
          gallery
            .locator("img")
            .evaluate((el) => (el as HTMLImageElement).naturalWidth),
        )
        .toBe(256);
      await gallery.getByText("Lantern by a lake").click();
      await expect(gallery.getByText("Oak · Ink")).toBeVisible();
      await expect(
        gallery.getByRole("button", { name: "Reuse settings" }),
      ).toBeEnabled();
      await page.screenshot({
        path: info.outputPath("gallery-" + width + ".png"),
      });
      await click("Reuse settings");
      await expect(page.getByLabel("Image model")).toHaveValue("sd15-oak");
      await expect(page.getByLabel("Preset")).toHaveValue(
        "Fantasy illustration",
      );
      await expect(page.getByLabel("Seed", { exact: true })).toHaveValue("0");
      await expect(
        page.getByRole("textbox", { name: "Prompt", exact: true }),
      ).toHaveValue("Lantern by a lake");
      await expect(page.getByLabel("Turn off Ink")).toBeVisible();
      await page.evaluate(() => localStorage.removeItem("render"));
      await click("Generate again");
      await expect
        .poll(() =>
          page.evaluate(() =>
            JSON.parse(localStorage.getItem("render") ?? "null"),
          ),
        )
        .toEqual(original);
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("work..canvas") ?? "{}")
                .checkpointId,
          ),
        )
        .toBe("sd15-oak");
      await page.evaluate(() => localStorage.removeItem("ink"));
      await open();
      await expect(page.getByLabel("Image model")).toHaveValue("sd15-oak");
      await page.getByLabel("Image model").selectOption("dreamshaper");
      await click("History");
      await gallery.getByText("Lantern by a lake").last().click();
      await expect(gallery.getByText(/Missing Ink/)).toBeVisible();
      await click("Save PNG");
      expect(
        await page.evaluate(
          () =>
            localStorage.getItem("exportId") ===
            String(JSON.parse(localStorage.getItem("gallery")!)[1].id),
        ),
      ).toBe(true);
      await click("Reuse prompt and seed");
      await expect(page.getByLabel("Image model")).toHaveValue("dreamshaper");
      await click("History");
      await gallery.getByText("Lantern by a lake").last().click();
      await click("Delete image");
      await click("Delete from history");
      await expect(gallery.getByText("Lantern by a lake")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "Generate image", exact: true }),
      ).toBeVisible();
    },
  );
}
test("Stars and limits persist independently across Canvas and Studio", async ({
  page,
}, info) => {
  await page.evaluate(() => localStorage.setItem("art", '["dreamshaper"]'));
  const click = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).click();
  for (const area of ["Canvas", "Studio"]) {
    await page.reload();
    await click(area);
    if (area === "Canvas") {
      await click("Use this prompt");
      await click("Generate image");
    } else {
      await page.getByText("Inventory chime").click();
      await click("Generate audio");
    }
    await click("Add to favourites");
    await expect(
      page.getByRole("button", { name: "Remove from favourites" }),
    ).toBeVisible();
    await click(/^history$/i);
    const limit = page.getByLabel("History limit");
    await expect(limit).toHaveValue("20");
    await limit.selectOption("5");
    await click("Cancel");
    await expect(limit).toHaveValue("20");
    await limit.selectOption(area === "Canvas" ? "5" : "0");
    if (area === "Canvas") await click("Apply limit");
    await expect(limit).toBeEnabled();
  }
  for (const area of ["Canvas", "Studio"]) {
    await page.reload();
    await click(area);
    await click(/^history$/i);
    await expect(page.getByLabel("History limit")).toHaveValue(
      area === "Canvas" ? "5" : "0",
    );
    await click("Favourites");
    await expect(
      page.getByRole("button", { name: "Remove from favourites" }),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(area + "-favourites.png") });
    await click("Remove from favourites");
    await expect(page.getByText(/Star an item/)).toBeVisible();
    await click("All");
    await expect(
      page.getByRole("button", { name: "Add to favourites" }),
    ).toBeVisible();
  }
});
for (const area of ["Canvas", "Studio"]) {
  test(
    area + " searches, filters and organises favourites",
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const canvas = area === "Canvas";
      await page.evaluate(() => {
        const rows = ["Forest", "River"].map((prompt, id) => ({
          id: id + 1,
          prompt,
          seed: id + 10,
          created: 123456789,
          seconds: id ? 35 : 4,
          kind: id ? "music" : "sfx",
          elapsed: 1,
        }));
        localStorage.setItem("takes", JSON.stringify(rows));
        localStorage.setItem(
          "gallery",
          JSON.stringify(
            rows.map((r) => ({
              ...r,
              thumbnail:
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+sL1kAAAAASUVORK5CYII=",
              request: {
                ...r,
                description: r.prompt,
                model_name: r.id === 1 ? "Sky" : "Oak",
                preset: "Landscape",
                lora_name: r.id === 1 ? "Ink" : null,
              },
            })),
          ),
        );
      });
      const click = (name: string | RegExp) =>
        page
          .getByRole("button", { name, exact: typeof name === "string" })
          .click();
      async function open() {
        await page.reload();
        await click(area);
        await click(/^history$/i);
      }
      await open();
      const search = page.getByLabel("Search history");
      await search.fill(canvas ? "forest INK 10" : "forest SfX 10");
      await expect(page.getByText("1 of 2")).toBeVisible();
      await click("Add to favourites");
      if (canvas) await page.getByText("Forest", { exact: true }).click();
      await click("Edit collections");
      const dialog = page.getByRole("dialog", {
        name: "Collections",
        exact: true,
      });
      await dialog.getByLabel("New collection").fill("Campaign");
      await checkFormControls(dialog);
      await click("Save collections");
      await expect(dialog).toHaveCount(0);
      await open();
      await click("Favourites");
      await click("Filters");
      await page.getByLabel("All collections").selectOption("Campaign");
      await page
        .getByLabel("All models")
        .selectOption(canvas ? "Sky" : "Stable Audio 3 · Small-SFX");
      if (canvas) await page.getByLabel("All LoRAs").selectOption("Ink");
      else await page.getByLabel("All durations").selectOption("1–5 seconds");
      await expect(
        canvas
          ? page.getByText("Forest", { exact: true })
          : page
              .getByRole("region", { name: "Recording results" })
              .getByRole("button", { name: /^Forest SFX/ }),
      ).toBeVisible();
      await page.screenshot({ path: info.outputPath(area + "-search.png") });
      await search.fill("River");
      await expect(page.getByText("No matches")).toBeVisible();
      await click("Clear search and filters");
      if (canvas) await page.getByText("Forest", { exact: true }).click();
      await click("Edit collections");
      await dialog.getByLabel("Campaign").uncheck();
      await click("Save collections");
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Remove from favourites" }),
      ).toBeVisible();
    },
  );
}
for (const width of [580, 1440])
  test(
    "Private screenshot review and OCR excerpt at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await page
        .locator("input[type=file]")
        .setInputFiles("public/lantern.png");
      await page.getByRole("button", { name: "Crop or redact" }).click();
      const review = page.getByRole("dialog", { name: "Review image" });
      const area = review.getByLabel("Select image area");
      await area.press("ArrowRight");
      await area.press("Shift+ArrowDown");
      await expect(review.getByRole("status")).toContainText("x 10, y 0");
      await expect(review.getByText("Use edited copy")).toHaveCount(0);
      await review.getByRole("button", { name: "Black out" }).click();
      await expect(area).toBeFocused();
      await expect
        .poll(() =>
          area.evaluate((canvas: HTMLCanvasElement) =>
            Array.from(canvas.getContext("2d")!.getImageData(12, 5, 1, 1).data),
          ),
        )
        .toEqual([0, 0, 0, 255]);
      await area.press("ArrowDown");
      await review.getByRole("button", { name: "Crop", exact: true }).click();
      await review.getByRole("button", { name: "Use edited copy" }).click();
      await expect(review).toHaveCount(0);
      await page.getByRole("button", { name: "Extract text" }).click();
      const editor = page.getByRole("textbox", { name: /Extracted text/ });
      await checkFormControls(editor.locator(".."));
      await editor.focus();
      await checkFormControls(editor.locator(".."));
      await editor.evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(16, 16));
      for (let i = 0; i < 8; i++) await editor.press("Shift+ArrowLeft");
      await page.getByRole("button", { name: "Keep selection only" }).click();
      await expect(editor).toHaveValue("KJ-70429");
      await expect(
        page.getByRole("button", { name: "Use image instead" }),
      ).toHaveCount(0);
      const input = page.getByLabel("Message Ashkeeper");
      await input.fill("Which number?");
      await input.press("Enter");
      await expect(page.getByText("Example reply")).toBeVisible();
      const request = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("lastRequest")!),
      );
      expect(request.images).toBeUndefined();
      expect(request.messages.at(-1).content).toContain("KJ-70429");
      expect(request.messages.at(-1).content).not.toContain("Invoice");
    },
  );

for (const width of [1440, 580]) {
  test(
    "Weather loop pauses and encodes a local video where supported at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => {
        const image = document.createElement("canvas");
        image.width = 320;
        image.height = 240;
        const thumb = image.toDataURL();
        localStorage.setItem("art-1", thumb.split(",")[1]);
        localStorage.setItem(
          "priorChats",
          JSON.stringify([
            {
              id: "art",
              title: "Weather source",
              messages: [
                {
                  role: "assistant",
                  content: "",
                  tool: true,
                  media: { kind: "image", id: 1, prompt: "Trees", seed: 1 },
                  images: [{ id: "1", name: "drawing", thumb }],
                },
              ],
            },
          ]),
        );
      });
      await page.reload();
      await page.evaluate(() => {
        const api = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (
                cmd: string,
                args: { kind: string; data: string; launch?: boolean },
              ) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        const original = api.invoke;
        api.invoke = async (cmd, args) => {
          if (cmd !== "export_media") return original(cmd, args);
          const bytes = atob(args.data);
          if (
            bytes.length < 1000 ||
            (args.kind === "mp4"
              ? bytes.slice(4, 8) !== "ftyp"
              : !bytes.startsWith("\x1a\x45\xdf\xa3"))
          )
            throw Error("Invalid clip");
          sessionStorage.setItem("savedMovie", args.kind);
          sessionStorage.setItem("openMovie", String(args.launch));
          return true;
        };
      });
      if (width === 580) await page.getByRole("button", { name: "Show sidebar" }).click();
      await page.getByText("Weather source", { exact: true }).click();
      await page
        .getByRole("button", { name: "Edit image", exact: true })
        .click();
      await page.getByRole("button", { name: "Animate image" }).click();
      const panel = page.getByRole("dialog", { name: "Animate image" });
      await panel.getByRole("button", { name: "Rain" }).click();
      await panel.getByRole("button", { name: "Play animation" }).click();
      await panel.getByRole("button", { name: "Pause animation" }).click();
      const save = panel.getByRole("button", { name: /Save (WEBM|MP4)/ });
      if (await save.count()) {
        await save.focus();
        await expect(save).toBeFocused();
        await save.click();
        await panel.getByRole("button", { name: "Stop export" }).click();
        await expect(panel.getByRole("status")).toHaveText("Export stopped.");
        expect(
          await page.evaluate(() => sessionStorage.getItem("savedMovie")),
        ).toBeNull();
        await save.click();
        await expect(panel.getByRole("status")).toHaveText("Video saved.", {
          timeout: 14000,
        });
        expect(
          await page.evaluate(() => sessionStorage.getItem("openMovie")),
        ).toBe("false");
        const open = panel.getByRole("button", {
          name: "Save and open locally",
        });
        await open.focus();
        await expect(open).toBeFocused();
        expect(
          await open.evaluate((el) => el.getBoundingClientRect().height),
        ).toBeGreaterThanOrEqual(40);
        await open.press("Enter");
        await expect
          .poll(
            () => page.evaluate(() => sessionStorage.getItem("openMovie")),
            {
              timeout: 14000,
            },
          )
          .toBe("true");
      } else await expect(panel.getByText(/Preview only/)).toBeVisible();
      await panel.getByRole("button", { name: "Close", exact: true }).click();
      await expect(panel).toHaveCount(0);
    },
  );
}

for (const width of [1440, 580]) {
  test(
    "Vision and OCR keep full PNGs out of chat JSON at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      const field = page.getByRole("textbox", { name: "Message Ashkeeper" });
      const attach = () =>
        page.locator("input[type=file]").setInputFiles("public/lantern.png");
      await attach();
      await page.getByRole("button", { name: /Download vision/ }).click();
      await expect(page.getByText(/Ask about this image/)).toBeVisible();
      await field.fill("What is glowing?");
      await page.screenshot({
        path: info.outputPath("vision-" + width + ".png"),
      });
      await field.press("Enter");
      await expect(page.getByText("Example reply")).toBeVisible();
      const last = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("lastRequest")!));
      expect((await last()).images[0]).toMatch(/^iVBOR/);
      expect(
        await page.evaluate(() => localStorage.getItem("savedVision")),
      ).not.toContain("iVBOR");
      if (width === 580)
        await page.getByRole("button", { name: "Show sidebar" }).click();
      await page.getByRole("button", { name: /^New chat/ }).click();
      await attach();
      await page.getByRole("button", { name: "Extract text" }).click();
      const text = page.getByRole("textbox", { name: /Extracted text/ });
      await expect(text).toHaveValue("Invoice KJ-70429");
      await text.fill("Invoice 123");
      await checkFormControls(text.locator(".."));
      await expect(page.getByTitle("Send message")).toBeInViewport();
      await page.screenshot({ path: info.outputPath("ocr-" + width + ".png") });
      await field.fill("Which invoice?");
      await field.press("Enter");
      await expect(page.getByText("Example reply")).toBeVisible();
      expect((await last()).images).toBeUndefined();
      expect((await last()).messages.at(-1).content).toContain("Invoice 123");
    },
  );
}

for (const width of [1440, 580])
  test(
    "compare images and reopen a saved chat at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => localStorage.setItem("adapter", "yes"));
      await page.reload();
      const field = page.getByLabel("Message Ashkeeper");
      const send = async (question: string) => {
        await field.fill(question);
        await field.press("Enter");
        await expect
          .poll(() => page.evaluate(() => localStorage.getItem("savedVision")))
          .toContain(question);
        return page.evaluate(() =>
          JSON.parse(localStorage.getItem("lastRequest")!),
        );
      };
      const upload = page.locator("input[type=file]");
      await upload.setInputFiles(["public/keeper.png", "public/lantern.png"]);
      await expect(page.getByText("Compare images in order")).toBeVisible();
      await expect(page.getByTitle("Send message")).toBeInViewport();
      const first = await send("How are these different?");
      expect(first.images.length).toBe(2);
      expect(first.images[0] !== first.images[1]).toBeTruthy();
      await page.evaluate(() =>
        localStorage.setItem(
          "priorChats",
          "[" + localStorage.getItem("savedVision") + "]",
        ),
      );
      await page.reload();
      if (width === 580)
        await page.getByRole("button", { name: "Show sidebar" }).click();
      await page.getByText("How are these different?", { exact: true }).click();
      await expect(page.getByText("Using saved images")).toBeVisible();
      await page.screenshot({
        path: info.outputPath("compare-" + width + ".png"),
      });
      expect(
        (await send("Which is brighter?")).images === undefined,
      ).toBeFalsy();
      const same = await page.evaluate(
        () => JSON.parse(localStorage.getItem("lastRequest")!).images,
      );
      expect(JSON.stringify(same) === JSON.stringify(first.images)).toBe(true);
      await page.getByLabel("Remove image 1").click();
      expect((await send("Only the second")).images.length).toBe(1);
      await page.getByLabel("Remove image 1").click();
      expect((await send("No pictures")).images).toBeUndefined();
      await page.getByText("Use again").first().click();
      await expect(page.getByLabel("Remove image 2")).toBeVisible();
      await upload.setInputFiles([
        "public/keeper.png",
        "public/lantern.png",
        "public/keeper.png",
      ]);
      await expect(page.getByText(/Use up to four images/)).toBeVisible();
      await expect(page.getByLabel("Remove image 2")).toBeVisible();
    },
  );

for (const width of [1440, 580])
  test(
    "Canvas sends ordered prompt references to chat at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(async () => {
        localStorage.setItem("adapter", "yes");
        localStorage.setItem("art", '["dreamshaper"]');
        const gallery = [];
        for (const [index, name] of ["Keeper", "Lantern", "Forest"].entries()) {
          const img = new Image();
          img.src = index === 1 ? "/lantern.png" : "/keeper.png";
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 96;
          canvas.getContext("2d")!.drawImage(img, 0, 0, 96, 96);
          gallery.push({
            id: index + 1,
            created: Date.now(),
            seconds: 5,
            thumbnail: canvas.toDataURL().split(",")[1],
            request: {
              variant: "dreamshaper",
              description: index === 2 ? null : name,
              prompt: name + " at twilight",
              model_name: "DreamShaper",
              preset: "Illustration",
              lora_name: "Ink",
              seed: index,
              quick: false,
            },
          });
        }
        localStorage.setItem("gallery", JSON.stringify(gallery));
      });
      await page.reload();
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      async function open() {
        if (width === 580) await click("Show sidebar");
        await click("Canvas");
        await click("History");
      }
      await open();
      await click("Select for chat: Lantern");
      await click("Select for chat: Keeper");
      await expect(page.getByText("2 selected")).toBeVisible();
      await page.screenshot({
        path: info.outputPath("transfer-" + width + ".png"),
      });
      await click("Send to chat");
      const field = page.getByLabel("Message Ashkeeper");
      await expect(field).toHaveValue(/^Compare these images/);
      await expect(page.getByLabel("Remove image 2")).toBeVisible();
      await expect(page.getByTitle("Send message")).toBeInViewport();
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).toBeNull();
      await field.fill("What should change?");
      await field.press("Enter");
      await expect(page.getByText("Example reply")).toBeVisible();
      const last = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("lastRequest")!));
      const request = await last();
      expect(request.images).toHaveLength(2);
      expect(request.messages.at(-1).content).toMatch(
        /Image 1 · DreamShaper · Illustration · Ink · Seed 1[\s\S]*Lantern at twilight[\s\S]*Image 2[\s\S]*Keeper at twilight[\s\S]*What should change/,
      );
      await field.fill("Preserve my draft");
      await open();
      await page.getByText("Forest at twilight", { exact: true }).click();
      await click("Send to chat");
      await expect(field).toHaveValue("Preserve my draft");
      await expect(page.getByLabel("Remove image 3")).toBeVisible();
      await field.press("Enter");
      await expect(page.getByText("Example reply")).toHaveCount(2);
      expect((await last()).messages.at(-1).content).toContain(
        "Forest at twilight",
      );
      expect((await last()).messages.at(-1).content).toContain(
        "Lantern at twilight",
      );
      expect(
        await page.evaluate(() => sessionStorage.getItem("ipc")),
      ).not.toContain("export_png");
    },
  );

for (const width of [1440, 580])
  test(
    "Canvas comparison retains source settings across reload at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(async () => {
        for (const key of ["adapter", "oak", "ink"])
          localStorage.setItem(key, "yes");
        localStorage.setItem("art", '["dreamshaper"]');
        localStorage.setItem(
          "sampleReply",
          "### Image 2\n**Improved prompt:** A brighter lantern\n\n### Image 1\n**One improved prompt:**\n> A keeper in blue",
        );
        const gallery = [];
        for (const [index, name] of ["Keeper", "Lantern"].entries()) {
          const img = new Image();
          img.src = index === 1 ? "/lantern.png" : "/keeper.png";
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 256;
          canvas.getContext("2d")!.drawImage(img, 0, 0, 256, 256);
          const thumbnail = canvas.toDataURL().split(",")[1];
          sessionStorage.setItem("testPng", thumbnail);
          gallery.push({
            id: index + 1,
            created: Date.now(),
            seconds: 5,
            thumbnail,
            request: {
              variant: "dreamshaper",
              description: name,
              prompt: name,
              model_name: index ? "DreamShaper" : "Oak",
              preset: "No preset",
              seed: index,
              quick: !!index,
              ...(index
                ? {}
                : {
                    lora_name: "Ink",
                    checkpoint: "sd15-oak",
                    community: "addon-ink",
                  }),
            },
          });
        }
        localStorage.setItem("gallery", JSON.stringify(gallery));
      });
      await page.reload();
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      if (width === 580) await click("Show sidebar");
      await click("Canvas");
      await click("History");
      await click("Select for chat: Keeper");
      await click("Select for chat: Lantern");
      await click("Send to chat");
      await click("Send message");
      await expect(page.getByText("Send to Canvas")).toBeVisible();
      await page.evaluate(() => {
        const chat = JSON.parse(localStorage.getItem("savedVision")!);
        chat.title = "Reopen comparison";
        localStorage.setItem("priorChats", JSON.stringify([chat]));
        localStorage.setItem("gallery", "[]");
      });
      await page.reload();
      if (width === 580) await click("Show sidebar");
      await page.getByText("Reopen comparison", { exact: true }).click();
      await click("Send to Canvas");
      const dialog = page.getByRole("dialog", { name: "Canvas comparison" });
      const field = dialog.getByLabel("Revised prompt");
      await expect(field).toHaveValue("A keeper in blue");
      await checkFormControls(dialog);
      await field.focus();
      await checkFormControls(dialog);
      await field.fill("A keeper with a blue lantern");
      await click("Image 2");
      await expect(field).toHaveValue("A brighter lantern");
      await click("Image 1");
      await expect(field).toHaveValue("A keeper with a blue lantern");
      await click("Generate comparison");
      await expect(dialog.getByAltText("Revised image")).toBeVisible();
      await expect(dialog.getByAltText("Original image")).toBeVisible();
      const render = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("render")!));
      expect(await render()).toMatchObject({
        seed: 0,
        quick: false,
        community: "addon-ink",
        checkpoint: "sd15-oak",
        prompt: "A keeper with a blue lantern",
      });
      await dialog.evaluate((el) => (el.firstElementChild!.scrollTop = 0));
      await page.screenshot({
        path: info.outputPath("revision-" + width + ".png"),
      });
      await click("Edit prompt");
      await expect(field).toHaveValue("A keeper with a blue lantern");
      await click("Image 2");
      await click("Generate comparison");
      await expect(dialog.getByAltText("Revised image")).toBeVisible();
      expect(await render()).toMatchObject({
        quick: true,
        seed: 1,
        prompt: "A brighter lantern",
      });
      expect((await render()).community).toBeUndefined();
      await click("Close");
      await page.evaluate(() => localStorage.removeItem("ink"));
      await click("Send to Canvas");
      await expect(dialog.getByText(/Reinstall Ink/)).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "Generate comparison" }),
      ).toBeDisabled();
    },
  );

test("Canvas only restores older chats with a matching image", async ({
  page,
}) => {
  await page.evaluate(() => {
    const request = {
      model_name: "DreamShaper",
      seed: 71,
      variant: "dreamshaper",
      description: "Moonlight",
      prompt: "Moonlight",
      quick: false,
      preset: "No preset",
    };
    const photo = {
      id: "pic",
      name: "moon.png",
      thumb: "data:image/png;base64,AAAA",
      canvas: {
        description: "Moonlight",
        prompt: "Moonlight",
        settings: "DreamShaper · No preset · Seed 71",
      },
    };
    const chat = {
      id: "legacy",
      title: "Old image",
      messages: [
        { role: "user", content: "Improve this", images: [photo] },
        { role: "assistant", content: "Improved prompt: Silver moonlight" },
      ],
    };
    localStorage.setItem("art", '["dreamshaper"]');
    localStorage.setItem("priorChats", JSON.stringify([chat]));
    localStorage.setItem("legacy-pic", "AAAA");
    localStorage.setItem(
      "gallery",
      JSON.stringify([{ id: 29, request, thumbnail: "BBBB" }]),
    );
  });
  await page.reload();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByText("Old image", { exact: true }).click();
  await click("Send to Canvas");
  await expect(page.getByText(/older chat needs/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Generate comparison" }),
  ).toBeDisabled();
  await click("Close");
  await page.evaluate(() => localStorage.setItem("legacy-pic", "BBBB"));
  await click("Send to Canvas");
  await expect(
    page.getByRole("button", { name: "Generate comparison" }),
  ).toBeEnabled();
  await expect(page.getByLabel("Revised prompt")).toHaveValue(
    "Silver moonlight",
  );
});

for (const width of [1440, 580])
  test(
    "Studio audio feedback and A/B comparison at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => {
        localStorage.setItem(
          "takes",
          JSON.stringify([
            {
              id: 120,
              prompt: "Piano melody",
              seconds: 2,
              seed: 0,
              kind: "music",
              created: Date.now(),
              elapsed: 3,
            },
            {
              id: 121,
              prompt: "Thunder rolls",
              seconds: 4,
              seed: 52,
              kind: "sfx",
              created: Date.now(),
              elapsed: 2,
            },
          ]),
        );
        localStorage.setItem(
          "sampleReply",
          "Take 1\nRevised prompt: Soft piano, slow decay\nTake 2\nRevised prompt: Distant thunder and rain",
        );
      });
      await page.reload();
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      async function history() {
        if (width === 580) await click("Show sidebar");
        await click("Studio");
        await page.getByRole("button", { name: /^history$/i }).click();
      }
      await history();
      const playlist = page.getByText(/^Playlist ·/);
      await playlist.click();
      const picker = page.getByRole("combobox", {
        name: "Add recording",
        exact: true,
      });
      await picker.selectOption("120");
      await picker.selectOption("121");
      await page.getByRole("button", { name: /2 · Thunder rolls/ }).click();
      const playing = page.getByLabel("Playing Thunder rolls");
      await expect(playing).toBeVisible();
      await click("Remove from playlist: Piano melody");
      await expect(playing).toBeVisible();
      await playlist.click();
      await expect(playing).toHaveCount(0);
      await click("Send to chat: Piano melody");
      const field = page.getByLabel("Message Ashkeeper");
      await expect(field).toHaveValue(/improve this take/);
      await page.getByText(/Local audio analysis/).click();
      await expect(page.getByText(/Peak -6.5/)).toBeVisible();
      await field.fill("Make both softer");
      await history();
      await page
        .getByRole("region", { name: "Recording results" })
        .getByRole("button", { name: /^Thunder rolls SFX/ })
        .click();
      await click("Send to chat");
      await expect(field).toHaveValue("Make both softer");
      await click("Send message");
      await expect(page.getByText("Send to Studio")).toBeVisible();
      const last = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("lastRequest")!),
      );
      expect(last.messages.at(-1).content).toContain("Peak -6.5");
      expect(last.messages.at(-1).content).toContain("Thunder rolls");
      await page.evaluate(() => {
        localStorage.setItem(
          "priorChats",
          "[" + localStorage.getItem("savedVision") + "]",
        );
        localStorage.setItem("takes", "[]");
      });
      await page.reload();
      if (width === 580) await click("Show sidebar");
      await page.getByText("Make both softer", { exact: true }).click();
      await page.getByText(/Take 1 · Small-Music/).click();
      await expect(page.getByLabel("Saved recording")).toBeVisible();
      await click("Send to Studio");
      const d = page.getByRole("dialog", { name: "Studio comparison" });
      const revised = d.getByLabel("Revised prompt");
      await expect(revised).toHaveValue("Soft piano, slow decay");
      await checkFormControls(d);
      await revised.focus();
      await checkFormControls(d);
      await revised.fill("Quiet spacious piano");
      await click("Take 2");
      await expect(revised).toHaveValue("Distant thunder and rain");
      await click("Take 1");
      await click("Generate comparison");
      await expect(d.locator("audio")).toHaveCount(2);
      const render = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("take")!));
      expect(await render()).toEqual({
        kind: "music",
        prompt: "Quiet spacious piano",
        seconds: 2,
        seed: 0,
      });
      await click("Listen to A");
      await expect
        .poll(() =>
          d
            .locator("audio")
            .first()
            .evaluate((a) => !(a as HTMLAudioElement).paused),
        )
        .toBe(true);
      await click("Listen to B");
      await expect
        .poll(() =>
          d
            .locator("audio")
            .evaluateAll((els) =>
              els.map((a) => (a as HTMLAudioElement).paused),
            ),
        )
        .toEqual([true, false]);
      await page.screenshot({ path: info.outputPath("ab-" + width + ".png") });
      await click("Edit prompt");
      await expect(revised).toHaveValue("Quiet spacious piano");
      await click("Take 2");
      await click("Generate comparison");
      await expect(d.locator("audio")).toHaveCount(2);
      expect(await render()).toEqual({
        kind: "sfx",
        seconds: 4,
        seed: 52,
        prompt: "Distant thunder and rain",
      });
    },
  );

for (const width of [1440, 580]) {
  test("Document Library citations at " + width, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    const click = async (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    if (width === 580) await click("Show sidebar");
    await click("Library");
    const d = page.getByRole("dialog");
    await checkFormControls(d);
    await d.getByLabel("Collection").fill("Campaign");
    await checkFormControls(d);
    await d.locator("input[type=file]").setInputFiles({
      name: "guide.md",
      mimeType: "text/plain",
      buffer: Buffer.from("The bell opens the crypt."),
    });
    await expect(d.getByText("guide.md")).toBeVisible();
    await checkFormControls(d);
    await d.getByLabel("Search passages").fill("How do I enter the tomb?");
    await checkFormControls(d);
    await page.screenshot({
      path: info.outputPath("library-" + width + ".png"),
    });
    await click("Search");
    await expect(d.getByText("The bell opens the crypt.")).toBeVisible();
    await click("Use in chat");
    const field = page.getByRole("textbox", { name: "Message Ashkeeper" });
    await expect(field).toHaveValue("How do I enter the tomb?");
    await field.press("Enter");
    await expect(page.getByText("Example reply")).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem("lastRequest")),
    ).toContain("The bell opens the crypt.");
    await page.evaluate(() =>
      localStorage.setItem(
        "priorChats",
        "[" + localStorage.getItem("savedVision") + "]",
      ),
    );
    await page.reload();
    if (width === 580) await click("Show sidebar");
    await page
      .getByRole("navigation")
      .getByText("How do I enter the tomb?")
      .click();
    await page.getByText(/Campaign .*guide.md/).click();
    await expect(page.getByText("The bell opens the crypt.")).toBeVisible();
    await click("Open cited passage");
    await expect(d.getByText("1 / 1")).toBeVisible();
    await page.keyboard.press("Escape");
    await click("Library · 1 document");
    await click("Remove guide.md");
    await click("Remove document");
    await expect(d.getByText("Choose files")).toBeVisible();
  });
}

for (const width of [1440, 580]) {
  test(
    "Project context and embedding status at " + width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        localStorage.setItem(
          "testBooks",
          JSON.stringify([
            { id: 12, name: "guide.md", shelf: "Campaign", parts: 1 },
          ]),
        );
        localStorage.setItem("excerpt", "The bell opens the crypt.");
        localStorage.setItem(
          "prefs.canvas",
          JSON.stringify({
            limit: 20,
            favourites: [1],
            groups: { 1: ["Maps"] },
          }),
        );
        localStorage.setItem(
          "prefs.studio",
          JSON.stringify({
            limit: 20,
            favourites: [1],
            groups: { 1: ["Music"] },
          }),
        );
      });
      await page.reload();
      const d = page.getByRole("dialog");
      const click = async (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      const sidebar = async (name: string) => {
        if (width === 580) await click("Show sidebar");
        await click(name);
      };
      await sidebar("Settings");
      await click("Model library");
      await expect(d.getByText("Qwen3 Embedding 0.6B")).toBeVisible();
      await expect(d.getByText(/Library search · 639 MB/)).toBeVisible();
      await d.getByText("Open Library").click();
      await expect(d.getByText("guide.md")).toBeVisible();
      await click("Close");
      await sidebar("Projects");
      await click("New project");
      await checkFormControls(d);
      await d.getByLabel("Project name").fill("Ember Coast");
      await d.getByLabel("Shared instructions").fill("Write in Old Norse.");
      await d.getByLabel("Workspace notes").fill("North shore");
      await checkFormControls(d);
      await d.getByLabel("Project model").focus();
      await checkFormControls(d);
      await d.getByLabel(/Saved prompts/).fill("Describe the coast");
      await checkFormControls(d);
      await d.getByLabel("Campaign").check();
      await d.getByLabel("Canvas collection").selectOption("Maps");
      await d.getByLabel("Studio collection").selectOption("Music");
      await checkFormControls(d);
      await page.screenshot({
        path: info.outputPath("project-" + width + ".png"),
      });
      await click("Create project");
      await page.getByTitle("Project workspace").click();
      await d.getByText(/Knowledge graph ·/).click();
      await checkFormControls(d);
      await d.getByLabel("Subject", { exact: true }).fill("Town");
      await d.getByLabel("Relationship").fill("beside");
      await d.getByLabel("Object", { exact: true }).fill("Shore");
      await checkFormControls(d);
      await d.getByRole("button", { name: "Add link" }).click();
      await expect(d.getByText("Town → beside → Shore")).toBeVisible();
      await d.getByText(/Knowledge graph ·/).click();
      await d.getByText("Local workflows").click();
      await checkFormControls(d);
      await d.getByLabel("Workflow brief").fill("A trading post");
      await checkFormControls(d);
      await d.getByText("Local workflows").click();
      await d.getByText(/Scene Builder and world/).click();
      await checkFormControls(d);
      await d.getByText("Add entry", { exact: true }).click();
      await d.getByLabel("Entry name").fill("Forest trail");
      await d.getByText("Calendar and relationships").click();
      await checkFormControls(d);
      await d.getByLabel("Days per month").fill("31");
      await checkFormControls(d);
      await d.getByText("+7 days", { exact: true }).click();
      await expect(d.getByText(/Year 1 · First Moon · 8/)).toBeVisible();
      await d.getByText("Calendar and relationships").click();
      await d
        .getByLabel("Public description")
        .fill("A quiet path through waving pines");
      await d.getByText("Entry sheet").click();
      await checkFormControls(d);
      await d.getByLabel("Presenter notes").fill("Private secret");
      await checkFormControls(d);
      await d.getByText("Entry sheet").click();
      await d.getByText("Audience window").click();
      await checkFormControls(d);
      await d.getByLabel("Audience display").selectOption("1");
      await checkFormControls(d);
      await d.getByText("Send to audience").click();
      await expect
        .poll(() => page.evaluate(() => sessionStorage.getItem("audience")))
        .toContain("Forest trail");
      expect(
        await page.evaluate(() => sessionStorage.getItem("audience")),
      ).not.toContain("Private secret");
      await d.getByText("Audience window").click();
      await d.getByText(/Play a story ·/).click();
      await checkFormControls(d);
      await d.getByLabel("What do you do?").fill("Explore");
      await d.getByText("Roll dice").click();
      await expect(d.getByLabel("What do you do?")).toHaveValue(
        /Explore .*rolled/,
      );
      await d.getByText("Save checkpoint").click();
      await checkFormControls(d);
      await d.getByText(/Play a story ·/).click();
      await d.getByText("Artwork, map and links").click();
      await d.getByText("Music, ambience and narration").click();
      await checkFormControls(d);
      await d.getByLabel("Narration or dialogue").fill("Follow the lanterns");
      await checkFormControls(d);
      await d.getByRole("button", { name: "Present", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Forest trail" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await d.getByText(/Scene Builder and world/).click();
      await d.getByText("Project files and activity").click();
      await checkFormControls(d);
      await d.getByText("New note").click();
      await checkFormControls(d);
      await d.getByLabel("Markdown", { exact: true }).focus();
      await checkFormControls(d);
      await d.getByLabel("Note title").fill("Floor plan");
      await d.getByLabel("Markdown", { exact: true }).fill("# Hallway");
      await d.getByText("Preview note").click();
      await expect(d.getByRole("heading", { name: "Hallway" })).toBeVisible();
      await d.getByText("Save note").click();
      await expect(d.getByText("Floor plan")).toBeVisible();
      await d.getByLabel("Search project").fill("absent");
      await expect(d.getByText("Floor plan")).toHaveCount(0);
      await d.getByLabel("Search project").clear();
      await expect(d.getByText("North shore")).toBeVisible();
      await expect(d.getByText("guide.md")).toBeVisible();
      await d.getByText(/Creative board ·/).click();
      await d.getByText("Add to board").click();
      await d.getByText("Notes · North shore").click();
      await expect(d.getByText("Creative board · 1")).toBeVisible();
      await d.getByText("Creative board · 1").click();
      await d
        .getByRole("button", { name: "Describe the coast", exact: true })
        .click();
      await expect(page.getByLabel("Message Ashkeeper")).toHaveValue(
        "Describe the coast",
      );
      await expect(page.getByText("Library · 1 document")).toBeVisible();
      const ask = async (text: string) => {
        const field = page.getByRole("textbox", { name: "Message Ashkeeper" });
        await field.fill(text);
        await field.press("Enter");
        await expect(page.getByText("Example reply").last()).toBeVisible();
      };
      await sidebar("Studio");
      await d.getByRole("button", { name: /^history$/i }).click();
      await expect(d.getByText(/Music · No matches/)).toBeVisible();
      await page.keyboard.press("Escape");
      await sidebar("Canvas");
      await click("History");
      await expect(page.getByText(/Maps · No matches/)).toBeVisible();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await ask("Who guards the bell?");
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).toContain("Write in Old Norse.");
      await expect(page.getByText(/Campaign .*guide.md/)).toBeVisible();
      await sidebar("Projects");
      await click("General chats");
      await expect(page.getByText("Library · 1 document")).toHaveCount(0);
      await ask("Plain question");
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).not.toContain("Old Norse");
      await sidebar("Projects");
      await click("Move chat to Ember Coast");
      await expect(page.getByText("Library · 1 document")).toBeVisible();
      await sidebar("Projects");
      await click("Edit Ember Coast");
      await expect(d.getByLabel("Canvas collection")).toHaveValue("Maps");
      await click("Delete");
      await click("Delete project");
      await expect(d).toHaveCount(0);
      if (width === 580) await click("Show sidebar");
      await expect(
        page.getByRole("navigation").getByText("Who guards the bell?"),
      ).toBeVisible();
    },
  );
}

for (const width of [1440, 580]) {
  test(
    "Personal memory scopes and deletion at " + width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() =>
        localStorage.setItem(
          "projects",
          JSON.stringify(
            ["Coast", "Forest"].map((name) => ({
              id: name,
              name,
              instructions: "",
              shelves: [],
              canvas: "",
              studio: "",
            })),
          ),
        ),
      );
      await page.reload();
      const d = page.getByRole("dialog");
      const click = async (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      const sidebar = async (name: string) => {
        if (width === 580) await click("Show sidebar");
        await click(name);
      };
      const scope = d.getByRole("combobox", { name: "Use in" });
      const field = d.getByRole("textbox", { name: "Memory" });
      const ask = async (text: string) => {
        await page.evaluate(() => localStorage.removeItem("lastRequest"));
        const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
        await input.fill(text);
        await input.press("Enter");
        await page.waitForFunction(() => !!localStorage.getItem("lastRequest"));
        return page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("lastRequest")!).messages[0]
              .content,
        );
      };
      await sidebar("Settings");
      await click("Memories");
      await d.getByText("Transfer memories").click();
      await d.getByLabel("Import memory JSON").setInputFiles({
        name: "notes.json",
        mimeType: "application/json",
        buffer: Buffer.from('[{"text":"Use local time"}]'),
      });
      await d.getByLabel("Import memory JSON").focus();
      await expect(d.getByText("Use local time")).toBeVisible();
      await checkFormControls(d);
      await d.getByText("Transfer memories").click();
      await click("New memory");
      await checkFormControls(d);
      await field.fill("I prefer metric units.");
      await d.getByLabel("Category").fill("Style");
      await checkFormControls(d);
      await checkFormControls(d);
      await d.getByLabel("Expires after").selectOption("7");
      await checkFormControls(d);
      await click("Save memory");
      await expect(d.getByText("I prefer metric units.")).toBeVisible();
      await scope.selectOption("Coast");
      await click("New memory");
      await field.fill("Ships use wind power.");
      await page.screenshot({
        path: info.outputPath("memory-" + width + ".png"),
      });
      await click("Save memory");
      await click("Edit memory 1");
      await field.fill("Ships use solar power.");
      await click("Save changes");
      await expect(d.getByText("Ships use solar power.")).toBeVisible();
      await click("Close");
      await page.reload();
      const general = await ask("Units?");
      expect(general).toContain("metric units");
      expect(general).not.toContain("solar power");
      await click("Save as memory");
      await expect(field).toHaveValue("Units?");
      await click("Cancel");
      await click("Close");
      await sidebar("Projects");
      await click("Coast");
      const coast = await ask("Transport?");
      expect(coast).toContain("metric units");
      expect(coast).toContain("solar power");
      expect(coast).not.toContain("wind power");
      await sidebar("Projects");
      await click("Forest");
      expect(await ask("Vehicles?")).not.toContain("solar power");
      await sidebar("Settings");
      await click("Memories");
      await scope.selectOption("Coast");
      await click("Delete memory 1");
      await click("Delete memory");
      await expect(d.getByText(/No memories here/)).toBeVisible();
      await scope.selectOption("");
      await click("Delete memory 1");
      await click("Delete memory");
      await expect(d.getByText(/No memories here/)).toBeVisible();
      await click("Close");
      await sidebar("Projects");
      await click("Coast");
      const after = await ask("What is left?");
      expect(after).not.toContain("metric units");
      expect(after).not.toContain("solar power");
    },
  );
}

for (const width of [1440, 580]) {
  test(
    "Settings, offline handbook and conversation at " + width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      const click = async (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      const settings = async () => {
        if (width === 580) await click("Show sidebar");
        await click("Settings");
      };
      const d = page.getByRole("dialog");
      await settings();
      await page.screenshot({
        path: info.outputPath("settings-" + width + ".png"),
      });
      await click("Ashkeeper guide");
      await checkFormControls(d);
      await d.getByLabel("Find in guide").fill("Whisper");
      await checkFormControls(d);
      await expect(
        d.getByText("Voice conversation and dictation"),
      ).toBeVisible();
      await click("Close");
      await settings();
      await click("Voice");
      await click("Dictation language");
      await d.getByLabel("Search languages").fill("Serb");
      await checkFormControls(d);
      await click("Serbian");
      const pick = async (name: string) => {
        await click("Offline voice");
        const search = d.getByLabel("Search voices");
        await search.fill(name);
        await checkFormControls(d);
        await search.press("Enter");
      };
      await click("Offline voice");
      await d.getByLabel("Filter by language").selectOption("Italian");
      await expect(d.getByRole("button", { name: /^Alice / })).toBeVisible();
      await expect(d.getByRole("button", { name: /^Daniel / })).toHaveCount(0);
      await d.getByLabel("Filter by language").selectOption("English");
      await d.getByLabel("Search voices").focus();
      await expect(d.getByRole("button", { name: /^Emma / })).toBeInViewport();
      await checkFormControls(d);
      await page.screenshot({
        path: info.outputPath("voices-" + width + ".png"),
      });
      await d.getByLabel("Search voices").fill("Michael");
      await d.getByLabel("Search voices").press("Enter");
      await click("Get Emma and Michael · 350 MB");
      for (const name of ["Michael", "Emma"]) {
        await expect(
          d.getByRole("button", { name: "Preview voice" }),
        ).toBeVisible();
        await pick(name);
        await click("Preview voice");
        await expect
          .poll(() => page.evaluate(() => localStorage.getItem("previewVoice")))
          .toBe("kokoro:" + name);
        await click("Stop preview");
      }
      await pick("Daniel");
      await checkFormControls(d);
      await click("Close");
      await page.evaluate(() =>
        localStorage.setItem("utterance", "tell me a story"),
      );
      await click("Voice chat");
      await click("Start conversation");
      await expect(d.getByText("Speaking…")).toBeVisible();
      await expect(d.getByText("tell me a story")).toBeVisible();
      await page.screenshot({
        path: info.outputPath("talk-" + width + ".png"),
      });
      await click("Interrupt");
      await expect(d.getByText("Listening…")).toBeVisible();
      await click("Send now");
      await expect(d.getByText("Speaking…")).toBeVisible();
      const request = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("lastRequest")!),
      );
      expect(request.messages.at(-1).content).toContain("test sentence");
      expect(request.messages[1].content).toContain("tell me a story");
      await page.keyboard.press("Escape");
      await expect(d).toHaveCount(0);
      await expect(page.getByText("Example reply")).toHaveCount(2);
      await page.evaluate(() => {
        localStorage.setItem("utterance", "tell me another story");
        localStorage.setItem("talkOver", "wait, make it shorter");
      });
      await click("Voice chat");
      await d.getByLabel("Talk over replies").check();
      await click("Start conversation");
      await expect(d.getByText("wait, make it shorter")).toBeVisible();
      await expect(d.getByText("Speaking · Mic on")).toBeVisible();
      await click("Interrupt");
      await expect(d.getByText("Listening…")).toBeVisible();
      await click("End");
      await expect(d).toHaveCount(0);
    },
  );
}

for (const width of [580, 1440]) {
  test("Fireside voice conversation at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("test-fireside", "1");
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("chat.view");
      localStorage.removeItem("creation.mode");
      localStorage.setItem("utterance", "tell me a story");
    });
    await page.reload();
    const open = page.getByRole("button", { name: "Voice chat", exact: true });
    const tray = page.getByRole("region", { name: "Voice chat" });
    const keeper = page.locator(".camp-keeper");
    const composer = page.getByLabel("Message Ashkeeper");
    await open.click();
    await expect(tray).toBeInViewport();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(composer).toBeHidden();
    const overlap = tray.getByLabel("Talk over replies");
    await expect(overlap).not.toBeChecked();
    await checkFormControls(tray, true);
    await overlap.focus();
    await checkFormControls(tray, true);
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("utterance")))
      .toBe("tell me a story");
    await tray.getByRole("button", { name: "Close voice chat" }).click();
    await expect(composer).toBeFocused();
    await open.click();
    await tray.getByRole("button", { name: "Start conversation" }).click();
    await expect(tray.getByText("Speaking…")).toBeVisible();
    await expect(keeper).toHaveAttribute("data-activity", "speak");
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeInViewport();
    await page.screenshot({
      path: info.outputPath("camp-voice-" + width + ".png"),
    });
    await tray.getByRole("button", { name: "Interrupt" }).click();
    await expect(tray.getByText("Listening…")).toBeVisible();
    await expect(keeper).toHaveAttribute("data-activity", "listen");
    await page.keyboard.press("Escape");
    await expect(tray).toHaveCount(0);
    await expect(composer).toBeFocused();
    await expect(keeper).toHaveAttribute("data-activity", "rest");
    await expect(
      page
        .locator("main")
        .getByText("tell me a story", { exact: true })
        .first(),
    ).toBeVisible();
  });
}

for (const width of [580, 1440]) {
  test(
    "Fireside spoken creation and follow-up at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        sessionStorage.setItem("test-fireside", "1");
        sessionStorage.setItem("useDefaults", "yes");
        localStorage.removeItem("chat.view");
        localStorage.removeItem("creation.mode");
        localStorage.setItem("art", '["dreamshaper"]');
        localStorage.setItem("utterance", "Top down house");
      });
      await page.reload();
      const open = page.getByRole("button", {
        name: "Voice chat",
        exact: true,
      });
      const tray = page.getByRole("region", { name: "Voice chat" });
      const start = tray.getByRole("button", { name: "Start conversation" });
      await open.click();
      await start.click();
      await expect(tray).toBeHidden();
      await expect(
        page.getByRole("img", { name: /Top down house/ }),
      ).toBeVisible();
      await expect(page.getByLabel("Message Ashkeeper")).toHaveValue("");
      await page.evaluate(() => {
        localStorage.setItem("utterance", "Make something");
        localStorage.setItem("talkOver", "Use your best judgment");
      });
      await open.click();
      await tray.getByLabel("Talk over replies").check();
      await start.click();
      await expect
        .poll(() => page.evaluate(() => localStorage.getItem("spokenChunk")))
        .toBe("Which medium?");
      await expect(
        page.getByText("Draw on map", { exact: true }),
      ).toBeVisible();
      await expect(tray).toBeHidden();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    },
  );
}
for (const width of [580, 1440]) {
  test(
    "Fireside opt-in voice resumes only after a saved creation at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        sessionStorage.setItem("test-fireside", "1");
        sessionStorage.setItem("useDefaults", "yes");
        localStorage.removeItem("chat.view");
        localStorage.removeItem("creation.mode");
        localStorage.setItem("art", '["dreamshaper"]');
        localStorage.setItem("utterance", "Top down house");
      });
      await page.reload();
      const open = page.getByRole("button", {
        name: "Voice chat",
        exact: true,
      });
      const tray = page.getByRole("region", { name: "Voice chat" });
      const start = tray.getByRole("button", { name: "Start conversation" });
      const opt = tray.getByLabel("Listen after creations");
      await open.click();
      await expect(opt).not.toBeChecked();
      await checkFormControls(tray, true);
      await opt.focus();
      await checkFormControls(tray, true);
      await opt.check();
      await start.click();
      await expect(
        page.getByRole("img", { name: /Top down house/ }),
      ).toBeVisible();
      await expect(tray.getByText("Listening…")).toBeVisible();
      await tray.getByRole("button", { name: "End", exact: true }).click();
      await expect(tray).not.toBeVisible();
      await page.evaluate(() => {
        localStorage.setItem("waitRender", "yes");
        localStorage.setItem("utterance", "Top down house");
      });
      await open.click();
      await expect(opt).not.toBeChecked();
      await opt.check();
      await start.click();
      await expect(page.getByAltText("Live image draft")).toBeVisible();
      await expect(tray.getByText(/Mic off/)).toBeVisible();
      await page.screenshot({ path: info.outputPath("voice-hold.png") });
      if (width === 580) {
        await page.evaluate(() => window.dispatchEvent(new Event("blur")));
        await expect(tray).toBeHidden();
        await expect(page.getByAltText("Live image draft")).toBeVisible();
      }
      await page.getByRole("button", { name: "Stop generation" }).click();
      await expect(tray).toBeHidden();
      await expect(page.getByText("Retry remaining")).toBeVisible();
    },
  );
}
test("Fireside voice stays off after a failed save", async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("chat.view");
    localStorage.removeItem("creation.mode");
    localStorage.setItem("art", '["dreamshaper"]');
    localStorage.setItem("utterance", "Top down house");
    localStorage.setItem("saveFailure", "1");
  });
  await page.reload();
  await page.getByRole("button", { name: "Voice chat", exact: true }).click();
  await page.getByLabel("Listen after creations").check();
  await page.getByRole("button", { name: "Start conversation" }).click();
  await expect(page.getByText("Retry save")).toBeVisible();
  await expect(page.getByRole("region", { name: "Voice chat" })).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      JSON.parse(sessionStorage.getItem("ipc")!).filter(
        (x: string) => x === "dictate",
      ),
    ),
  ).toHaveLength(1);
});

test("Fireside leaving voice chat cancels a late tool plan", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("useDefaults", "yes");
    sessionStorage.setItem("delayVoiceTool", "yes");
    localStorage.removeItem("chat.view");
    localStorage.removeItem("creation.mode");
    localStorage.setItem(
      "utterance",
      "Generate a cave corridor with a T-junction",
    );
  });
  await page.reload();
  await page.getByRole("button", { name: "Voice chat", exact: true }).click();
  await page.getByRole("button", { name: "Start conversation" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("routingVoice")))
    .toBe("yes");
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.evaluate(() => {
    sessionStorage.removeItem("delayVoiceTool");
    window.dispatchEvent(new Event("releaseVoiceRoute"));
  });
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Hi again");
  await input.press("Enter");
  await expect(page.getByText("Example reply", { exact: true })).toBeVisible();
  await expect(page.locator("[data-map-scroll]")).toHaveCount(0);
});

test("Voice replay stays in the active session and never resends a chat turn", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("utterance", "Tell me about fireflies.");
    sessionStorage.setItem("replayNext", "yes");
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Voice chat").click();
  await button("Start conversation").click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem("ipc")!).filter(
            (v: string) => v === "speak",
          ).length,
      ),
    )
    .toBe(2);
  await expect(
    page.getByRole("dialog").getByText("Repeat that."),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      JSON.parse(sessionStorage.getItem("ipc")!).filter(
        (v: string) => v === "reply",
      ),
    ),
  ).toHaveLength(1);
  await button("End").click();
  await expect(page.getByText("Example reply", { exact: true })).toHaveCount(1);
});

for (const width of [580, 1440])
  test(
    "Story branches restore party state after map travel at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        localStorage.setItem("project", "coast");
        localStorage.setItem(
          "projects",
          JSON.stringify([
            {
              id: "coast",
              name: "Coast",
              shelves: [],
              studio: "",
              canvas: "",
              instructions: "",
            },
          ]),
        );
        const map = {
          id: "isle",
          name: "Island",
          type: "Map",
          description: "An island",
          detail: "",
          links: [],
          pins: [
            { target: "bay", x: 1, y: 2 },
            { target: "cave", x: 12, y: 12 },
          ],
          fog: [11],
          cues: [],
        };
        localStorage.setItem(
          "work.coast.world",
          JSON.stringify({
            value: [
              map,
              { ...map, name: "Bay", id: "bay", pins: [] },
              { ...map, name: "Cave", id: "cave", pins: [] },
            ],
          }),
        );
      });
      await page.reload();
      await page.getByTitle("Project workspace").click();
      const d = page.getByRole("dialog");
      await d.getByText(/Scene Builder and world/).click();
      await d.getByText("Check names and links").click();
      await expect(d.getByText(/No broken links/)).toBeVisible();
      await d.getByText(/Play a story ·/).click();
      const inventory = d.getByRole("textbox", { name: /^inventory$/i });
      await inventory.fill("Compass");
      await expect(d.getByText("Visit Cave")).toHaveCount(0);
      await d.getByText("Visit Bay").click();
      await expect(d.getByText("Return to Island")).toBeVisible();
      await inventory.fill("Gold");
      await d.getByText("Branch before this turn").click();
      await expect(inventory).toHaveValue("Compass");
      await expect(d.getByText("Visit Bay")).toBeVisible();
      await page.evaluate(() => localStorage.setItem("slowSpeech", "yes"));
      await d.getByLabel("What do you do?").fill("Wait");
      await d.getByText("Take turn", { exact: true }).click();
      await d.getByRole("button", { name: "Stop narration" }).click();
      await page.evaluate(() => window.dispatchEvent(new Event("finishReply")));
      await expect(d.getByText(/Narration stopped/)).toBeVisible();
      await expect(d.getByLabel("What do you do?")).toHaveValue("Wait");
      await expect(d.getByText(/Play a story · 0 turns/)).toBeVisible();
    },
  );

test("voice starts before the reply finishes", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("slowSpeech", "yes");
    localStorage.setItem("utterance", "tell me something");
  });
  await page.getByRole("button", { name: "Voice chat", exact: true }).click();
  await page.getByRole("button", { name: "Start conversation" }).click();
  const d = page.getByRole("dialog");
  await expect(d.getByText("Speaking…")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("spokenChunk")))
    .toBe("First sentence.");
  await expect(d.getByText("First sentence. Next")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("finishReply")));
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("spokenChunk")))
    .toBe("Next sentence!");
  await page.keyboard.press("Escape");
});

for (const width of [580, 1440]) {
  test("starter setup at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("firstRun", "yes");
      localStorage.removeItem("setup.complete");
      localStorage.setItem("testLibrary", "[]");
    });
    await page.reload();
    const d = page.getByRole("dialog");
    await expect(d.getByText("Apple M1")).toBeVisible();
    await expect(d.getByText("Qwen 3.5 2B")).toBeVisible();
    await checkFormControlsForSetup(d);
    await d.getByRole("button", { name: "Study", exact: true }).click();
    await expect(d.getByLabel("Understand pictures")).toBeChecked();
    await d.getByRole("button", { name: "Just chat", exact: true }).click();
    await expect(d.getByLabel("Understand pictures")).not.toBeChecked();
    await d.getByLabel("Code and debug").check();
    await expect(d.getByText("Qwen 3.5 4B")).toBeVisible();
    await d.getByLabel("Understand pictures").check();
    await d.getByLabel("Talk hands-free").check();
    await expect(d.getByText("Vision for 2B")).toBeVisible();
    await page.screenshot({ path: info.outputPath("setup-" + width + ".png") });
    await d.getByRole("button", { name: "Skip setup" }).click();
    await page.reload();
    await expect(page.getByRole("main")).toBeVisible();
    await expect(d).toHaveCount(0);
    if (width === 580)
      await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: "Settings" }).click();
    await d.getByRole("button", { name: "Setup", exact: true }).click();
    await d.getByLabel("Understand pictures").check();
    await page.evaluate(() => localStorage.setItem("downloadFail", "1"));
    await d.getByRole("button", { name: /^Download ·/ }).click();
    await expect(d.getByRole("alert")).toContainText("interrupted");
    await page.evaluate(() => localStorage.removeItem("downloadFail"));
    await d.getByRole("button", { name: /^Retry/ }).click();
    await expect(d.getByText("Ready to use")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("adapter"))).toBe(
      "yes",
    );
    await d.getByRole("button", { name: "Open Ashkeeper" }).click();
    await expect(d).toHaveCount(0);
  });
}
async function checkFormControlsForSetup(d: Locator) {
  const choices = d.getByRole("checkbox");
  await expect(choices).toHaveCount(8);
  await choices.first().focus();
  expect(
    await d.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
}
for (const width of [580, 1440]) {
  test("offline readiness at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => localStorage.setItem("needsMusic", "yes"));
    await page.getByRole("button", { name: "Settings" }).click();
    const d = page.getByRole("dialog");
    await d.getByRole("button", { name: "Offline readiness" }).click();
    const image = d.getByLabel("Image understanding");
    await expect(image).toBeVisible();
    await expect(d.getByText("Needs Vision", { exact: false })).toBeVisible();
    await expect(image).not.toBeChecked();
    await expect(d.getByText("All missing files")).toBeVisible();
    const features = d.locator("fieldset");
    await expect(features.getByRole("img", { name: "Missing" })).toHaveCount(
      await features.getByRole("checkbox").count(),
    );
    const chat = features
      .locator("details")
      .filter({ hasText: "Chat, code and text files" });
    await expect(chat.getByRole("img", { name: "Installed" })).toBeVisible();
    await chat.locator("summary").click();
    await expect(chat.locator("p")).toBeVisible();
    await chat.locator("summary").click();
    await image.focus();
    await image.check();
    await expect(d.getByText("Selected downloads")).toBeVisible();
    expect(
      await d.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: info.outputPath("offline-" + width + ".png"),
    });
    await d.getByRole("button", { name: /^Download · 669 MB/ }).click();
    await expect(
      d.getByText("Your selected features are ready offline."),
    ).toBeVisible();
    await expect(image).toHaveCount(0);
    await expect(d.getByLabel("Studio music")).toBeVisible();
    await page.evaluate(() => localStorage.removeItem("adapter"));
    await d.getByRole("button", { name: "Check again" }).click();
    await expect(image).toBeVisible();
    await expect(image).not.toBeChecked();
    const calls: string[] = await page.evaluate(() =>
      JSON.parse(sessionStorage.getItem("ipc")!),
    );
    expect(calls.filter((c) => c === "install_vision")).toHaveLength(1);
    expect(calls).not.toContain("download");
    expect(calls).not.toContain("studio_install");
  });
}
for (const width of [580, 1440]) {
  test("local diagnostics at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      localStorage.setItem("art", '["turbo"]');
      localStorage.setItem("diagnostic", "yes");
      localStorage.setItem("denyMic", "yes");
    });
    await page.getByRole("button", { name: "Settings" }).click();
    const d = page.getByRole("dialog");
    const click = (name: string) =>
      d.getByRole("button", { name, exact: true }).click();
    await click("Offline readiness");
    await click("Test all");
    await expect(d.getByText("Sample number missed.")).toBeVisible();
    const row = (name: string) => d.getByRole("group", { name, exact: true });
    const status = (name: string, state: string) =>
      row(name).getByRole("img", { name: state }).locator("svg");
    await expect(status("Text recognition", "Failed")).toBeVisible();
    await expect(status("Canvas", "Passed")).toBeVisible();
    await expect(status("Studio effects", "Passed")).toBeVisible();
    await expect(status("Image understanding", "Skipped")).toBeVisible();
    const canvas = row("Canvas").locator("button[aria-expanded]");
    await expect(row("Canvas")).not.toContainText("Rendered a test image.");
    await canvas.focus();
    await canvas.press("Enter");
    await expect(row("Canvas")).toContainText("Rendered a test image.");
    await canvas.press("Space");
    await expect(canvas).toHaveAttribute("aria-expanded", "false");
    await row("Image understanding").locator("button[aria-expanded]").click();
    await expect(row("Image understanding")).toContainText("Needs Vision");
    await row("Image understanding").locator("button[aria-expanded]").click();
    const calls = () =>
      page.evaluate(
        () => JSON.parse(sessionStorage.getItem("ipc")!) as string[],
      );
    expect((await calls()).filter((c) => c === "offline_example")).toHaveLength(
      7,
    );
    expect(await calls()).not.toContain("offline_mic");
    expect(await calls()).not.toContain("speak");
    await click("Test microphone");
    await expect(d.getByText(/Microphone access · Blocked/)).toBeVisible();
    await page.evaluate(() => localStorage.removeItem("denyMic"));
    await click("Test microphone");
    await expect(status("Microphone", "Passed")).toBeVisible();
    expect(await calls()).not.toContain("speak");
    await click("Test hands-free chat");
    await expect(d.getByText(/Did you hear “The answer is four/)).toBeVisible();
    await click("Yes, I heard it");
    await expect(status("Hands-free chat", "Passed")).toBeVisible();
    expect(
      await d.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: info.outputPath("offline-" + width + ".png"),
    });
    await click("Test voice playback");
    await click("No sound");
    await expect(
      d.getByText("Check the volume and audio device."),
    ).toBeVisible();
    await click("Back to downloads");
    await expect(d.getByRole("button", { name: "Test all" })).toBeVisible();
    for (const cmd of [
      "save_chat",
      "studio_render",
      "render_image",
      "download",
      "install_vision",
    ])
      expect(await calls()).not.toContain(cmd);
  });
}

for (const width of [580, 1440]) {
  test("saved checks at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    const d = page.getByRole("dialog");
    const click = (name: string) =>
      d.getByRole("button", { name, exact: true }).click();
    const open = async () => {
      const show = page.getByRole("button", { name: "Show sidebar" });
      await expect(page.getByRole("main")).toBeVisible();
      if (await show.isVisible()) await show.click();
      await page.getByRole("button", { name: "Settings" }).click();
      await click("Offline readiness");
      await click("Tests & results");
    };
    const stamp = (name: string) =>
      d
        .getByRole("group", { name, exact: true })
        .locator("time")
        .getAttribute("datetime");
    const runs = () =>
      page.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem("ipc")!).filter(
            (v: string) => v === "offline_example",
          ).length,
      );
    await open();
    await expect(
      d.getByRole("group").getByRole("img", { name: "Untested" }),
    ).toHaveCount(9);
    expect(await runs()).toBe(0);
    await click("Test chat");
    await click("Test text recognition");
    await expect(d.getByText("Sample number missed.")).toBeVisible();
    await expect(
      d
        .getByRole("group", { name: "Chat", exact: true })
        .getByTitle("Retest chat")
        .locator("svg"),
    ).toBeVisible();
    const chat = await stamp("Chat"),
      ocr = await stamp("Text recognition");
    expect(await runs()).toBe(2);
    await page.reload();
    await open();
    await expect(d.getByText("Sample number missed.")).toBeVisible();
    expect(await stamp("Chat")).toBe(chat);
    expect(await stamp("Text recognition")).toBe(ocr);
    expect(await runs()).toBe(2);
    await click("Test chat");
    await expect.poll(() => stamp("Chat")).not.toBe(chat);
    expect(await stamp("Text recognition")).toBe(ocr);
    expect(await runs()).toBe(3);
    await page.screenshot({
      path: info.outputPath("offline-" + width + ".png"),
    });
    await page.evaluate(() => localStorage.setItem("model", "other"));
    await page.reload();
    await open();
    await expect(
      d.getByRole("group", { name: "Chat", exact: true }),
    ).toContainText("Setup changed");
    expect(await stamp("Text recognition")).toBe(ocr);
    expect(await runs()).toBe(3);
  });
}

for (const width of [580, 1440]) {
  test("unified model storage at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      localStorage.setItem("ink", "yes");
      localStorage.setItem("oak", "yes");
    });
    await page.reload();
    if (width === 580)
      await page.getByRole("button", { name: "Show sidebar" }).click();
    const click = async (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Settings");
    await click("Model library");
    const d = page.getByRole("dialog", { name: "Model library" });
    await expect(
      d.getByText("786 MB shared by Studio models", { exact: false }),
    ).toBeVisible();
    await expect(d.getByText("8.83 GB on disk")).toBeVisible();
    await expect(d.getByRole("button", { name: "Remove Ink" })).toBeVisible();
    await expect(d.getByRole("button", { name: "Remove Oak" })).toBeVisible();
    await expect(
      d.getByRole("button", { name: "Remove Whisper Base" }),
    ).toBeVisible();
    await expect(
      d.getByRole("button", { name: "Remove Qwen3 Embedding 0.6B" }),
    ).toBeVisible();
    await click("Download Vision for Qwen 3.5 2B");
    await click("Download Kokoro");
    await expect(
      d.getByRole("button", { name: "Remove Kokoro" }),
    ).toBeVisible();
    await d
      .getByRole("button", { name: "Remove Small-Music" })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath("storage-" + width + ".png"),
    });
    expect(
      await d.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await click("Remove Small-Music");
    await click("Cancel");
    await click("Remove Small-Music");
    await click("Remove");
    await expect(
      d.getByRole("button", { name: "Remove Small-SFX" }),
    ).toBeVisible();
    await click("Download Small-Music");
    await expect(
      d.getByRole("button", { name: "Remove Small-Music" }),
    ).toBeVisible();
    await click("Remove Vision for Qwen 3.5 2B");
    await click("Remove");
    await expect(
      d.getByRole("button", { name: "Download Vision for Qwen 3.5 2B" }),
    ).toBeVisible();
    await click("Browse LoRAs");
    await page.getByLabel("Model family").selectOption("SDXL");
  });
}

for (const width of [580, 1440]) {
  test(
    "model filters and global size order at " + width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        localStorage.setItem("ink", "yes");
        localStorage.setItem("oak", "yes");
      });
      await page.reload();
      const click = async (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      if (width === 580) await click("Show sidebar");
      await click("Settings");
      await click("Model library");
      const d = page.getByRole("dialog", { name: "Model library" });
      await expect(d.getByText("8.83 GB on disk")).toBeVisible();
      if (width === 580) await click("Filters");
      await checkFormControls(d);
      const search = d.getByRole("searchbox", { name: "Search models" });
      const status = d.getByLabel("Model status");
      const type = d.getByLabel("Model type");
      const sort = d.getByLabel("Sort models");
      for (const field of [search, status, type, sort]) {
        await field.focus();
        await checkFormControls(d);
      }
      const rows = d
        .getByRole("list", { name: "Matching models" })
        .getByRole("listitem");
      await sort.selectOption("large");
      await expect(rows.first()).toContainText("Qwen 3.5 4B");
      await expect(rows.nth(1)).toContainText("Oak");
      await expect(rows.last()).toContainText("Ink");
      await status.selectOption("Installed");
      await expect(rows.first()).toContainText("Oak");
      await expect(rows.nth(1)).toContainText("Other");
      await sort.selectOption("small");
      await expect(rows.first()).toContainText("Ink");
      await expect(rows.nth(1)).toContainText("Whisper Base");
      await page.screenshot({
        path: info.outputPath("filters-" + width + ".png"),
      });
      await type.selectOption("Studio");
      await expect(rows).toHaveCount(2);
      await search.fill("  EFFects   stable ");
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Small-SFX");
      await status.selectOption("Missing");
      await expect(d.getByText("No matching models")).toBeVisible();
      await click("Reset");
      await expect(search).toHaveValue("");
      await expect(
        d.getByRole("list", { name: "Quick downloads" }),
      ).toBeVisible();
      await sort.selectOption("name");
      await expect(rows.first()).toContainText("DreamShaper");
      await type.selectOption("LoRAs");
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Ink");
      await click("Reset");
      await search.fill("Emma");
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Kokoro");
      await search.fill("");
      await type.selectOption("Vision");
      await status.selectOption("Missing");
      await click("Download Vision for Qwen 3.5 2B");
      await expect(rows).toHaveCount(0);
      await status.selectOption("Installed");
      await expect(rows).toHaveCount(1);
      await expect(
        rows
          .first()
          .getByRole("button", { name: "Remove Vision for Qwen 3.5 2B" }),
      ).toBeVisible();
      expect(
        await page.evaluate(() => JSON.parse(sessionStorage.getItem("ipc")!)),
      ).not.toContain("hub_search");
    },
  );
}

for (const width of [580, 1440]) {
  test(
    "model batch downloads and removals at " + width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      const click = async (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      if (width === 580) await click("Show sidebar");
      await click("Settings");
      await click("Model library");
      await click("Select models");
      const d = page.getByRole("dialog", { name: "Select models" });
      const search = d.getByRole("searchbox");
      if (width === 580) await click("Filters");
      await checkFormControls(d);
      await search.focus();
      await checkFormControls(d);
      await search.fill("vision");
      await click("Select all shown");
      await search.fill("Emma");
      await click("Select all shown");
      await expect(
        d.getByText(/2 selected · 1.04 GB to download/),
      ).toBeVisible();
      await expect(d.getByText(/Allow 2.54 GB/)).toBeVisible();
      await search.fill("");
      await page.screenshot({
        path: info.outputPath("batch-" + width + ".png"),
      });
      await click("Review");
      await expect(
        page.getByText("Kokoro", { exact: false }).first(),
      ).toBeVisible();
      await click("Download 2 models");
      await expect(page.getByText("2 of 2 models downloaded")).toBeVisible();
      await click("Done");
      await click("Select models");
      await click("Remove");
      await page.getByRole("checkbox", { name: "Other · Chat" }).check();
      await expect(d.getByText(/Free up about 0 MB/)).toBeVisible();
      await click("Clear");
      await page
        .getByRole("checkbox", { name: "Small-Music · Studio" })
        .check();
      await expect(d.getByText(/Free up about 0.92 GB/)).toBeVisible();
      await page.getByRole("checkbox", { name: "Small-SFX · Studio" }).check();
      await expect(d.getByText(/Free up about 2.62 GB/)).toBeVisible();
      await click("Review");
      await click("Back");
      await click("Clear");
      await search.fill("Kokoro");
      await click("Select all shown");
      await search.fill("vision");
      await click("Select all shown");
      await click("Review");
      const calls = () =>
        page.evaluate(
          () => JSON.parse(sessionStorage.getItem("ipc")!) as string[],
        );
      expect(await calls()).not.toContain("remove_model");
      await page.screenshot({
        path: info.outputPath("review-" + width + ".png"),
      });
      await click("Remove 2 models");
      await expect(page.getByText("2 of 2 models removed")).toBeVisible();
      await click("Done");
      expect((await calls()).filter((c) => c === "remove_model")).toHaveLength(
        2,
      );
      await expect(
        page.getByRole("button", { name: "Download Kokoro" }),
      ).toBeVisible();
    },
  );
}
test("model batch blocks insufficient space and preserves completed downloads on failure", async ({
  page,
}) => {
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.evaluate(() => localStorage.setItem("lowSpace", "yes"));
  await click("Settings");
  await click("Model library");
  await click("Select models");
  await click("Select all shown");
  await expect(page.getByText(/Not enough free space/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Review" })).toBeDisabled();
  await page.evaluate(() => {
    localStorage.removeItem("lowSpace");
    localStorage.setItem("voiceFail", "yes");
  });
  await page.reload();
  await click("Settings");
  await click("Model library");
  await click("Select models");
  await page.getByRole("checkbox", { name: /Vision/ }).check();
  await page.getByRole("checkbox", { name: /Kokoro/ }).check();
  await click("Review");
  await click("Download 2 models");
  await expect(page.getByText("1 of 2 models downloaded")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("Voice download failed");
  await click("Done");
  await expect(
    page.getByRole("button", { name: /Remove Vision/ }),
  ).toBeVisible();
});
test("model batch stops before the next item", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("pauseDownload", "yes"));
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Settings");
  await click("Model library");
  await click("Select models");
  await page.getByRole("checkbox", { name: /Qwen.*Chat/ }).check();
  await page.getByRole("checkbox", { name: /SD-Turbo/ }).check();
  await click("Review");
  await click("Download 2 models");
  await expect(page.getByRole("status")).toContainText("Qwen");
  await click("Stop after current item");
  await page.evaluate(() => window.dispatchEvent(new Event("finish-download")));
  await expect(
    page.getByText("1 of 2 models downloaded · Stopped"),
  ).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(sessionStorage.getItem("ipc")!)),
  ).not.toContain("download_image_model");
});

for (const width of [580, 1440]) {
  test("download queue across panels at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => {
      localStorage.setItem("queueTest", "yes");
      localStorage.setItem("pauseDownload", "yes");
      localStorage.setItem("testLibrary", "[]");
    });
    await page.reload();
    const click = async (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    if (width === 580) await click("Show sidebar");
    await click("Settings");
    await click("Model library");
    await click("Select models");
    for (const name of [/Qwen.*2B.*Chat/, /Qwen.*4B/, /SD-Turbo/])
      await page.getByRole("checkbox", { name }).check();
    await click("Review");
    await click("Download 3 models");
    await click("Run in background");
    await page.keyboard.press("Escape");
    await page
      .getByRole("textbox", { name: "Message Ashkeeper" })
      .fill("An unsent draft");
    await click("Downloads");
    const d = page.getByRole("dialog", { name: "Downloads" });
    await expect(d.getByText(/MB\/s.*left/)).toBeVisible();
    await expect(d.getByText("Queued")).toHaveCount(2);
    await click("Pause Qwen 3.5 4B · Chat");
    await page.screenshot({ path: info.outputPath("queue-" + width + ".png") });
    await click("Cancel SD-Turbo · Images");
    await click("Pause Qwen 3.5 2B · Chat");
    await expect(d.getByText("Paused", { exact: true })).toHaveCount(2);
    await click("Resume Qwen 3.5 2B · Chat");
    await click("Cancel Qwen 3.5 4B · Chat");
    await page.evaluate(() =>
      window.dispatchEvent(new Event("finish-download")),
    );
    await expect(d.getByText("Complete", { exact: true })).toBeVisible();
    await expect(d.getByText("Cancelled")).toHaveCount(2);
    await click("Clear finished");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("textbox", { name: "Message Ashkeeper" }),
    ).toHaveValue("An unsent draft");
    const calls: string[] = await page.evaluate(() =>
      JSON.parse(sessionStorage.getItem("ipc")!),
    );
    expect(calls.filter((c) => c === "download")).toHaveLength(1);
    expect(calls).not.toContain("download_image_model");
  });
}
test("download queue skips paused transfers and cancels active ones", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("pauseDownload", "yes");
    localStorage.setItem("testLibrary", "[]");
  });
  await page.reload();
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Settings");
  await click("Model library");
  await page.getByRole("button", { name: /^Download Qwen 3.5 2B/ }).click();
  await page.getByRole("button", { name: /^Download SD-Turbo/ }).click();
  await click("Downloads");
  await click("Pause Qwen 3.5 2B");
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
  await click("Cancel Qwen 3.5 2B");
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
});

test("reopening restores the queue, respects pauses and forgets cancellations", async ({
  page,
}) => {
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.evaluate(() => {
    localStorage.setItem("testLibrary", "[]");
    localStorage.setItem("pauseDownload", "yes");
  });
  await page.reload();
  await click("Settings");
  await click("Model library");
  await click("Select models");
  for (const name of [/Qwen.*2B.*Chat/, /Qwen.*4B/, /SD-Turbo/])
    await page.getByRole("checkbox", { name }).check();
  await click("Review");
  await click("Download 3 models");
  await click("Run in background");
  await page.keyboard.press("Escape");
  await click("Downloads");
  await click("Pause Qwen 3.5 4B · Chat");
  const queue = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("ashkeeper.transfers.v1")!),
    );
  const saved = await queue();
  expect(saved).toHaveLength(3);
  expect(saved[0].bytes).toBeGreaterThan(0);
  await page.reload();
  await click("Downloads");
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await expect(page.getByText("Queued", { exact: true })).toBeVisible();
  expect(await queue()).toEqual(saved);
  await click("Cancel Qwen 3.5 4B · Chat");
  await click("Cancel SD-Turbo · Images");
  await page.evaluate(() => window.dispatchEvent(new Event("finish-download")));
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
  expect(await queue()).toEqual([]);
  await page.reload();
  await click("Downloads");
  await expect(page.getByText("No downloads this session.")).toBeVisible();
  const calls: string[] = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("ipc")!),
  );
  expect(calls.filter((c) => c === "download")).toHaveLength(2);
  expect(calls).not.toContain("download_image_model");
});

test("chat reliability streams multiple frames and saves the unpainted tail", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("previewStream", "1"));
  const field = page.getByLabel("Message Ashkeeper");
  await field.fill("Stream this answer");
  await field.press("Enter");
  const live = page.locator("[data-stream-rich]");
  await expect(live.getByText("word", { exact: true })).toBeVisible();
  await field.fill("Unsent follow-up");
  await page.evaluate(() => window.dispatchEvent(new Event("next-frame")));
  await expect(live).toContainText("Second sentence.");
  await page.evaluate(() => window.dispatchEvent(new Event("end-frame")));
  await expect(live).toHaveCount(0);
  await expect(page.getByRole("article")).toContainText(
    "Second sentence. Last.",
  );
  await expect(field).toHaveValue("Unsent follow-up");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("savedVision") ?? "null",
          )?.messages?.at(-1)?.content,
      ),
    )
    .toBe("First **word**. Second sentence. Last.");
});

test("chat reliability preserves interrupted replies and both drafts", async ({
  page,
}) => {
  const input = page.getByLabel("Message Ashkeeper");
  await page.evaluate(() => localStorage.setItem("interrupt", "1"));
  await input.fill("First question");
  await input.press("Enter");
  await expect(page.getByText("Partial response")).toBeVisible();
  await input.fill("Follow-up");
  await page.evaluate(() => window.dispatchEvent(new Event("interrupt")));
  await expect(page.getByText("Interrupted", { exact: true })).toBeVisible();
  await expect(input).toHaveValue("Follow-up");
  await page.getByText("New chat").click();
  await input.fill("Unrelated draft");
  await page.evaluate(async () => {
    window.dispatchEvent(new Event("late-token"));
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await expect(page.getByText(/late reply/)).toHaveCount(0);
  await page.getByRole("navigation").getByText("First question").click();
  await expect(input).toHaveValue("Follow-up");
  await expect(page.getByText("Partial response")).toBeVisible();
  await page.reload();
  await expect(input).toHaveValue("Unrelated draft");
});

test("chat reliability recovers failed saves after reload and reports limits", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("saveFailure", "1");
    localStorage.setItem("limited", "1");
  });
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Question to recover");
  await input.press("Enter");
  await expect(page.getByText("Reply limit reached")).toBeVisible();
  await expect(page.getByText("Retry save")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(sessionStorage.getItem("ipc")!).filter(
          (v: string) => v === "save_chat",
        ).length,
    ),
  ).toBe(2);
  await page.evaluate(() => localStorage.removeItem("saveFailure"));
  await page.reload();
  await page.getByText("Retry save").click();
  await page.getByRole("navigation").getByText("Question to recover").click();
  await expect(page.getByText("Incomplete")).toBeVisible();
});
test("Local tool awareness in ordinary chat and help", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("art", '["dreamshaper"]');
    localStorage.setItem("needsMusic", "yes");
  });
  const input = page.getByLabel("Message Ashkeeper");
  for (const [index, text] of [
    "What thinsg can you do",
    "/help",
    "what tools do you have access to",
  ].entries()) {
    await input.fill(text);
    await input.press("Enter");
    if (index) {
      const answer = page.getByRole("article").last();
      await expect(
        page.getByText("Ready to generate", { exact: true }),
      ).toHaveCount(index);
      await expect(answer).toContainText(
        "images (Canvas), sound effects, songs with vocals",
      );
      await expect(answer).toContainText("instrumental music in Settings");
      await expect(answer).toContainText("T-junctions");
    } else {
      await expect(
        page.getByText("Example reply", { exact: true }),
      ).toBeVisible();
      const messages = await page.evaluate(
        () => JSON.parse(localStorage.getItem("lastRequest")!).messages,
      );
      expect(messages[0].content).toContain(
        "Ready to generate images (Canvas), sound effects, songs with vocals",
      );
      expect(messages[0].content).toContain(
        "Setup needed for instrumental music",
      );
      expect(messages.at(-1).content).toBe(text);
    }
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("manage chats with pin, archive, undo and message search", async ({
  page,
}) => {
  const field = page.getByLabel("Message Ashkeeper");
  await field.fill("Untitled");
  await field.press("Enter");
  async function action(title: string, name: string) {
    await page.getByLabel("Options for " + title).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  }
  await action("Untitled", "Rename");
  await page.getByLabel("Chat title").fill("Campfire");
  await page.getByText("Save title").click();
  await action("Campfire", "Pin");
  await action("Campfire", "Unpin");
  await action("Campfire", "Archive");
  await expect(page.getByLabel("Options for Campfire")).toHaveCount(0);
  await page.getByLabel("Show archived chats").click();
  await action("Campfire", "Unarchive");
  await page.getByLabel("Show recent chats").click();
  await page.getByRole("searchbox").fill("example");
  await expect(
    page.getByRole("navigation").getByText("Example reply"),
  ).toBeVisible();
  await action("Campfire", "Delete");
  await page.getByRole("button", { name: "Delete chat" }).click();
  await page.getByText("Undo", { exact: true }).click();
  await page.getByRole("navigation").getByText("Campfire").click();
  await expect(page.getByRole("article")).toContainText("Example reply");
  await action("Campfire", "Delete");
  await page.getByRole("button", { name: "Delete chat" }).click();
  const dismiss = page.getByRole("button", { name: "Dismiss notification" });
  await expect(dismiss).toBeVisible();
  const notice = await dismiss.boundingBox();
  const settings = await page
    .getByRole("button", { name: "Settings", exact: true })
    .boundingBox();
  expect(notice!.y + notice!.height).toBeLessThanOrEqual(settings!.y);
  await dismiss.click();
  await expect(page.getByText("Chat deleted")).toHaveCount(0);
  await expect(page.getByLabel("Options for Campfire")).toHaveCount(0);
});

test("chat revisions branch without losing the original, continue in place and highlight code", async ({
  page,
}) => {
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Original");
  await input.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  await input.fill("Unsent follow-up");
  await page.getByLabel("Edit message").click();
  await page.getByLabel("Your message").fill("Rewritten");
  await page.getByText("Send edit").click();
  await expect(page.locator("main").getByText("Rewritten")).toBeVisible();
  await expect(input).toHaveValue("");
  await page
    .getByRole("navigation")
    .getByText("Original", { exact: true })
    .click();
  await expect(input).toHaveValue("Unsent follow-up");
  await page.evaluate(() => localStorage.setItem("sampleReply", " and more"));
  await page.getByLabel("Continue generating").click();
  await expect(page.getByRole("article")).toContainText(
    "Example reply and more",
  );
  await expect(input).toHaveValue("Unsent follow-up");
  await page.evaluate(() =>
    localStorage.setItem(
      "sampleReply",
      "\x60\x60\x60js\nconst x = 1;\n\x60\x60\x60",
    ),
  );
  await page.getByLabel("Regenerate response").click();
  await expect(page.locator(".hljs-keyword")).toHaveText("const");
  await expect(page.getByText("Copy code")).toBeVisible();
  await page.getByLabel("Branch from here").click();
  await expect(
    page.getByRole("navigation").getByText("Branch · Branch · Original"),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByText("Original", { exact: true })
    .click();
  await expect(page.getByRole("article")).toContainText(
    "Example reply and more",
  );
});
test("model controls persist by model, validate context and show reply statistics", async ({
  page,
}) => {
  const open = async () => {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByLabel("Model controls").click();
  };
  await open();
  await page.getByLabel("Context size").selectOption("2048");
  await page.getByLabel("Maximum reply tokens").fill("2000");
  await expect(page.getByText("Save settings")).toBeDisabled();
  await page.getByLabel("Context size").selectOption("8192");
  await page.getByText("Sampling and performance").click();
  await page.getByLabel("Temperature").fill("0.3");
  await page.getByLabel("CPU threads").fill("2");
  await page.getByLabel("GPU layers").fill("0");
  await page.getByLabel("Model instructions").fill("Use metric units.");
  await page.getByText("Save settings").click();
  await page.evaluate(() => localStorage.setItem("stats", "1"));
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Test settings");
  await input.press("Enter");
  await page.getByText(/20.0 tokens\/s/).click();
  await expect(page.getByText(/123 prompt tokens/)).toBeVisible();
  await expect(page.getByText("Omitted turns: 2")).toBeVisible();
  const request = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("lastRequest")!),
  );
  expect(request.settings).toMatchObject({
    temperature: 0.3,
    max_tokens: 2000,
    runtime: { threads: 2, gpu_layers: 0, context: 8192 },
  });
  expect(request.messages[0].content).toContain("Use metric units.");
  await page.getByText("Qwen 3.5 2B", { exact: true }).first().click();
  await page.getByRole("menuitem", { name: "Other", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("releasedFor")))
    .toBe("other");
  await open();
  await expect(page.getByLabel("Context size")).toHaveValue("4096");
  await expect(page.getByLabel("Model instructions")).toHaveValue("");
});
test("replace a Library document in place and keep its chat selection", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem(
      "testBooks",
      JSON.stringify([
        { id: 12, name: "guide.md", shelf: "Campaign", parts: 1 },
      ]),
    ),
  );
  await page.getByRole("button", { name: "Library", exact: true }).click();
  const d = page.getByRole("dialog");
  await d.getByRole("checkbox").check();
  const replace = d.getByLabel("Replace guide.md");
  await replace.setInputFiles({
    name: "different.md",
    mimeType: "text/plain",
    buffer: Buffer.from("other"),
  });
  await expect(d.getByRole("alert")).toContainText("same filename");
  await replace.setInputFiles({
    name: "guide.md",
    mimeType: "text/plain",
    buffer: Buffer.from("Updated notes"),
  });
  await d.getByText("Use in chat").click();
  expect(await page.evaluate(() => localStorage.getItem("replaced"))).toBe(
    "12",
  );
  await page.getByLabel("Message Ashkeeper").fill("What changed?");
  await page.getByLabel("Message Ashkeeper").press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("lastRequest")),
  ).toContain("Updated notes");
});
test("chat reliability keeps a new draft when stopped before the first token", async ({
  page,
}) => {
  const field = page.getByLabel("Message Ashkeeper");
  await page.evaluate(() => localStorage.setItem("beforeFirst", "1"));
  await field.fill("Slow question");
  await field.press("Enter");
  await expect(page.getByText("Preparing a reply…")).toBeVisible();
  await expect(
    page.locator('.hearth[data-activity="think"]').first(),
  ).toBeVisible();
  await field.fill("What about this?");
  await page.getByLabel("Stop reply").click();
  await expect(page.getByText("Unanswered question")).toBeVisible();
  await expect(field).toHaveValue("What about this?");
  await page.reload();
  await expect(field).toHaveValue("What about this?");
});
test("data ownership keeps temporary drafts and replies out of storage and exports saved chats", async ({
  page,
}) => {
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Keep me");
  await page.getByLabel("Temporary chat").click();
  await input.fill("Private question");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "Private question",
  );
  await input.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  await page.getByText("End chat").click();
  await expect(input).toHaveValue("Keep me");
  expect(
    await page.evaluate(() => sessionStorage.getItem("ipc")),
  ).not.toContain("save_chat");
  await input.press("Enter");
  await page.getByLabel("Options for Keep me").click();
  await page.getByRole("menuitem", { name: "Export chat" }).click();
  await page.getByRole("button", { name: "Markdown" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("Data and storage").click();
  await page.getByText("Save backup").click();
  await expect(page.getByText("Saved /backup.ashkeeper")).toBeVisible();
});

test("Library folder skips unchanged files", async ({ page }) => {
  await page.getByRole("button", { name: "Library", exact: true }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Collection").fill("Campaign");
  await d.getByText("Choose folder").click();
  await d.getByLabel(/Remember this folder/).check();
  await expect(d.getByLabel(/Automatically index new/)).not.toBeChecked();
  await d.getByText("Index changes").click();
  await expect(d.getByText(/0 new or changed/)).toBeVisible();
  await expect(d.getByText("Index changes")).toBeDisabled();
});
test("Office attachments share a question", async ({ page }) => {
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles([
      {
        name: "letter.docx",
        mimeType: "application/zip",
        buffer: Buffer.from(
          zipSync({
            "word/document.xml": strToU8("<root><p>Blue kettle</p></root>"),
          }),
        ),
      },
      {
        name: "items.xlsx",
        mimeType: "application/zip",
        buffer: Buffer.from(
          zipSync({
            "xl/worksheets/sheet1.xml": strToU8(
              "<sheet><row><c><v>37082</v></c></row></sheet>",
            ),
          }),
        ),
      },
    ]);
  await expect(page.getByText(/letter.docx/).first()).toBeVisible();
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Find the kettle");
  await input.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  const request = await page.evaluate(() =>
    localStorage.getItem("lastRequest"),
  );
  expect(request).toContain("Blue kettle");
  expect(request).toContain("37082");
});
for (const width of [580, 1440])
  test(
    "Canvas variations and generation controls at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => localStorage.setItem("art", '["dreamshaper"]'));
      await page.evaluate(() => localStorage.setItem("twoAdapters", "yes"));
      await page.reload();
      if (width === 580)
        await page.getByRole("button", { name: "Show sidebar" }).click();
      await page.getByRole("button", { name: "Canvas", exact: true }).click();
      const d = page.getByRole("dialog");
      await d.getByRole("button", { name: "LoRAs", exact: true }).click();
      await page.getByRole("button", { name: /Ink.*Use/ }).click();
      await d.getByText(/Generation settings ·/).click();
      await checkFormControls(d);
      for (const label of [
        "Aspect ratio",
        "Variations",
        "Steps",
        "Guidance (CFG)",
        "Negative prompt",
      ]) {
        await d
          .getByRole(
            label === "Aspect ratio" || label === "Variations"
              ? "combobox"
              : label === "Negative prompt"
                ? "textbox"
                : "spinbutton",
            { name: label, exact: true },
          )
          .focus();
        await checkFormControls(d);
      }
      await d.getByLabel("LoRA strength").fill("0.8");
      await checkFormControls(d);
      await d.getByLabel("Second LoRA").selectOption("addon-chalk");
      await checkFormControls(d);
      await d.getByLabel("Second strength").fill("0.6");
      await checkFormControls(d);
      await d.getByLabel("Aspect ratio").selectOption("portrait");
      await d.getByLabel("Variations").selectOption("3");
      await d.getByLabel("Steps", { exact: true }).fill("9");
      await d.getByLabel("Guidance (CFG)").fill("3.5");
      await d.getByLabel("Negative prompt", { exact: true }).fill("blur");
      await d.getByLabel("Prompt", { exact: true }).fill("forest");
      await d.getByLabel("Seed", { exact: true }).fill("4294967295");
      await d.getByRole("button", { name: "Generate image" }).click();
      await d.getByLabel("Show variation 1").click();
      await expect(d.getByText("Seed 4294967295")).toBeVisible();
      expect(
        await page.evaluate(() => JSON.parse(localStorage.getItem("render")!)),
      ).toMatchObject({
        seed: 1,
        community: "addon-ink",
        controls: {
          strength: 0.8,
          second: "addon-chalk",
          second_strength: 0.6,
          portrait: true,
          negative: "blur",
          steps: 9,
          guidance: 3.5,
        },
      });
    },
  );

for (const width of [580, 1440])
  test("Optional app lock at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("protected", "1");
      sessionStorage.setItem("locked", "1");
    });
    await page.reload();
    const d = page.getByRole("dialog");
    await expect(d.getByText("Unlock Ashkeeper")).toBeVisible();
    await checkFormControls(d);
    await d.getByLabel("Password").fill("example");
    await checkFormControls(d);
    await page.keyboard.press("Escape");
    await expect(d).toBeVisible();
    await d.getByText("Unlock", { exact: true }).click();
    await page.getByLabel("Message Ashkeeper").fill("protected draft test");
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem("work..private-drafts")),
      )
      .toContain("protected draft test");
    expect(
      await page.evaluate(() =>
        localStorage.getItem("ashkeeper.draft.new.general"),
      ),
    ).toBeNull();
    await expect(page.getByLabel("Message Ashkeeper")).toBeVisible();
  });

for (const width of [580, 1440])
  test("Explore sources and bookmarks at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    const input = page.getByLabel("Message Ashkeeper");
    await input.fill("a lamp");
    await input.press("Enter");
    await expect(page.getByText("Example reply")).toBeVisible();
    await page.getByLabel("Explore", { exact: true }).click();
    const d = page.getByRole("dialog");
    await checkFormControls(d);
    await d.getByLabel("Find in conversation").fill("lamp");
    await checkFormControls(d);
    await d.getByLabel("Passages per question").selectOption("6");
    await checkFormControls(d);
    await d
      .getByRole("button", { name: "Bookmark", exact: true })
      .first()
      .click();
    await expect(d.getByText("Unbookmark")).toBeVisible();
    await d.getByRole("button", { name: "Context", exact: true }).click();
    await checkFormControls(d);
    await d.getByLabel("Response style").fill("Plain");
    await d.getByText("Find and replace in a copy").click();
    await d.getByLabel("Replace with").focus();
    await checkFormControls(d);
    await d.getByText("Ask everything").click();
    await d.getByLabel("Search local sources").fill("lamp");
    await checkFormControls(d);
    await d.getByText("Search sources").click();
    await d.getByLabel(/A lantern nearby/).check();
    await d.getByText("Insert 1 into chat").click();
    await expect(input).toHaveValue(/A lantern nearby/);
  });
for (const width of [580, 1440])
  test("Canvas painted path at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => localStorage.setItem("art", '["dreamshaper"]'));
    await page.reload();
    if (width === 580)
      await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: "Canvas", exact: true }).click();
    const d = page.getByRole("dialog").last();
    await d.getByText("Generation settings ·", { exact: false }).click();
    await d.getByLabel("Aspect ratio").selectOption("custom");
    await d
      .getByRole("combobox", { name: "Width", exact: true })
      .selectOption("768");
    await checkFormControls(d);
    await d.getByLabel(/Additional prompts/).fill("a paved road");
    await checkFormControls(d);
    await d.getByText("Custom presets and exports").click();
    await d.getByLabel("Save style as").fill("Path");
    await checkFormControls(d);
    await d.getByText("Paint reference", { exact: true }).click();
    await checkFormControls(d);
    await d.getByText("Top-down map", { exact: true }).click();
    await d.getByLabel("Map terrain").focus();
    await checkFormControls(d);
    await d.getByRole("button", { name: "Create map layer" }).click();
    const preview = await d
      .locator("canvas")
      .first()
      .evaluate((el: HTMLCanvasElement) => {
        const c = el.getContext("2d")!,
          w = el.width,
          h = el.height;
        const at = (x: number, y: number) =>
          c.getImageData(x * w, y * h, 1, 1).data[0];
        return {
          center: at(0.5, 0.5),
          south: at(0.5, 0.8),
          west: at(0.1, 0.5),
          rock: at(0.15, 0.16),
          png: el.toDataURL(),
        };
      });
    expect(preview.center).toBeGreaterThan(preview.rock);
    expect(preview.south).toBeGreaterThan(preview.rock);
    expect(preview.west).toBeGreaterThan(preview.rock);
    if (process.env.ASH_MAP_SAMPLE && width === 1440)
      await (
        await import("node:fs/promises")
      ).writeFile(
        process.env.ASH_MAP_SAMPLE,
        Buffer.from(preview.png.split(",")[1], "base64"),
      );
    await d.getByRole("button", { name: "Set map prompt" }).click();
    // Undo the generated layer before testing a separate freehand reference.
    await d.getByRole("button", { name: "Undo", exact: true }).click();
    await d.getByText("Top-down map", { exact: true }).click();
    await d.getByText(/Regional prompts ·/).click();
    await d.getByLabel("Region description").fill("Torchlight");
    await checkFormControls(d);
    await d.getByText(/Regional prompts ·/).click();
    for (const title of [
      "Brush and guides",
      "Layers and selection",
      "Image adjustments",
      "Sketchbook and export",
    ]) {
      await d.getByText(title, { exact: true }).click();
      await checkFormControls(d);
      if (title === "Brush and guides")
        await d
          .getByRole("combobox", { name: "Guide", exact: true })
          .selectOption("One point");
      if (title === "Layers and selection") {
        await d.getByRole("button", { name: "Add", exact: true }).click();
        await d.getByLabel("Editable caption").fill("River");
        await d.getByLabel("Layer group").fill("Terrain");
        await checkFormControls(d);
        await d.getByLabel("Layer group").blur();
        await d.getByLabel("Layer colour").selectOption("Warm");
        await d.getByText("Hide group", { exact: true }).click();
        await d.getByText("Show group", { exact: true }).click();
        await d.getByLabel("Layer opacity %").selectOption("75");
        await d.getByText("Undo", { exact: true }).click();
        await d.getByText("Redo", { exact: true }).click();
        await checkFormControls(d);
      }
      if (title === "Image adjustments")
        await d.getByLabel("Brightness").focus();
      if (title === "Sketchbook and export")
        await d.getByLabel("Sketch name").fill("Forest");
      await checkFormControls(d);
      await d.getByText(title, { exact: true }).click();
    }
    await d.getByLabel("Reference interpretation").selectOption("Sketch");
    await d.getByLabel("Reference interpretation").focus();
    await checkFormControls(d);
    await d.getByLabel("Brush width").selectOption("48");
    await d.getByLabel("Redraw strength").selectOption("0.55");
    await checkFormControls(d);
    await d.getByLabel("Drawing surface").scrollIntoViewIfNeeded();
    const box = (await d.getByLabel("Drawing surface").boundingBox())!;
    async function draw() {
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.8, {
        steps: 10,
      });
      await page.mouse.up();
    }
    await draw();
    await d.getByText("Undo", { exact: true }).click();
    await d.getByText("Redo", { exact: true }).click();
    await d.getByText("Mask", { exact: true }).click();
    await d.getByLabel("Drawing surface").click();
    await d.getByRole("button", { name: "Use reference", exact: true }).click();
    await d.getByLabel("Masked area prompt").fill("A cobbled track");
    await checkFormControls(d);
    await d.getByLabel("Reference method").selectOption("depth");
    await expect(d.getByText("Import ControlNet weights")).toBeVisible();
    await d.getByLabel("Reference method").selectOption("");
    await checkFormControls(d);
    await d.getByLabel("Prompt", { exact: true }).fill("a winding forest path");
    await d.getByRole("button", { name: "Generate image" }).click();
    await expect(d.getByLabel("Show variation 2")).toBeVisible();
    const r = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("render")!),
    );
    expect(r.description).toBe("a paved road");
    expect(r.controls).toMatchObject({
      size: [768, 512],
      denoise: 0.55,
      reference: expect.stringMatching(/^iVBOR/),
      mask: expect.stringMatching(/^iVBOR/),
    });
  });
for (const width of [580, 1440])
  test("Studio mixing form at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    if (width === 580)
      await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    const d = page.getByRole("dialog");
    await d.getByText("Inventory chime").click();
    await d.getByText("Batch and saved settings").click();
    await checkFormControls(d);
    await d.getByLabel("Takes with consecutive seeds").selectOption("2");
    await checkFormControls(d);
    await d.getByText("Generate audio").click();
    await d.getByText("Trim, layer and export").click();
    await d.getByText(/Playlist ·/).click();
    await checkFormControls(d);
    for (const field of await d
      .locator("select:visible,input[type=number]:visible")
      .all()) {
      await field.focus();
      await checkFormControls(d);
    }
    await d.getByLabel("Normalise").check();
    await d
      .getByRole("combobox", { name: "Layer", exact: true })
      .selectOption({ index: 1 });
    const duck = d.getByLabel("Lower the original while the layer plays");
    await expect(duck).not.toBeChecked();
    await checkFormControls(d);
    await duck.focus();
    await checkFormControls(d);
    await duck.check();
    await d.getByLabel("Start (s)").fill("0.1");
    await d.getByText("Preview mix").click();
    await expect(d.locator("audio")).toHaveCount(2);
    await d.getByRole("button", { name: /^timeline$/i }).click();
    await checkFormControls(d);
    await d.getByText("Add track").click();
    await d.getByText("Export long soundscape").click();
    await expect(d.getByText("WAV · 60 min")).toBeVisible();
    await d.getByText("Long export · Continuous loop").click();
    await expect(d.getByText(/Long export · Random gaps/)).toBeVisible();
    await checkFormControls(d);
    await d.getByText("Master effects", { exact: true }).click();
    await checkFormControls(d);
    await d.getByLabel("echo %", { exact: false }).selectOption("25");
    await d.getByText("Automate level", { exact: true }).click();
    await checkFormControls(d);
    await d.getByLabel("End level %").focus();
    await checkFormControls(d);
    await d.getByLabel("Timeline zoom").selectOption("2");
    await checkFormControls(d);
    await d.getByText("Undo mix").click();
    await d.getByText("Redo mix").click();
    await d.getByText("Master effects", { exact: true }).click();
    await d.getByLabel("Mix name").fill("Woods");
    await d.getByLabel("Pan", { exact: true }).focus();
    await checkFormControls(d);
    await d.getByText("Split", { exact: true }).click();
    await expect(d.getByText(/2 \/ 16/)).toBeVisible();
    await d.getByText("Preview mix").click();
    await expect(d.locator("audio")).toHaveCount(1);
  });

test("Keeper preserves a draft when local preference writes fail", async ({
  page,
}) => {
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("/keeper outfit Navigator");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "appearance.outfit") throw new Error("Quota");
      write.call(this, key, value);
    };
  });
  await input.press("Enter");
  await expect(
    page.getByText("Couldn’t save the Keeper setting on this device."),
  ).toBeVisible();
  await expect(input).toHaveValue("/keeper outfit Navigator");
  await expect(page.locator("html")).toHaveAttribute("data-outfit", "Classic");
});
test("Keeper ignores model text and bypasses styles in temporary mode", async ({
  page,
}) => {
  const input = page.getByLabel("Message Ashkeeper");
  await page.evaluate(() => {
    localStorage.setItem("sampleReply", "/keeper outfit Scholar");
    localStorage.setItem("appearance.personality", "Mentor");
  });
  await page.getByLabel("Temporary chat").click();
  await input.fill("Hi there");
  await input.press("Enter");
  await expect(
    page.getByText("/keeper outfit Scholar", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("lastRequest")),
  ).not.toContain("Teach patiently");
  await expect(page.locator("html")).toHaveAttribute("data-outfit", "Classic");
});
test("Keeper rejects excessive commands and restores defaults", async ({
  page,
}) => {
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("/keeper outfit Scholar" + " ".repeat(6000));
  await input.press("Enter");
  await expect(
    page.getByText("Use one Keeper setting per message."),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-outfit", "Classic");
  await input.fill("/keeper outfit Scholar");
  await input.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-outfit", "Scholar");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Find a command").fill("Appearance");
  await dialog.getByLabel("Find a command").press("Enter");
  await expect(dialog.getByLabel("Keeper outfit")).toHaveValue("Scholar");
  await dialog.getByText("Restore defaults").click();
  await expect(page.locator("html")).toHaveAttribute("data-outfit", "Classic");
});

test("Keeper commands preserve temporary drafts and never change persistent preferences", async ({
  page,
}) => {
  await page.getByLabel("Temporary chat").click();
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("/keeper personality Mentor");
  await input.press("Enter");
  await expect(
    page.getByText("Change Keeper settings outside temporary chat."),
  ).toBeVisible();
  await expect(input).toHaveValue("/keeper personality Mentor");
  expect(
    await page.evaluate(() => localStorage.getItem("appearance.personality")),
  ).toBeNull();
});

test("Keeper changes the scene in chat without a model or a saved turn", async ({
  page,
}, info) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    localStorage.removeItem("chat.view");
    localStorage.setItem("emptyLibrary", "yes");
  });
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("/keeper outfit Navigator");
  await input.press("Enter");
  await expect(page.locator(".ck-navigator")).toBeVisible();
  await expect(input).toHaveValue("");
  await input.fill("/keeper camp Aurora");
  await input.press("Enter");
  await expect(page.locator(".forest-aurora")).toBeVisible();
  await expect(
    page.getByText("Campsite · Aurora saved on this device."),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("keeper-aurora.png") });
  await input.fill("/keeper camp Aurora and open settings");
  await input.press("Enter");
  await expect(input).toHaveValue("/keeper camp Aurora and open settings");
  expect(
    await page.evaluate(() => localStorage.getItem("savedVision")),
  ).toBeNull();
  expect(
    await page.evaluate(() => localStorage.getItem("lastRequest")),
  ).toBeNull();
});

for (const width of [1440, 580])
  test("Keeper shared form controls at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    await expect(page.getByLabel("Message Ashkeeper")).toBeVisible();
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Find a command").fill("Appearance");
    await dialog.getByLabel("Find a command").press("Enter");
    await expect(dialog.getByLabel("Keeper personality")).toBeVisible();
    await checkFormControls(dialog);
    for (const [label, value] of [
      ["Keeper personality", "Mentor"],
      ["Default replies", "Detailed"],
      ["Keeper outfit", "Ranger"],
      ["Campsite", "Lanterns"],
    ]) {
      const field = dialog.getByRole("combobox", { name: label });
      await field.focus();
      await checkFormControls(dialog);
      await field.selectOption(value);
      await expect(field).toHaveValue(value);
    }
    await dialog.getByLabel("Undo appearance change").click();
    await dialog.getByLabel("Redo appearance change").click();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute(
      "data-personality",
      "Mentor",
    );
    await expect(page.locator("html")).toHaveAttribute("data-outfit", "Ranger");
    await page.getByLabel("Fireside view").click();
    await expect(page.locator(".ck-ranger")).toBeVisible();
    await expect(page.locator(".forest-lanterns")).toBeVisible();
    const input = page.getByLabel("Message Ashkeeper");
    await input.fill("Help me understand fractions");
    await input.press("Enter");
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeVisible();
    const request = await page.evaluate(() =>
      localStorage.getItem("lastRequest"),
    );
    expect(request).toContain("Teach patiently");
    expect(request).toContain("Response length: Detailed");
  });

for (const width of [580, 1440])
  test("Home dashboard and appearance at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    if (width === 580) await page.getByLabel("Show sidebar").click();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
    await page.keyboard.press("Control+k");
    const d = page.getByRole("dialog");
    await expect(d.getByLabel("Find a command")).toBeVisible();
    await checkFormControls(d);
    await d.getByLabel("Pin command Canvas").click();
    await expect(d.getByLabel("Pin command Canvas")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await d.getByLabel("Find a command").fill("Appearance");
    await d.getByLabel("Find a command").press("Enter");
    await expect(d.getByRole("combobox", { name: "Theme" })).toBeVisible();
    await checkFormControls(d);
    const power = d.getByRole("combobox", { name: "Fireside power" });
    await power.focus();
    await checkFormControls(d);
    await power.selectOption("Saver");
    await expect(power).toHaveValue("Saver");
    await d.getByRole("combobox", { name: "Theme" }).focus();
    await checkFormControls(d);
    await d.getByRole("combobox", { name: "Theme" }).selectOption("Light");
    await expect(page.locator("html")).toHaveAttribute("data-light", "true");
    await d.getByLabel("Undo appearance change").click();
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-light",
      "true",
    );
    await d.getByLabel("Redo appearance change").click();
    await expect(page.locator("html")).toHaveAttribute("data-light", "true");
  });

for (const width of [580, 1440]) {
  test("Ask Ashkeeper and navigate by chat at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    const input = page.getByLabel("Message Ashkeeper");
    const click = async (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    const send = async (q: string) => {
      await input.fill(q);
      await input.press("Enter");
    };
    const d = page.getByRole("dialog");
    await click("Assistants");
    await expect(d.getByText("New Cinder")).toBeVisible();
    await click("Close");
    await send("Where are the assistants?");
    await expect(page.getByText("Example reply")).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem("lastRequest")),
    ).toContain("Assistant settings");
    await click("Open Assistants");
    await expect(d.getByText("New Cinder")).toBeVisible();
    await click("Close");
    await send("Open my workspace");
    await click("New project");
    await checkFormControls(d);
    await d.getByLabel("Project name").fill("Coast");
    await checkFormControls(d);
    await click("Create project");
    await click("Open workspace for Coast");
    await expect(d.getByText(/Knowledge graph ·/)).toBeVisible();
    await click("Close");
    await send("/help workspace");
    await click("Open Workspace");
    await expect(d.getByText(/Knowledge graph ·/)).toBeVisible();
    await click("Close");
    await send("Open projects");
    await click("Open workspace for Coast");
    await expect(d.getByText(/Knowledge graph ·/)).toBeVisible();
  });
}
for (const width of [580, 1440]) {
  test("Chat actions at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.reload();
    const input = page.getByLabel("Message Ashkeeper");
    const click = async (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    const send = async (q: string) => {
      await input.fill(q);
      await input.press("Enter");
    };
    const d = page.getByRole("dialog");
    const request = "Create a project for my D&D campaign";
    await send(request);
    await checkFormControls(d);
    await d.getByLabel("Project name").focus();
    await checkFormControls(d);
    await expect(d.getByLabel("Project name")).toHaveValue("D&D campaign");
    await click("Cancel");
    await expect(input).toHaveValue(request);
    await send(request);
    await click("Create project");
    await expect(page.getByTitle("Project workspace")).toContainText(
      "D&D campaign",
    );
    await expect(input).toHaveValue("");
    await send(request);
    await click("Create project");
    await expect(d.getByRole("alert")).toContainText("different project name");
    await click("Cancel");
    await send("Create an assistant that helps me write fantasy adventures");
    await checkFormControls(d);
    await d.getByRole("textbox", { name: "Instructions", exact: true }).focus();
    await checkFormControls(d);
    await expect(
      d.getByRole("textbox", { name: "Instructions", exact: true }),
    ).toHaveValue(/fantasy adventures/);
    await d.getByRole("textbox", { name: "Name", exact: true }).fill("Bard");
    await click("Save and use");
    await expect(input).toHaveValue("");
    await page.getByTitle("Remove Cinder").click();
    await send("Use assistant Bard");
    await expect(page.getByTitle("Remove Cinder")).toContainText("Bard");
    await send("Create an assistant to explain poetry");
    await click("Draft instructions locally");
    await click("Use suggestion");
    await expect(
      d.getByRole("textbox", { name: "Instructions", exact: true }),
    ).toHaveValue("Example reply");
    await click("Back");
    await send("Generate a cave corridor with a T-junction");
    await checkFormControls(d);
    await d.getByLabel("Map theme").focus();
    await checkFormControls(d);
    await expect(
      d.getByRole("img", { name: "Basalt cave · T junction" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        d
          .getByRole("img")
          .evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBe(768);
    await click("Vary textures");
    await d.getByLabel("Map theme").selectOption("Forest trail");
    await click("Keep in favourites");
    await expect(d.getByRole("status")).toHaveText(
      "Saved to Canvas favourites",
    );
    await click("Done");
    await expect(input).toHaveValue("");
    expect(
      await page.evaluate(() => localStorage.getItem("lastRequest")),
    ).toContain("explain poetry");
    await send(
      "Generate a cave corridor with a T-junction. + that leads to anothe T junction and then to a big room",
    );
    await expect(d.getByText(/2 junctions · 1 room/)).toBeVisible();
    await checkFormControls(d);
    await d.getByText("Rooms, floors and checks").click();
    await checkFormControls(d);
    await d.getByLabel("Point name").focus();
    await checkFormControls(d);
    await d.getByLabel("Add from selected point").selectOption("Stairs");
    await click("Add connected point");
    await expect(d.getByText(/Floor 2 ·/)).toBeVisible();
    await d.getByLabel("Edit point").focus();
    await checkFormControls(d);
    await click("Done");
    await expect(page.getByRole("article").getByText(/Chamber/)).toBeVisible();
    await send("Add a lake");
    await expect(d.getByText(/2 junctions/)).toBeVisible();
    await click("Done");
    await send("Find my previous forest maps and show me the favourites");
    const results = page.getByRole(width === 580 ? "dialog" : "complementary", {
      name: "Favourite results",
    });
    await expect(results.getByText("1 image · 0 recordings")).toBeVisible();
    await results.getByRole("button", { name: /Forest trail map/ }).click();
    await results.getByRole("button", { name: "Insert prompt" }).click();
    await expect(input).toHaveValue(/Forest trail/);
    if (width !== 580)
      await results.getByRole("button", { name: "Close" }).click();
    await send("Show my workspace beside chat");
    const shelf = page.getByRole(width === 580 ? "dialog" : "complementary", {
      name: "D&D campaign",
    });
    await expect(
      shelf.getByRole("button", { name: "Full workspace" }),
    ).toBeVisible();
    for (const name of ["Audio", "Images", "Notes"])
      await shelf.getByRole("button", { name, exact: true }).click();
    await shelf.getByText("Edit project notes", { exact: true }).click();
    await checkFormControls(shelf);
    await shelf.getByLabel("Project notes").focus();
    await checkFormControls(shelf);
    await shelf.getByLabel("Project notes").fill("A river under the inn");
    await shelf.getByText("Save note", { exact: true }).click();
    await shelf.getByRole("button", { name: "New page", exact: true }).click();
    await checkFormControls(shelf);
    await shelf.getByLabel("Page title").focus();
    await checkFormControls(shelf);
    await shelf.getByLabel("Page title").fill("Passages");
    await shelf.getByLabel("Page text").focus();
    await checkFormControls(shelf);
    await shelf.getByText("Save note", { exact: true }).click();
    await shelf.getByRole("button", { name: "Close" }).click();
    await page.evaluate(() =>
      localStorage.setItem("sampleReply", "Create a project called Citadel"),
    );
    await send("/do Set up a home for Citadel");
    await click("Use in chat");
    await expect(input).toHaveValue("Create a project called Citadel");
    expect(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("projects")!).length,
      ),
    ).toBe(1);
  });
}
for (const width of [580, 1440]) {
  test("Attachment creative plan at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => localStorage.setItem("art", '["dreamshaper"]'));
    await page.reload();
    await page.locator("input[type=file]").setInputFiles("public/lantern.png");
    await expect(page.getByLabel("Remove image 1")).toBeVisible();
    await page.getByLabel("Message Ashkeeper").fill("Relight this picture");
    await page.getByText("Use first image in creative plan").click();
    const d = page.getByRole("dialog");
    await expect(d.getByText("Queue for later")).toHaveCount(0);
    await d.getByRole("button", { name: "Generate", exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("render") ?? "null")?.controls
              ?.denoise,
        ),
      )
      .toBe(0.48);
  });
  test("Background queue at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() =>
      localStorage.setItem(
        "work..pending-plan",
        JSON.stringify({
          request: "Write opening",
          tasks: [{ type: "text", prompt: "Opening", seconds: 1 }],
          done: [],
          waiting: [
            {
              request: "Write scene",
              tasks: [{ type: "text", prompt: "Scene", seconds: 1 }],
              done: [],
            },
          ],
        }),
      ),
    );
    await page.reload();
    page.once("dialog", (d) => d.accept());
    await page.getByText("Run queue in background").click();
    await expect(page.getByText("Review finished plan")).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("work..pending-plan")!).waiting[0]
            .done.length,
      ),
    ).toBe(1);
    await page.reload();
    await page.getByText("Review finished plan").click();
    await page.getByRole("button", { name: "Save completed steps" }).click();
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Review finished plan")).toBeVisible();
  });
  test("Workspace and snapshots at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
      localStorage.setItem("project", "coast");
      localStorage.setItem(
        "projects",
        JSON.stringify([
          {
            id: "coast",
            name: "Coast",
            prompts: "Draw the old pier",
            shelves: [],
            studio: "",
            canvas: "",
            instructions: "",
          },
        ]),
      );
    });
    await page.reload();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    async function send(text: string) {
      await input.fill(text);
      await input.press("Enter");
    }
    await send("Show my campaign branches");
    const branches = page.getByRole("region", { name: "Campaign branches" });
    await branches.getByText("Save branch", { exact: true }).click();
    await branches.getByText(/Coast branch/).click();
    await branches.getByText("Restore branch", { exact: true }).click();
    await branches.getByText("Confirm restore", { exact: true }).click();
    await expect(branches.getByText(/Restored. Your previous/)).toBeVisible();
    await branches.getByRole("button", { name: "Close", exact: true }).click();
    await send("Open my workspace");
    const space = page.getByRole(width === 580 ? "dialog" : "region", {
      name: "Coast",
      exact: true,
    });
    await expect(space).toBeVisible();
    const historyMenu = space.getByText("Undo history", { exact: true });
    await historyMenu.click();
    const settings = space
      .locator("details")
      .filter({ hasText: "Undo history" });
    const keep = space.getByLabel("Keep undo history after restart");
    await expect(keep).not.toBeChecked();
    await checkFormControls(settings, true);
    await keep.focus();
    await checkFormControls(settings, true);
    await keep.click();
    await expect(keep).toBeChecked();
    await historyMenu.click();
    const card = space.getByRole("button", {
      name: "Draw the old pier",
      exact: true,
    });
    const boardTitle = space.getByText(/^Creative board ·/);
    const transfer = await page.evaluateHandle(() => new DataTransfer());
    await card.dispatchEvent("dragstart", { dataTransfer: transfer });
    await boardTitle.dispatchEvent("dragover", { dataTransfer: transfer });
    await boardTitle.dispatchEvent("drop", { dataTransfer: transfer });
    await card.dispatchEvent("dragend", { dataTransfer: transfer });
    await transfer.dispose();
    await expect(boardTitle).toHaveText("Creative board · 1");
    await space.getByLabel("Undo workspace edit").click();
    await expect(boardTitle).toHaveText("Creative board · 0");
    await page.reload();
    await send("Open my workspace");
    await expect(boardTitle).toHaveText("Creative board · 0");
    await space.getByLabel("Redo workspace edit").click();
    await expect(boardTitle).toHaveText("Creative board · 1");
    await historyMenu.click();
    await expect(keep).toBeChecked();
    await space.getByText("Clear undo history", { exact: true }).click();
    await expect(space.getByLabel("Undo workspace edit")).toHaveCount(0);
    await keep.click();
    await expect(keep).not.toBeChecked();
    await historyMenu.click();
    if (width > 580) {
      await page.getByRole("button", { name: "Float workspace" }).click();
      const move = page.getByRole("button", { name: "Move workspace" });
      const start = (await move.boundingBox())!.x;
      await move.press("ArrowLeft");
      await expect
        .poll(async () => (await move.boundingBox())!.x)
        .toBeLessThan(start);
      await page
        .getByRole("button", { name: "Resize workspace" })
        .press("ArrowLeft");
      await page.getByRole("button", { name: "Dock workspace" }).click();
    }
    await space
      .getByRole("button", { name: "Close", exact: true })
      .first()
      .click();
    await send("Open backups");
    const data = page.getByRole("dialog", { name: "Data and storage" });
    await data.getByText("Incremental backups", { exact: true }).click();
    await data.getByText("Create history", { exact: true }).click();
    await data.getByText("Add snapshot", { exact: true }).click();
    await expect(
      data.getByRole("button", { name: "Restore snapshot 2" }),
    ).toBeVisible();
    await expect(
      data.getByLabel("Backup passphrase", { exact: true }),
    ).toHaveValue("");
    await data.getByRole("button", { name: "Verify snapshot 2" }).click();
    await expect(data.getByText("Verified", { exact: true })).toBeVisible();
    await data.getByText("Project recall and storage checks").click();
    await data.getByText("Check duplicate and detached media").click();
    await expect(data.getByText("Unpack media")).toHaveCount(0);
    await data.getByText("Share duplicate media").click();
    await expect(data.getByText(/2 shared records/)).toBeVisible();
    await data.getByText("Unpack media").click();
    await expect(data.getByText("Media unpacked")).toBeVisible();
  });
  test(
    "Resizable tools and readable models at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        sessionStorage.setItem("useDefaults", "yes");
        localStorage.removeItem("creation.mode");
        localStorage.setItem("ink", "yes");
        localStorage.setItem("oak", "yes");
      });
      await page.reload();
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      if (width === 580) await click("Show sidebar");
      await click("Settings");
      await click("Model library");
      const dock = page.getByRole("dialog", { name: "Model library" });
      const divider = page.getByRole("separator", {
        name: "Resize tools panel",
      });
      const title = dock.getByRole("heading", { name: "Qwen3 Embedding 0.6B" });
      await expect(title).toBeVisible();
      async function checkRows() {
        expect(
          await dock.evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBeLessThanOrEqual(1);
        expect(
          await title.evaluate(
            (el) =>
              el.getBoundingClientRect().height /
              parseFloat(getComputedStyle(el).lineHeight),
          ),
        ).toBeLessThanOrEqual(2.1);
      }
      await checkRows();
      await checkFormControls(dock);
      await dock.getByRole("searchbox").focus();
      await checkFormControls(dock);
      await dock.getByRole("button", { name: "Filters", exact: true }).click();
      await dock.getByLabel("Sort models").focus();
      await checkFormControls(dock);
      await page.screenshot({ path: info.outputPath("library.png") });
      if (width === 580) {
        await expect(divider).toHaveCount(0);
        return;
      }
      const size = async () => Math.round((await dock.boundingBox())!.width);
      const start = await size();
      const grip = (await divider.boundingBox())!;
      await page.mouse.move(grip.x + grip.width / 2, 120);
      await page.mouse.down();
      await page.mouse.move(grip.x + grip.width / 2 - 100, 120, { steps: 6 });
      await page.mouse.up();
      await expect.poll(size).toBe(start + 100);
      await divider.press("ArrowRight");
      await expect.poll(size).toBe(start + 84);
      await click("Close");
      await click("Settings");
      await click("Model library");
      await expect.poll(size).toBe(start + 84);
      await divider.press("Home");
      await expect.poll(size).toBe(420);
      await checkRows();
      await page.screenshot({ path: info.outputPath("narrow.png") });
      await divider.press("End");
      await expect(page.getByLabel("Message Ashkeeper")).toBeVisible();
      await checkRows();
      await divider.dblclick();
      await expect.poll(size).toBe(start);
      await page.setViewportSize({ width: 580, height: 520 });
      await expect(divider).toHaveCount(0);
      await checkRows();
      await page.setViewportSize({ width, height: 860 });
      await expect.poll(size).toBe(start);
    },
  );
  test("Chat questions and settings at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
    });
    await page.reload();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    await page.getByRole("button", { name: "Map", exact: true }).click();
    await expect(input).toHaveValue("Generate a top-down map of ");
    await input.fill("Make something");
    await input.press("Enter");
    await expect(page.getByText("Which medium?")).toBeVisible();
    await page.getByText("You choose", { exact: true }).click();
    await expect(page.getByText("Draw on map", { exact: true })).toBeVisible();
    if (width === 580)
      await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const dock = page.getByRole("dialog", { name: "Settings" });
    await expect(dock).toHaveAttribute("aria-modal", "false");
    if (width > 580) await expect(input).toBeVisible();
    await dock.getByText("More settings").click();
    await expect(dock.getByText("Model controls")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dock).toHaveCount(0);
    await page.getByRole("button", { name: "Undo creation" }).click();
    await expect(page.getByText("Draw on map", { exact: true })).toHaveCount(0);
    await expect(input).toBeVisible();
  });
  test("Guidance and local queues at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
      localStorage.removeItem("compact.navigation");
      localStorage.setItem(
        "projects",
        JSON.stringify([
          {
            id: "coast",
            name: "Coast",
            shelves: [],
            studio: "",
            canvas: "",
            instructions: "",
          },
        ]),
      );
      for (const id of ["coast", ""])
        localStorage.setItem(
          "work." + id + ".pending-plan",
          JSON.stringify({
            request: "Write scene",
            tasks: [{ type: "text", prompt: "Scene", seconds: 1 }],
            done: [],
          }),
        );
    });
    await page.reload();
    await page.getByText("Project queues", { exact: true }).click();
    await expect(page.getByText(/Coast · 1 remaining/)).toBeVisible();
    await page.getByText("Run selected queues").click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("work.coast.pending-plan")!).done
              .length,
        ),
      )
      .toBe(1);
    await page.getByText("Review finished plan").click();
    await page.getByText("Save completed steps").click();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeVisible();
    await input.fill("Generate a cave corridor with a T-junction");
    await input.press("Enter");
    await expect(page.getByText("Draw on map", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    if (width === 580)
      await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const d = page.getByRole("dialog");
    await d.getByText("Guided", { exact: true }).click();
    await d.getByRole("button", { name: "Close", exact: true }).click();
    await input.fill("Top down house");
    await input.press("Enter");
    const plan = page.getByRole("region", { name: "Generate in chat" });
    await expect(plan).toBeVisible();
    await checkFormControls(plan);
    await plan.getByLabel("Step 1 prompt").focus();
    await checkFormControls(plan);
    await plan.getByText("Cancel", { exact: true }).click();
    await expect(input).toHaveValue("Top down house");
    await input.fill("Create an assistant to explain poetry");
    await input.press("Enter");
    await expect(
      page.getByRole("region", { name: "New Cinder" }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
  test("Chat while rendering at " + width, async ({ page }, info) => {
    await page.evaluate(() => sessionStorage.setItem("roomForChat", "yes"));
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
      localStorage.setItem("art", '["dreamshaper"]');
      localStorage.setItem("waitRender", "yes");
    });
    await page.reload();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    await input.fill("Top down house");
    await input.press("Enter");
    await expect(page.getByText("Creating image…")).toBeVisible();
    await page.screenshot({ path: info.outputPath("drawing.png") });
    await expect(page.getByAltText("Live image draft")).toBeVisible();
    await expect(
      page
        .locator("main form:visible")
        .getByRole("button", { name: "Send message", exact: true }),
    ).toBeVisible();
    await input.fill("What is a roof?");
    await input.press("Enter");
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeVisible();
    await expect(input).toHaveValue("");
    await page.getByRole("button", { name: "Stop generation" }).click();
    await page.evaluate(() => localStorage.removeItem("waitRender"));
    await page.getByText("Retry remaining").click();
    await expect(
      page.getByRole("img", { name: /Top down house/ }),
    ).toBeVisible();
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByText("What is a roof?", { exact: true }),
    ).toBeVisible();
  });
  test("Recover interrupted image at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
      localStorage.setItem("art", '["dreamshaper"]');
      localStorage.setItem(
        "work..pending-plan",
        JSON.stringify({
          jobId: "early",
          interrupted: true,
          request: "Blue gate",
          tasks: [{ type: "image", prompt: "Blue gate", seconds: 1 }],
          done: [],
        }),
      );
    });
    await page.reload();
    await expect(page.getByText("Review finished plan")).toBeVisible();
    await page.getByText("Review finished plan").click();
    await page.getByText("Save completed steps").click();
    await expect(page.getByRole("img", { name: /Blue gate/ })).toBeVisible();
  });
  test("Undo and redo chat turns at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
    });
    await page.reload();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    async function send(text: string) {
      await input.fill(text);
      await input.press("Enter");
    }
    await send("First message");
    const replies = page.getByText("Example reply", { exact: true });
    await expect(replies).toHaveCount(1);
    await send("Second message");
    await expect(replies).toHaveCount(2);
    await send("Undo last turn");
    await expect(replies).toHaveCount(1);
    await expect(
      page.getByText("Redo last turn", { exact: true }),
    ).toBeVisible();
    await send("Redo last turn");
    await expect(replies).toHaveCount(2);
  });
  test("Queue follows up with local tools at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
      localStorage.setItem("art", '["dreamshaper"]');
      localStorage.setItem("waitRender", "yes");
    });
    await page.reload();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    async function send(text: string) {
      await input.fill(text);
      await input.press("Enter");
    }
    await send("Top down house");
    await expect(page.getByText("Creating image…")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("render")))
      .toBeTruthy();
    await send("Generate a cave corridor with a T-junction");
    await send("Hello there");
    await page.getByLabel("Pause messages").click();
    await page.getByRole("button", { name: "Stop generation" }).click();
    await page.evaluate(() => localStorage.removeItem("waitRender"));
    await page.getByText("Retry remaining").click();
    await expect(
      page.getByRole("img", { name: /Top down house/ }),
    ).toBeVisible();
    await page.getByLabel("Resume messages").click();
    await expect(page.getByText("Draw on map", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Queued messages" }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "More reply actions" })
      .last()
      .click();
    await expect(
      page.getByRole("button", { name: "Read aloud" }),
    ).toBeVisible();
  });
  test("Project portrait controls at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
      localStorage.setItem("project", "coast");
      localStorage.setItem(
        "work.coast.world",
        JSON.stringify({
          value: [
            {
              type: "Character",
              name: "Rook",
              id: "rook",
              description: "A ranger",
              detail: "",
              links: [],
              pins: [],
              cues: [],
            },
          ],
        }),
      );
      localStorage.setItem(
        "projects",
        JSON.stringify([
          {
            id: "coast",
            name: "Coast",
            shelves: [],
            studio: "",
            canvas: "",
            instructions: "",
          },
        ]),
      );
      localStorage.setItem("art", '["dreamshaper"]');
    });
    await page.reload();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    await input.fill("Top down house");
    await input.press("Enter");
    await page.getByRole("button", { name: "Edit image", exact: true }).click();
    const art = page.getByRole("article").last();
    await art.getByText("Character reference", { exact: true }).click();
    const character = art.getByLabel("Project character");
    await expect(character).toBeVisible();
    await checkFormControls(art);
    await character.focus();
    await checkFormControls(art);
  });
  test("Inline creation at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
      localStorage.removeItem("compact.navigation");
      localStorage.setItem("art", '["dreamshaper"]');
      localStorage.setItem("waitRender", "yes");
    });
    await page.reload();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    await input.fill("a cottage");
    await page.getByRole("button", { name: "Create and explore" }).click();
    await page.getByRole("button", { name: "Image", exact: true }).click();
    await expect(input).toHaveValue("Create an image of a cottage");
    await input.fill("Top down house");
    await input.press("Enter");
    await expect(page.getByText("Creating image…")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText(/Another plan is paused/)).toHaveCount(0);
    await expect(input).toHaveJSProperty("tagName", "TEXTAREA");
    await input.fill("Draft one");
    await input.press("Enter");
    await input.fill("Draft two");
    await input.press("Enter");
    const queue = page.getByRole("region", { name: "Queued messages" });
    await queue.getByLabel("Move queued message 2 to front").click();
    await queue.getByLabel("Edit queued message 1").click();
    const editor = queue.getByRole("textbox", { name: "Queued message" });
    await editor.blur();
    await checkFormControls(queue);
    await expect(editor).toHaveValue("Draft two");
    await editor.fill("Changed draft");
    await checkFormControls(queue);
    await queue.getByLabel("Save queued edit").click();
    await queue.getByLabel("Cancel queued message 2").click();
    await expect(queue.getByText("Changed draft")).toBeVisible();
    await queue.getByLabel("Cancel queued message 1").click();
    await input.fill("My next idea");
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("render")))
      .toBeTruthy();
    await page.getByRole("button", { name: "Stop generation" }).click();
    await expect(page.getByText("Retry remaining")).toBeVisible();
    await page.evaluate(() => localStorage.removeItem("waitRender"));
    await page.getByText("Retry remaining").click();
    await expect(
      page.getByRole("img", { name: /Top down house/ }),
    ).toBeVisible();
    await expect(input).toHaveValue("My next idea");
    await page.getByRole("button", { name: "Edit image", exact: true }).click();
    const art = page.getByRole("article").last();
    await checkFormControls(art);
    await art.getByRole("button", { name: "Zoom in for precision" }).click();
    await art.getByText("Character reference", { exact: true }).click();
    await art.getByRole("button", { name: "Strong reference" }).click();
    for (const text of ["Use full image", "Keep subject", "Restore image"])
      await expect(art.getByText(text, { exact: true })).toBeVisible();
    await art.getByLabel("Replace with").focus();
    await checkFormControls(art);
    await expect(page.getByText("Review paused plan")).toHaveCount(0);
    await input.fill("Keep my draft");
    await art.getByText("Add copy to chat").click();
    await expect(page.locator('[data-creation="image"]')).toHaveCount(2);
    await expect(input).toHaveValue("Keep my draft");
  });
  test("Fireside soundscape at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("test-fireside", "1");
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("chat.view");
      localStorage.removeItem("creation.mode");
    });
    await page.reload();
    const input = page.getByLabel("Message Ashkeeper");
    await input.fill("Mix cavern music, dripping ambience and a bat screech");
    await input.press("Enter");
    await expect(page.getByLabel("Generated audio")).toHaveCount(3);
    const scene = page.getByRole("region", { name: "Scene", exact: true });
    await scene.getByText("Mix · 3 tracks").click();
    await expect(scene.getByText("60%")).toBeVisible();
    await expect(scene.getByText("30%")).toBeVisible();
    await expect(scene.getByText("70%")).toBeVisible();
    await expect(scene.getByText(/Cue at 6\.4s/)).toBeVisible();
    await scene.getByRole("button", { name: "Play scene" }).click();
    await scene.getByRole("button", { name: "Pause scene" }).click();
    await expect(
      scene.getByRole("button", { name: "Resume scene" }),
    ).toBeVisible();
  });
  test("Chat floors and score at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("creation.mode");
    });
    await page.reload();
    const input = page.getByRole("textbox", { name: "Message Ashkeeper" });
    async function send(text: string) {
      await input.fill(text);
      await input.press("Enter");
    }
    await send("Make a three floor house map");
    await page.getByText(/Manage floors/).click();
    await expect(page.getByText("Add floor", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Export floors", { exact: true }),
    ).toBeVisible();
    await page.getByTitle("Preview floor 3").click();
    await send("Make an adaptive score");
    await page.getByRole("button", { name: "Danger", exact: true }).click();
    await expect(
      page
        .getByRole("article")
        .getByRole("button", { name: "Explore", exact: true }),
    ).toHaveAttribute("aria-pressed", "false");
    await send("Extend this song");
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("editedTake")))
      .toContain('"edit":"extend"');
    await expect(page.getByLabel("Generated audio")).toHaveCount(3);
  });
  test("Chat media at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => localStorage.setItem("art", '["dreamshaper"]'));
    await page.reload();
    const input = page.getByLabel("Message Ashkeeper");
    const send = async (q: string) => {
      await input.fill(q);
      await input.press("Enter");
    };
    const d = page.getByRole("dialog");
    await page.evaluate(() =>
      localStorage.setItem(
        "work..pending-plan",
        JSON.stringify({
          request: "Write a verse and generate a sound effect of thunder",
          tasks: [
            { type: "text", prompt: "Write a verse", seconds: 1 },
            { type: "sfx", prompt: "Thunder", seconds: 4 },
          ],
          done: [{ content: "Saved original verse" }],
        }),
      ),
    );
    await page.reload();
    await expect(page.getByText("Run queue in background")).toBeVisible();
    await page.getByText("Review paused plan", { exact: true }).click();
    await expect(d.locator("fieldset").first()).toHaveAttribute("disabled", "");
    await d.getByRole("button", { name: "Run plan" }).click();
    await expect(
      page.getByText("Saved original verse", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Review paused plan", { exact: true }),
    ).toHaveCount(0);
    await send("Generate a song with vocals about caves. Lyrics: Walk with me");
    await checkFormControls(d);
    await d.getByText("Generation settings", { exact: true }).click();
    await d.getByText("Run preferences").click();
    await checkFormControls(d);
    await d.getByLabel(/Minimum available memory/).focus();
    await checkFormControls(d);
    await d.getByLabel("Tempo (BPM)").fill("90");
    await d.getByLabel("Musical key").selectOption("G minor");
    await checkFormControls(d);
    await d.getByRole("textbox", { name: "Lyrics", exact: true }).focus();
    await checkFormControls(d);
    await expect(
      d.getByRole("textbox", { name: "Lyrics", exact: true }),
    ).toHaveValue("Walk with me");
    await d.getByRole("button", { name: "Queue for later" }).click();
    await page.getByText("Review paused plan", { exact: true }).click();
    await expect(d.getByLabel("Tempo (BPM)")).toHaveValue("90");
    await d.getByRole("button", { name: "Generate", exact: true }).click();
    await expect(page.getByLabel("Generated audio").last()).toBeVisible();
    await expect(page.getByText(/Save lyrics SRT/)).toBeVisible();
    const tools = page.getByText("Song tools", { exact: true }).last();
    await tools.click();
    const section = tools.locator("..");
    await checkFormControls(section);
    await section.getByLabel("Next lyrics").focus();
    await checkFormControls(section);
    await section.getByText("Vocals + backing").click();
    for (const name of ["Vocals forward", "Softer vocals", "Backing"]) {
      const choice = section.getByRole("button", { name, exact: true });
      await choice.click();
      await expect(choice).toHaveAttribute("aria-pressed", "true");
    }
    await tools.click();
    await page.getByText("Trim and export", { exact: true }).last().click();
    await checkFormControls(d);
    await d.getByLabel("Output format").focus();
    await checkFormControls(d);
    await d.getByRole("button", { name: "Close", exact: true }).click();

    await send(
      "Generate an image of a forest and then compose 10 seconds of music and generate a sound effect of thunder",
    );
    await expect(d.getByText("Review plan")).toBeVisible();
    await d.getByLabel("Arrange tracks as a Studio soundscape").check();
    await d.getByRole("button", { name: "Run plan" }).click();
    await expect(
      page.getByRole("img", { name: /Generate an image of a forest/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Play scene" }).last(),
    ).toBeVisible();
    await expect(page.getByLabel("Generated audio")).toHaveCount(4);
    await expect(page.getByText("Save and open locally")).toHaveCount(5);
  });
}

for (const width of [580, 1440])
  test(
    "Choose conflicting memories in chat at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() =>
        localStorage.setItem(
          "memories",
          JSON.stringify(
            ["Favorite color: red", "Favorite color: blue"].map((text, id) => ({
              text,
              id: id + 1,
              project: null,
            })),
          ),
        ),
      );
      await page.reload();
      const input = page.getByLabel("Message Ashkeeper");
      await input.fill("What color do I like?");
      await input.press("Enter");
      const review = page
        .getByRole("button", { name: "Review conflicting memories" })
        .last();
      await expect(review).toBeEnabled();
      await review.click();
      const choice = page.getByRole("button", { name: "Favorite color: blue" });
      await expect(choice).toBeVisible();
      await page.screenshot({ path: info.outputPath("choices.png") });
      await choice.click();
      await expect(choice).toHaveCount(0);
      await page.evaluate(() => localStorage.removeItem("lastRequest"));
      await page.getByLabel("Regenerate response").last().click();
      await page.waitForFunction(() => !!localStorage.getItem("lastRequest"));
      const prompt = await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("lastRequest")!).messages[0].content,
      );
      expect(prompt).toContain("Favorite color: blue");
      expect(prompt).not.toContain("Favorite color: red");
      expect(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("memories")!).length,
        ),
      ).toBe(2);
    },
  );

for (const width of [580, 1440])
  test("Portable adventure checkpoint at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    const html = await page.evaluate(async () => {
      const path = "/src/lib/utils/portableAdventure.ts";
      const { playerPage, playerWorld } = await import(path);
      const entries = ["Lake", "Hill", "Cave"].map((name, i) => ({
        name,
        id: name,
        type: "Scene",
        description: "Visit the " + name,
        links: [["Hill"], ["Cave"], []][i],
      }));
      return playerPage(
        {
          name: "Camp",
          place: "Lake",
          hero: "",
          inventory: "Boots",
          quests: "Find a lantern",
          rules: "Take turns",
          recap: "Back at camp",
          log: [],
        },
        playerWorld(entries, new Set(entries.map((e) => e.id)), []),
      );
    });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await page.route("**/player.html", (route) =>
      route.fulfill({ contentType: "text/html", body: html }),
    );
    await page.goto("/player.html");
    await button("Visit Hill").click();
    await button("Visit Cave").click();
    await page.screenshot({ path: info.outputPath("player.png") });
    const pending = page.waitForEvent("download");
    await button("Save checkpoint").click();
    const saved = await pending;
    expect(saved.suggestedFilename()).toBe("checkpoint.html");
    await page.route("**/checkpoint.html", async (route) =>
      route.fulfill({ contentType: "text/html", path: await saved.path() }),
    );
    await page.goto("/checkpoint.html");
    await button("Return to Hill").click();
    await button("Return to Lake").click();
    await expect(button("Visit Hill")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Return to/ })).toHaveCount(
      0,
    );
  });

test("Fireside reacts to complete questions without echoing text or cheering for a cutoff", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    localStorage.removeItem("chat.view");
    localStorage.setItem("sampleReply", "Which private orchard？");
  });
  await page.reload();
  const keeper = page.locator(".camp-keeper");
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Tell me more");
  await input.press("Enter");
  await expect(keeper).toHaveAttribute("data-idle", "curious");
  expect(await keeper.evaluate((el) => el.outerHTML)).not.toContain(
    "private orchard",
  );
  await page.evaluate(() => localStorage.setItem("limited", "yes"));
  await input.fill("Try again");
  await input.press("Enter");
  await expect(page.getByText("Incomplete", { exact: true })).toBeVisible();
  await expect(keeper).toHaveAttribute("data-activity", "rest");
  await expect(keeper).not.toHaveAttribute("data-idle", /./);
  await expect(page.locator(".camp-heart")).toHaveCount(0);
});

test("Fireside follows local light and weather across a clock boundary", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    localStorage.removeItem("chat.view");
    localStorage.setItem("camp.light", "auto");
    localStorage.setItem("camp.sky", "changing");
  });
  await page.clock.install({ time: new Date(2026, 3, 10, 6, 59, 35) });
  await page.reload();
  const scene = page.locator(".camp-backdrop");
  await expect(scene).toHaveAttribute("data-twilight", "true");
  const precipitating = () =>
    scene.evaluate(
      (el) =>
        el.getAttribute("data-rain") === "true" ||
        el.getAttribute("data-snow") === "true",
    );
  await page.clock.fastForward(30_000);
  await expect(scene).toHaveAttribute("data-day", "true");
  const before = await precipitating();
  await page.clock.fastForward(20 * 60_000);
  await expect.poll(precipitating).toBe(!before);
});

for (const width of [580, 1440])
  test("Fireside conversation at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => {
      sessionStorage.setItem("test-fireside", "1");
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("chat.view");
      localStorage.removeItem("creation.mode");
      localStorage.setItem("art", '["dreamshaper"]');
      localStorage.setItem("waitRender", "yes");
    });
    await page.reload();
    const keeper = page.locator(".camp-keeper");
    await expect(keeper).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const fire = page.locator(".camp-fire");
    await expect(fire.locator(".camp-tongue").first()).toBeInViewport();
    expect(
      await fire.evaluate(
        (node) => node.getAnimations({ subtree: true }).length,
      ),
    ).toBe(0);
    await page.screenshot({ path: info.outputPath("camp.png") });
    const input = page.getByLabel("Message Ashkeeper");
    const scene = page.locator(".camp-backdrop");
    const wave = page.getByRole("button", { name: "Wave to the Keeper" });
    if (width === 580) await wave.click();
    else await wave.press("Enter");
    await expect(keeper.locator(".ck-hello")).toBeVisible();
    await expect(scene.getByRole("status")).toHaveText(
      "The Keeper waves back.",
    );
    await expect(input).toHaveValue("");
    await page
      .getByRole("button", { name: "Pet the fox" })
      .click({ timeout: 4000 });
    await expect(scene).toHaveAttribute("data-visitor", "fox");
    await page
      .getByRole("button", { name: "Greet the owl" })
      .click({ timeout: 4000 });
    await expect(scene).toHaveAttribute("data-visitor", "owl");
    await input.fill("Hi, how is your evening?");
    await expect(keeper).toHaveAttribute("data-idle", "attentive");
    await expect(wave).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Greet the owl" }),
    ).toHaveCount(0);
    await input.press("Enter");
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeVisible();
    await expect(keeper).toHaveAttribute("data-idle", "nod");
    await expect(scene.locator(".camp-heart")).toHaveCount(0);
    await expect(page.locator("[data-inline]:empty")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("reply.png") });
    const bubble = page.locator('[data-speaker="keeper"]').last();
    await bubble.hover();
    await expect(bubble.getByLabel("More reply actions")).toBeInViewport();
    await bubble.getByLabel("More reply actions").click();
    await expect(bubble.getByLabel("Read aloud")).toBeVisible();
    await bubble.getByLabel("More reply actions").click();
    await page.getByLabel("Classic chat").click();
    await expect(keeper).toHaveCount(0);
    await expect(
      page.getByText("Example reply", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Fireside view").click();
    await input.fill("Top down house");
    await input.press("Enter");
    await expect(page.getByText("Creating image…")).toBeVisible();
    await expect(keeper).toHaveAttribute("data-activity", "draw");
    await expect(page.getByAltText("Live image draft")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Stop generation" }),
    ).toBeInViewport();
    await expect(keeper.locator(".ck-sketchbook")).toBeVisible();
    await page.screenshot({ path: info.outputPath("draw.png") });
    await page.getByRole("button", { name: "Stop generation" }).click();
    await expect(keeper).toHaveAttribute("data-activity", "rest");
    await page.evaluate(() => localStorage.removeItem("waitRender"));
    await page.getByText("Retry remaining").click();
    await expect(scene).toHaveAttribute("data-presenting", "image");
    await expect(keeper.locator(".ck-offering")).toBeVisible();
    await page.screenshot({ path: info.outputPath("present.png") });
  });
for (const width of [580, 1440])
  test("Campsite ambience at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.addInitScript(() => {
      const Original = window.AudioContext;
      window.AudioContext = class extends Original {
        constructor(opts?: AudioContextOptions) {
          super(opts);
          const report = () =>
            (document.documentElement.dataset.sound = this.state);
          report();
          this.addEventListener("statechange", report);
        }
      };
    });
    await page.evaluate(() => {
      sessionStorage.setItem("test-fireside", "1");
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("chat.view");
      localStorage.removeItem("creation.mode");
    });
    await page.reload();
    const settings = page.getByLabel("Campsite settings");
    const scene = page.locator(".camp-backdrop");
    await settings.click();
    await expect(page.locator("html")).not.toHaveAttribute("data-sound", /./);
    await expect(scene.locator(".camp-meteor")).toHaveCount(1);
    await page.getByLabel("Lighting · night").click();
    await expect(scene.locator(".camp-flock")).toBeVisible();
    await expect(scene).toHaveAttribute("data-day", "true");
    await page.getByLabel("Rain", { exact: true }).click();
    await expect(scene.locator(".camp-flock")).toHaveCount(0);
    await expect(scene).toHaveAttribute("data-rain", "true");
    await page.getByLabel("Camp sounds · off").click();
    await expect(page.locator("html")).toHaveAttribute("data-sound", "running");
    await page.screenshot({ path: info.outputPath("day.png") });
    await page.getByLabel("Camp sounds · fire").click();
    await page.getByLabel("Camp sounds · forest").click();
    await expect(page.locator("html")).toHaveAttribute("data-sound", "closed");
    await page.reload();
    await expect(scene).toHaveAttribute("data-day", "true");
    await expect(scene).toHaveAttribute("data-rain", "true");
    await expect(page.locator("html")).not.toHaveAttribute("data-sound", /./);
    await settings.click();
    await page.getByLabel("Snow", { exact: true }).click();
    await expect(scene).toHaveAttribute("data-snow", "true");
    await expect(scene).toHaveAttribute("data-rain", "false");
    await expect(page.locator(".camp-snow")).toBeVisible();
    await page.screenshot({ path: info.outputPath("snow.png") });
    await page.clock.setFixedTime(new Date(2026, 1, 1, 18, 20, 0));
    await page.getByLabel("Lighting · day").click();
    await expect(scene).toHaveAttribute("data-twilight", "true");
    const changing = page.getByLabel("Changing weather");
    await changing.click();
    await expect(changing).toHaveAttribute("aria-pressed", "true");
    await expect(changing).toBeInViewport();
    await page.screenshot({ path: info.outputPath("dusk.png") });
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Snow", { exact: true })).toBeHidden();
    await page.getByLabel("More tools", { exact: true }).click();
    await expect(page.getByLabel("Show system load")).toBeInViewport();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect
      .poll(() =>
        scene.evaluate((el) => el.getAnimations({ subtree: true }).length),
      )
      .toBe(0);
  });
for (const width of [580, 1440]) {
  test(
    "Fireside journal search and pagination at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        sessionStorage.setItem("test-fireside", "1");
        localStorage.removeItem("chat.view");
        localStorage.setItem(
          "priorChats",
          JSON.stringify(
            Array.from({ length: 42 }, (_, i) => ({
              id: "h-" + i,
              title: "Cave " + i,
              archived: i === 41,
              messages:
                i === 0
                  ? [
                      {
                        role: "assistant",
                        content: "Old journal entry",
                        timestamp: 1e17,
                      },
                    ]
                  : [],
            })),
          ),
        );
        localStorage.setItem(
          "takes",
          JSON.stringify(
            Array.from({ length: 15 }, (_, i) => ({
              id: i + 1,
              prompt: "Wind " + i,
              seconds: 4,
              kind: "sfx",
              seed: i,
              elapsed: 1,
              created: 1,
            })),
          ),
        );
      });
      await page.reload();
      await page.getByRole("button", { name: "Journal", exact: true }).click();
      const journal = page.getByRole("region", { name: "Journal" });
      const search = journal.getByLabel("Search journal");
      await journal.getByLabel("Next page").click();
      await expect(journal.getByText("Cave 12", { exact: true })).toBeVisible();
      const searchTop = (await search.boundingBox())!.y;
      await search.fill("CAVE 41");
      await expect(
        journal.getByText("Archived", { exact: true }),
      ).toBeVisible();
      await expect(journal.getByLabel("Next page")).toHaveCount(0);
      expect(
        Math.abs((await search.boundingBox())!.y - searchTop),
      ).toBeLessThan(2);
      await search.fill("");
      await journal.getByLabel("Creations", { exact: true }).click();
      await journal.getByLabel("Creation type").selectOption("Audio");
      await expect(
        journal.getByText("Wind 0", { exact: true }),
      ).toBeInViewport();
      await page.screenshot({ path: info.outputPath("journal-audio.png") });
      await journal.getByLabel("Next page").click();
      await expect(
        journal.getByText("Wind 14", { exact: true }),
      ).toBeInViewport();
      await journal.getByLabel("Previous page").click();
      await search.fill("Wind 13");
      await expect(
        journal.getByText("Wind 13", { exact: true }),
      ).toBeInViewport();
      await expect(journal.getByText("Wind 0", { exact: true })).toHaveCount(0);
      await search.fill("Unmatched");
      await expect(journal.getByText("No matches in audio.")).toBeVisible();
      await search.fill("");
      await journal.getByLabel("Chats", { exact: true }).click();
      await journal.getByText("Cave 0", { exact: true }).click();
      await expect(
        page.getByText("Old journal entry", { exact: true }),
      ).toBeVisible();
    },
  );
  test("Fireside journal and map at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => {
      sessionStorage.setItem("test-fireside", "1");
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("chat.view");
      localStorage.removeItem("creation.mode");
    });
    await page.reload();
    const input = page.getByLabel("Message Ashkeeper");
    await input.fill("Make a three floor house map");
    await input.press("Enter");
    const map = page.locator("[data-map-scroll]");
    await expect(map).toBeVisible();
    await map.scrollIntoViewIfNeeded();
    await expect(map).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator(".camp-backdrop")).toHaveAttribute(
      "data-presenting",
      "map",
    );
    await page.screenshot({ path: info.outputPath("map.png") });
    await input.fill("Keep this draft");
    await page.getByRole("button", { name: "Journal", exact: true }).click();
    const journal = page.getByRole("region", { name: "Journal" });
    await expect(journal).toBeInViewport();
    await expect(input).toBeHidden();
    await expect(journal.getByLabel("Close journal")).toBeFocused();
    await checkFormControls(journal);
    const search = journal.getByLabel("Search journal");
    await search.focus();
    await checkFormControls(journal);
    await page.screenshot({ path: info.outputPath("journal.png") });
    await journal.getByLabel("Projects", { exact: true }).click();
    await expect(journal.getByText("Manage projects")).toBeVisible();
    await journal.getByLabel("Creations", { exact: true }).click();
    await checkFormControls(journal);
    await journal.getByLabel("Creation type").focus();
    await checkFormControls(journal);
    await expect(journal.getByText("Open Studio")).toBeVisible();
    await expect(
      journal.getByRole("button", { name: /House · Connected/ }),
    ).toBeVisible();
    await expect(journal.getByText("Open Canvas")).toBeVisible();
    expect(
      await journal.evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThan(2);
    await page.keyboard.press("Escape");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Keep this draft");
    await input.fill("Open my journal");
    await input.press("Enter");
    await expect(journal).toBeVisible();
    await journal.getByLabel("Close journal").click();
    await expect(map).toBeVisible();
    await page.getByRole("button", { name: "Journal", exact: true }).click();
    await journal.getByLabel("Creations", { exact: true }).click();
    await journal.getByRole("button", { name: /House · Connected/ }).click();
    await expect(journal).toBeHidden();
    await expect(map).toBeInViewport();
  });
}

test("Explicit stop survives restart without another render", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("creation.mode");
    localStorage.setItem("art", '["dreamshaper"]');
    localStorage.setItem("waitRender", "yes");
  });
  await page.reload();
  const field = page.getByLabel("Message Ashkeeper");
  await field.fill("Top down house");
  await field.press("Enter");
  await expect(page.getByAltText("Live image draft")).toBeVisible();
  await page.getByRole("button", { name: "Stop generation" }).click();
  await expect(page.getByText("Retry remaining")).toBeVisible();
  await page.evaluate(() => localStorage.removeItem("render"));
  await page.reload();
  await expect(page.getByText("Review paused plan")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("render"))).toBeNull();
});

for (const width of [580, 1440])
  test("Fireside long chat navigation at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      sessionStorage.setItem("test-fireside", "1");
      localStorage.removeItem("chat.view");
      localStorage.setItem(
        "priorChats",
        JSON.stringify([
          {
            id: "long",
            title: "Long chat",
            messages: Array.from({ length: 240 }, (_, i) => ({
              role: i % 2 ? "assistant" : "user",
              content: "Entry " + i,
              timestamp: 1700000000000 + i,
            })),
          },
        ]),
      );
    });
    await page.reload();
    await page.getByLabel("Journal", { exact: true }).click();
    await page.getByText("Long chat", { exact: true }).click();
    const list = page.locator("[data-transcript]");
    await expect(list.locator('[data-message="239"]')).toBeInViewport();
    await expect(list.locator("[data-message]")).toHaveCount(60);
    await list.evaluate((e) => (e.scrollTop = 0));
    await expect(list.locator('[data-message="150"]')).toHaveCount(1);
    await expect(list.locator('[data-message="180"]')).toBeInViewport();
    await list
      .getByRole("button", { name: "Earlier messages" })
      .evaluate((e) => (e as HTMLButtonElement).click());
    await expect(list.locator('[data-message="120"]')).toHaveCount(1);
    await list.getByRole("button", { name: "Latest", exact: true }).click();
    await expect(list.locator('[data-message="239"]')).toBeInViewport();
    await expect(list.locator("[data-message]")).toHaveCount(60);
    await list.evaluate((e) => (e.scrollTop = 0));
    await expect(list.locator('[data-message="150"]')).toHaveCount(1);
    const input = page.getByLabel("Message Ashkeeper");
    await input.fill("Hi, how is your evening?");
    await input.press("Enter");
    await expect(
      list.getByText("Example reply", { exact: true }),
    ).toBeInViewport();
  });
test("Fireside Journal finds an older message and returns to a new reply", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    localStorage.removeItem("chat.view");
    localStorage.setItem(
      "priorChats",
      JSON.stringify([
        {
          id: "long",
          title: "Long chat",
          messages: Array.from({ length: 240 }, (_, i) => ({
            role: i % 2 ? "assistant" : "user",
            content: "Entry " + i,
            timestamp: 1700000000000 + i,
          })),
        },
        { id: "second", title: "Other chat", messages: [] },
      ]),
    );
  });
  await page.reload();
  await page.getByLabel("Journal", { exact: true }).click();
  const journal = page.getByRole("region", { name: "Journal" });
  await expect(journal.getByText("Other chat")).toBeVisible();
  await journal.getByLabel("Search journal").fill("Entry 83");
  await expect(journal.getByText("Other chat")).toHaveCount(0);
  await journal.getByText("Long chat", { exact: true }).click();
  const list = page.locator("[data-transcript]");
  await expect(list.locator('[data-message="83"]')).toBeInViewport();
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Hi again");
  await input.press("Enter");
  await expect(
    list.getByText("Example reply", { exact: true }),
  ).toBeInViewport();
});
test("Fireside automatically rests on battery and respects overrides", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("testBattery", "yes");
    localStorage.removeItem("chat.view");
  });
  await page.reload();
  const scene = page.locator(".camp-backdrop");
  await expect(page.getByRole("main")).toHaveAttribute("data-economy", "true");
  await expect(scene).toBeVisible();
  expect(
    await scene.evaluate((n) => n.getAnimations({ subtree: true }).length),
  ).toBe(0);
  await page.evaluate(() => localStorage.setItem("appearance.energy", "Full"));
  await page.reload();
  await expect(page.getByRole("main")).toHaveAttribute("data-economy", "false");
  await expect
    .poll(() =>
      scene.evaluate((n) => n.getAnimations({ subtree: true }).length),
    )
    .toBeGreaterThan(0);
});
test("Fireside rests after inactivity and wakes on input", async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("testBattery", "no");
    localStorage.removeItem("chat.view");
    localStorage.setItem("appearance.energy", "Automatic");
  });
  await page.clock.install();
  await page.reload();
  const main = page.getByRole("main");
  await expect(page.locator(".camp-keeper")).toBeVisible();
  await page.clock.fastForward(30000);
  await page.mouse.move(350, 150);
  await page.clock.fastForward(20000);
  await expect(main).toHaveAttribute("data-economy", "false");
  await page.clock.fastForward(30000);
  await expect(main).toHaveAttribute("data-economy", "true");
  await expect(page.locator(".ck-doze")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(main).toHaveAttribute("data-economy", "false");
  await expect(page.locator(".ck-doze")).toHaveCount(0);
});
test("Fireside performance sample", async ({ page, browserName }) => {
  test.skip(
    !process.env.ASHKEEPER_BENCH || browserName !== "chromium",
    "Run explicitly on a production preview",
  );
  await page.evaluate(
    (on) => sessionStorage.setItem("testBattery", on ? "yes" : "no"),
    process.env.ASHKEEPER_ECO === "yes",
  );
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("chat.view");
    localStorage.removeItem("creation.mode");
  });
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  await expect(page.locator(".camp-keeper")).toBeVisible();
  await page.evaluate(() =>
    localStorage.setItem(
      "priorChats",
      JSON.stringify([
        {
          id: "long",
          title: "Long conversation",
          messages: Array.from({ length: 120 }, (_, i) => [
            {
              role: "user",
              timestamp: 1700100000000 + i * 10000,
              content: "Describe site " + i,
            },
            {
              role: "assistant",
              timestamp: 1700100002000 + i * 10000,
              content:
                "**Site " +
                i +
                "** is a quiet clearing. A trail winds through the pines.",
            },
          ]).flat(),
        },
      ]),
    ),
  );
  await page.reload();
  await page.getByLabel("Journal", { exact: true }).click();
  await page
    .getByRole("button", { name: "Long conversation", exact: true })
    .click();
  await expect(page.locator('[data-message="239"]')).toBeVisible();
  expect(await page.locator("[data-message]").count()).toBeLessThanOrEqual(60);
  await input.fill("Draft ");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const metrics = async () =>
    Object.fromEntries(
      (await cdp.send("Performance.getMetrics")).metrics.map((m) => [
        m.name,
        m.value,
      ]),
    );
  if (process.env.ASHKEEPER_REST === "yes") {
    await expect(page.getByRole("main")).toHaveAttribute(
      "data-economy",
      "true",
      { timeout: 49000 },
    );
  }
  const start = await metrics();
  const sample = await page.evaluate(async () => {
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
    const times = [];
    let last = await frame();
    const t = last;
    while (last - t < 4600) {
      const next = await frame();
      times.push(next - last);
      last = next;
    }
    return {
      p95: Math.round(
        [...times].sort((a, b) => a - b)[Math.floor(times.length * 0.95)],
      ),
      fps: Math.round((1000 * times.length) / (last - t)),
      slow: times.filter((x) => x > 34).length,
      active: document.getAnimations().filter((a) => a.playState === "running")
        .length,
      rows: document.querySelectorAll("[data-message]").length,
      nodes: document.querySelectorAll(".camp-backdrop *").length,
    };
  });
  const idle = await metrics();
  await input.focus();
  await page.keyboard.type(
    "Draw me a quiet campsite under the stars, with an owl watching.",
  );
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  const end = await metrics();
  console.log(
    "CampSample",
    JSON.stringify({
      ...sample,
      idleMainMsPerSec: Math.round(
        (1000 * (idle.TaskDuration - start.TaskDuration)) /
          (idle.Timestamp - start.Timestamp),
      ),
      typingMainMs: Math.round(1000 * (end.TaskDuration - idle.TaskDuration)),
      heapMB: Math.round(end.JSHeapUsedSize / 1048576),
    }),
  );
  await expect(input).toHaveValue(/owl watching/);
});
test("Fireside optional creation recall", async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("chat.view");
    localStorage.removeItem("creation.mode");
  });
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  async function recall() {
    await page.getByLabel("Journal", { exact: true }).click();
    await page.getByLabel("Creations", { exact: true }).click();
    const toggle = page.getByRole("button", { name: /Remember new creations/ });
    return toggle;
  }
  const opt = await recall();
  await expect(opt).toHaveAttribute("aria-pressed", "false");
  await opt.click();
  await page.keyboard.press("Escape");
  await input.fill("What color was my owl?");
  await input.press("Enter");
  await expect(page.getByText("Example reply", { exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("lastRequest")))
    .toContain("blue owl watching");
  await (await recall()).click();
  await page.keyboard.press("Escape");
  await input.fill("What color is that owl again?");
  await input.press("Enter");
  await expect(page.getByText("Example reply", { exact: true })).toHaveCount(2);
  expect(
    await page.evaluate(() => localStorage.getItem("lastRequest")),
  ).not.toContain("blue owl watching");
});

for (const width of [580, 1440])
  test(
    "Fireside image models and city routing at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        sessionStorage.setItem("test-fireside", "1");
        sessionStorage.setItem("useDefaults", "yes");
        localStorage.removeItem("chat.view");
        localStorage.removeItem("creation.mode");
        localStorage.setItem("art", '["dreamshaper","turbo"]');
      });
      await page.reload();
      const menu = page.getByRole("button", {
        name: "Qwen 3.5 2B",
        exact: true,
      });
      await menu.click();
      const images = page.getByRole("menuitem", {
        name: "Images",
        exact: true,
      });
      await images.click();
      const turbo = page.getByRole("menuitemradio", { name: "SD-Turbo" });
      await expect(turbo).toBeInViewport({ ratio: 0.98 });
      await page.screenshot({ path: info.outputPath("choices.png") });
      await turbo.click();
      await page.reload();
      const input = page.getByLabel("Message Ashkeeper");
      await page.evaluate(() =>
        localStorage.setItem(
          "rewrite",
          JSON.stringify({
            subject: "city",
            details: "winding streets lined with red roofs, market square",
          }),
        ),
      );
      await input.fill("Generate a top-down map of a city");
      await input.press("Enter");
      const last = () =>
        page.evaluate(() =>
          JSON.parse(localStorage.getItem("render") ?? "null"),
        );
      await expect.poll(last).toMatchObject({
        variant: "turbo",
        preset: "Overhead illustration",
        prompt: expect.stringMatching(/city/i),
      });
      const first = await last();
      expect(first.prompt).toContain("winding streets");
      expect(first.controls.reference).toBeTruthy();
      await (
        await import("node:fs/promises")
      ).writeFile(
        info.outputPath("guide.png"),
        Buffer.from(first.controls.reference, "base64"),
      );
      await info.attach("layout", {
        body: Buffer.from(first.controls.reference, "base64"),
        contentType: "image/png",
      });
      await expect(page.getByText("Draw on map", { exact: true })).toHaveCount(
        0,
      );
      await page.getByRole("button", { name: /Try DreamShaper/ }).click();
      await expect.poll(last).toMatchObject({
        variant: "dreamshaper",
        seed: first.seed,
        prompt: first.prompt,
      });
      await expect(
        page.getByRole("button", { name: /Try SD-Turbo/ }),
      ).toBeVisible();
      expect(
        await page.evaluate(() =>
          localStorage.getItem("creation.engine.image"),
        ),
      ).toBe("turbo");
      await page
        .getByRole("button", { name: "Regenerate", exact: true })
        .last()
        .click();
      await expect
        .poll(last)
        .toMatchObject({ variant: "turbo", preset: "Overhead illustration" });
      expect((await last()).seed).not.toEqual(first.seed);
    },
  );

for (const width of [580, 1440])
  test(
    "Fireside editable atlas and raw prompt option at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        sessionStorage.setItem("test-fireside", "1");
        sessionStorage.setItem("useDefaults", "yes");
        localStorage.removeItem("chat.view");
        localStorage.removeItem("creation.mode");
        localStorage.setItem("art", '["dreamshaper"]');
      });
      await page.reload();
      const input = page.getByLabel("Message Ashkeeper");
      await input.fill("Make a playable walled city map with a river");
      await input.press("Enter");
      const map = page.getByRole("img", { name: "City · Connected" });
      await expect(map).toBeVisible();
      await page.waitForTimeout(900);
      await map.screenshot({ path: info.outputPath("atlas.png") });
      await expect(
        page.getByText("Draw on map", { exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Qwen 3.5 2B", exact: true })
        .click();
      await page.getByRole("menuitem", { name: "Images", exact: true }).click();
      const refine = page.getByRole("menuitemcheckbox", {
        name: "Refine prompts",
      });
      await expect(refine).toBeChecked();
      await refine.focus();
      await expect(refine).toBeFocused();
      await refine.press("Enter");
      await input.fill("Generate a top-down map of a city");
      await input.press("Enter");
      await expect
        .poll(() => page.evaluate(() => localStorage.getItem("render")))
        .toBeTruthy();
      const result = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("render")!),
      );
      expect(result.controls.reference).toBeUndefined();
      expect(result.prompt).toContain("top-down map of a city");
    },
  );

for (const width of [580, 1440])
  test("Fireside compare and zoom at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate(() => {
      sessionStorage.setItem("test-fireside", "1");
      sessionStorage.setItem("useDefaults", "yes");
      localStorage.removeItem("chat.view");
      localStorage.removeItem("creation.mode");
      const canvas = document.createElement("canvas");
      canvas.width = 500;
      canvas.height = 500;
      const ctx = canvas.getContext("2d")!;
      const messages = [1, 2].map((n) => {
        ctx.fillStyle = n === 1 ? "#ff7844" : "#7952ac";
        ctx.fillRect(0, 0, 500, 500);
        const thumb = canvas.toDataURL();
        localStorage.setItem("art-" + n, thumb.split(",")[1]);
        return {
          role: "assistant",
          content: "",
          tool: true,
          media: { kind: "image", id: n, prompt: "Cottage " + n, seed: n },
          images: [{ id: String(n), name: "drawing", thumb }],
        };
      });
      localStorage.setItem(
        "priorChats",
        JSON.stringify([{ id: "art", title: "Art", messages }]),
      );
    });
    await page.reload();
    const input = page.getByLabel("Message Ashkeeper");
    await expect(input).toBeVisible();
    await page.getByLabel("Journal", { exact: true }).click();
    await page
      .getByRole("region", { name: "Journal" })
      .getByText("Art", { exact: true })
      .click();
    const last = page.locator('[data-creation="image"]').last();
    await last.getByRole("button", { name: "Compare", exact: true }).click();
    const compare = last.getByRole("region", { name: "Compare drawings" });
    await expect(compare.locator("img")).toHaveCount(2);
    await page.waitForTimeout(600);
    await page.screenshot({ path: info.outputPath("compare.png") });
    await compare.getByRole("button", { name: "Earlier" }).click();
    await expect(compare.locator("img")).toHaveCount(1);
    await compare.getByRole("button", { name: "Current" }).click();
    await expect(compare.getByAltText("Cottage 2")).toBeVisible();
    await last.getByRole("button", { name: "Close comparison" }).click();
    const view = last.getByRole("button", { name: "View image fullscreen" });
    await view.click();
    const viewer = page.getByRole("dialog", { name: "Fullscreen image" });
    await expect(viewer.getByAltText("Cottage 2")).toBeVisible();
    await viewer.getByRole("button", { name: "Zoom in" }).click();
    await expect(viewer.getByText("150%")).toBeVisible();
    await page.keyboard.press("0");
    await expect(viewer.getByText("100%")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(view).toBeFocused();
    const expand = last.getByTitle("Enlarge image in chat");
    await expand.click();
    await expect(last.getByTitle("Reduce image")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await last.getByRole("button", { name: "Edit image", exact: true }).click();
    await last.getByLabel("Close image editor").click();
    await input.fill("Make a three floor house map");
    await input.press("Enter");
    const map = page.getByTitle("Enlarge map in chat");
    await map.click();
    const big = page.getByTitle("Reduce map");
    await expect(big.locator("canvas")).toHaveAttribute("width", "768");
    await big.click();
    await expect(map.locator("canvas")).toHaveAttribute("width", "384");
    const fullMap = page.getByRole("button", { name: "View map fullscreen" });
    await fullMap.click();
    const frame = page.getByRole("dialog", { name: "Fullscreen map" });
    await expect(frame.locator("canvas")).toBeVisible();
    await page.keyboard.press("=");
    await expect(frame.getByText("150%")).toBeVisible();
    await page.screenshot({ path: info.outputPath("fullscreen.png") });
    await frame.getByRole("button", { name: "Close fullscreen" }).click();
    await expect(fullMap).toBeFocused();
    await expect(input).toBeInViewport();
  });

test("Streaming cost sample", async ({ page, browserName }) => {
  test.skip(
    !process.env.ASHKEEPER_BENCH || browserName !== "chromium",
    "Run with the production benchmark",
  );
  await page.setViewportSize({ width: 1440, height: 860 });
  const length = process.env.ASHKEEPER_LONG === "yes" ? 2400 : 240;
  await page.evaluate((length) => {
    sessionStorage.setItem("measure-stream", "1");
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("chat.view");
    localStorage.removeItem("creation.mode");
    localStorage.setItem(
      "priorChats",
      JSON.stringify([
        {
          id: "long",
          title: "Long chat",
          messages: Array.from({ length }, (_, i) => ({
            role: i % 2 ? "assistant" : "user",
            content: "Entry " + i,
            timestamp: 1700000000000 + i,
          })),
        },
      ]),
    );
  }, length);
  await page.reload();
  await page.getByLabel("Journal", { exact: true }).click();
  await page.getByText("Long chat", { exact: true }).click();
  await expect(
    page.locator('[data-message="' + (length - 1) + '"]'),
  ).toBeVisible();
  const field = page.getByLabel("Message Ashkeeper");
  await field.fill("Explain the lighthouse");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const stats = async () =>
    Object.fromEntries(
      (await cdp.send("Performance.getMetrics")).metrics.map((m) => [
        m.name,
        m.value,
      ]),
    );
  const start = await stats();
  await field.press("Enter");
  await expect(
    page.locator('[data-message="' + (length + 1) + '"]'),
  ).toContainText("Firelight 99");
  const end = await stats();
  expect(await page.locator("[data-message]").count()).toBeLessThanOrEqual(60);
  console.log(
    "StreamSample",
    JSON.stringify({
      length,
      mainMs: Math.round((end.TaskDuration - start.TaskDuration) * 1000),
      scriptMs: Math.round((end.ScriptDuration - start.ScriptDuration) * 1000),
      layoutMs: Math.round((end.LayoutDuration - start.LayoutDuration) * 1000),
    }),
  );
});

test("Fireside reasoning checks the actual render with an installed vision adapter", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("useDefaults", "yes");
    sessionStorage.setItem("checkVision", "yes");
    localStorage.removeItem("chat.view");
    localStorage.removeItem("creation.mode");
    localStorage.setItem("art", '["dreamshaper"]');
    localStorage.setItem("adapter", "yes");
  });
  await page.reload();
  const reasoning = page.getByRole("switch", { name: "Reasoning" });
  if (!(await reasoning.isChecked())) await reasoning.click();
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Generate a top-down map of a city");
  await input.press("Enter");
  await expect(page.getByText("Possible mismatch")).toBeVisible();
  await expect(
    page.getByText("The river appears to be missing."),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: /map of a city/ })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("savedVision") ?? "null",
          )?.messages.at(-1)?.media?.check?.match,
      ),
    )
    .toBe(false);
});

test("Fireside Fix it keeps the original and uses a single reviewed correction", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("useDefaults", "yes");
    sessionStorage.setItem("checkVision", "yes");
    localStorage.removeItem("chat.view");
    localStorage.removeItem("creation.mode");
    localStorage.setItem("art", '["dreamshaper","turbo"]');
    localStorage.setItem("adapter", "yes");
  });
  await page.reload();
  const reasoning = page.getByRole("switch", { name: "Reasoning" });
  if (!(await reasoning.isChecked())) await reasoning.click();
  const field = page.getByLabel("Message Ashkeeper");
  await field.fill("Generate a top-down map of a city with a river");
  await field.press("Enter");
  const fix = page.getByRole("button", { name: "Fix it", exact: true });
  await expect(fix).toBeEnabled();
  await page.evaluate(() => {
    localStorage.setItem(
      "rewrite",
      JSON.stringify({
        subject: "city",
        details: "visible blue river across the city center",
      }),
    );
  });
  await fix.click();
  await expect(page.locator('[data-creation="image"]')).toHaveCount(2);
  const gallery = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("gallery") ?? "[]"),
  );
  expect(gallery).toHaveLength(2);
  expect(gallery[0].request.prompt).toContain("visible blue river");
  expect(gallery[0].request.prompt).not.toContain("missing");
  expect(gallery[0].request.variant).toBe(gallery[1].request.variant);
  expect(gallery[0].request.controls.reference).toBeTruthy();
  expect(gallery[0].request.seed).not.toBe(gallery[1].request.seed);
});

test("Fireside restores follow-ups paused and can undo a cancellation", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("creation.mode");
    localStorage.setItem(
      "priorChats",
      JSON.stringify([
        {
          id: "stored109",
          title: "Unfinished story",
          messages: [
            { role: "user", content: "A story" },
            { role: "assistant", content: "Start here" },
          ],
        },
      ]),
    );
    localStorage.setItem(
      "ashkeeper.draft.queue.stored109",
      JSON.stringify([{ key: "msg", text: "Finish the story" }]),
    );
  });
  await page.reload();
  await page.getByText("Unfinished story", { exact: true }).first().click();
  const resume = page.getByLabel("Resume messages");
  await expect(resume).toBeVisible();
  await expect(page.getByText("Example reply")).toHaveCount(0);
  await page.getByLabel("Cancel queued message 1").click();
  await page.getByText("Undo canceled message").click();
  await resume.click();
  await expect(page.getByText("Example reply")).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(() =>
        localStorage.getItem("ashkeeper.draft.queue.stored109"),
      ),
    )
    .toBeNull();
});
test("Fireside temporary undo and redo stay in memory", async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("creation.mode");
  });
  await page.reload();
  await page.getByLabel("Temporary chat").click();
  const input = page.getByLabel("Message Ashkeeper");
  async function send(text: string) {
    await input.fill(text);
    await input.press("Enter");
  }
  await page.evaluate(() => sessionStorage.setItem("skipRequestRecorder", "1"));
  await send("Private first");
  const reply = page.getByText("Example reply", { exact: true });
  await expect(reply).toHaveCount(1);
  await send("Private second");
  await expect(reply).toHaveCount(2);
  await send("Undo last turn");
  await expect(reply).toHaveCount(1);
  await send("Redo last turn");
  await expect(reply).toHaveCount(2);
  expect(
    await page.evaluate(() => sessionStorage.getItem("ipc")),
  ).not.toContain("save_chat");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "Private second",
  );
});
test("Fireside recovery skips completed images in a multi-step plan", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("creation.mode");
    localStorage.setItem("art", '["dreamshaper"]');
    localStorage.setItem(
      "work..pending-plan",
      JSON.stringify({
        jobId: "early2",
        interrupted: true,
        resumeSteps: true,
        request: "Blue gate and Red door",
        tasks: ["Blue gate", "Red door"].map((prompt) => ({
          type: "image",
          seconds: 1,
          prompt,
        })),
        done: [{ content: "First result" }],
      }),
    );
  });
  await page.reload();
  await expect(page.getByText("Review finished plan")).toBeVisible();
  const gallery = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("gallery") ?? "[]"),
  );
  expect(gallery).toHaveLength(1);
  expect(gallery[0].request.prompt).toContain("Red door");
});

test("Fireside composes for the image made during the same request", async ({
  page,
}) => {
  await page.evaluate(() => {
    sessionStorage.setItem("test-fireside", "1");
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.removeItem("chat.view");
    localStorage.removeItem("creation.mode");
    localStorage.setItem("art", '["dreamshaper"]');
  });
  await page.reload();
  const field = page.getByLabel("Message Ashkeeper");
  await field.fill("Draw a misty port and score it");
  await field.press("Enter");
  await expect(page.getByLabel("Generated audio")).toBeVisible();
  await expect(page.getByRole("img", { name: /misty port/i })).toBeVisible();
  const take = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("take") ?? "null"),
  );
  expect(take.prompt).toContain("misty port");
  expect(take.prompt).toContain("soft instrumental");
});

test("Check answer keeps the draft out of chat", async ({ page }) => {
  const box = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await box.fill("/check How many wings does a bee have?");
  await box.press("Enter");
  await expect(page.getByText("Example reply", {exact:true})).toHaveCount(1);
  const request = await page.evaluate(() => JSON.parse(localStorage.getItem("lastRequest")!));
  expect(request.messages.at(-1).content).toContain('Draft (may be partial): "Example reply"');
  expect(request.messages.at(-1).content).toMatch(/How many wings does a bee have\?$/);
});

test("Specialists check and revise a team request in order", async ({ page }) => {
  const box = page.getByRole("textbox", { name: "Message Ashkeeper" });
  await box.fill("/team Write a short Python function");
  await box.press("Enter");
  await page.getByRole("button", { name: "Run plan" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("savedVision") ?? "null")?.messages.length)).toBe(8);
  const request = await page.evaluate(() => JSON.parse(localStorage.getItem("lastRequest")!));
  const content = request.messages.at(-1).content;
  expect(content).toContain("Step 2 · Developer");
  expect(content).toContain("Step 3 · Researcher");
  expect(content).toContain("Deliver a self-contained final answer");
});

test("Organise attached documents before asking about code", async ({ page }) => {
  await page.locator("input[type=file]").setInputFiles(["one", "two", "three"].map((item) => ({
    name: item + ".ts", mimeType: "text/plain", buffer: Buffer.from("header\n" + item + " content"),
  })));
  await page.getByText(/Preview excerpts/).click();
  await page.getByRole("button", {name:"Move three.ts up"}).click();
  await page.getByRole("button", {name:"Remove one.ts from request"}).click();
  const box = page.getByRole("textbox", {name:"Message Ashkeeper"});
  await box.fill("Compare line 2");
  await box.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  const sent = await page.evaluate(() => JSON.parse(localStorage.getItem("lastRequest")!).messages.at(-1).content);
  expect(sent).toMatch(/three content[\s\S]+two content/);
  expect(sent).not.toContain("one content");
});
test("Synthetic display picker pauses before attaching even a single screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 580, height: 520 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 200;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#3485ed";
    context.fillRect(0, 0, 320, 200);
    Object.defineProperty(navigator, "mediaDevices", { value: {} });
    Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", {
      value: async (options: DisplayMediaStreamOptions) => {
        if (options.audio !== false) throw Error("Unexpected audio");
        const stream = canvas.captureStream(10);
        const track = stream.getTracks()[0];
        const stop = track.stop.bind(track);
        track.stop = () => {
          stop();
          sessionStorage.setItem("observedStop", track.readyState);
        };
        const refresh = window.setInterval(() => {
          context.fillRect(0, 0, 320, 200);
          if (
            stream.getTracks().every((track) => track.readyState === "ended")
          ) {
            clearInterval(refresh);
            sessionStorage.setItem("ended", "yes");
          }
        }, 100);
        return stream;
      },
    });
  });
  await page.getByRole("button", { name: "Create and explore" }).click();
  await page.getByRole("button", { name: "Screenshot", exact: true }).click();
  const review = page.getByRole("dialog", { name: "Review screenshot" });
  await expect(review).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("observedStop")))
    .toBe("ended");
  await expect
    .poll(() =>
      review
        .locator("canvas")
        .evaluate(
          (preview: HTMLCanvasElement) =>
            Array.from(
              preview.getContext("2d")!.getImageData(10, 10, 1, 1).data,
            )[2],
        ),
    )
    .toBeGreaterThan(180);
  await expect(
    page.getByRole("button", { name: "Remove image 1" }),
  ).toHaveCount(0);
  await review.getByRole("button", { name: "Attach screenshot" }).click();
  await expect(
    page.getByRole("button", { name: "Remove image 1" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("lastRequest")),
  ).toBeNull();
});

async function openCodeWorkshop(page: import("@playwright/test").Page) {
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("Fix addition on line 2");
  await page.locator("form input[type=file]").setInputFiles([
    {
      name: "math.ts",
      mimeType: "text/plain",
      buffer: Buffer.from("function add(a,b) {\n  return a - b;\n}\n"),
    },
    {
      name: "math.test.ts",
      mimeType: "text/plain",
      buffer: Buffer.from("assert(add(2, 3) === 5);"),
    },
  ]);
  await page.getByRole("button", { name: "Code workshop" }).click();
  const workshop = page.getByRole("dialog", { name: "Code workshop" });
  await expect(workshop.getByLabel("Source lines")).toContainText(
    "2 |   return a - b;",
  );
  return workshop;
}
for (const width of [580, 1440]) {
  test(
    "Code workshop shared form controls and local review at " + width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      await page.evaluate(() => {
        const api = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (
                cmd: string,
                args: {
                  request: { messages: { content: string }[] };
                  tokens: { onmessage: (text: string) => void };
                  data: string;
                  kind: string;
                },
              ) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        const invoke = api.invoke;
        let edits = 0;
        api.invoke = async (cmd, args) => {
          if (cmd === "export_media") {
            if (args.kind !== "zip" || !atob(args.data).startsWith("PK"))
              throw Error("Not a ZIP");
            return true;
          }
          if (cmd !== "reply") return invoke(cmd, args);
          const brief = JSON.parse(args.request.messages[1].content);
          if (!brief.readOnlyReference?.lines?.includes("assert(add"))
            throw Error("Missing requested context");
          if (brief.candidate)
            args.tokens.onmessage("Try positive and negative inputs.");
          else if (!brief.draftPlan)
            args.tokens.onmessage("Replace subtraction on line 2.");
          else if (!edits++) args.tokens.onmessage("malformed");
          else
            args.tokens.onmessage(
              JSON.stringify({
                edits: [
                  {
                    line: 2,
                    before: "  return a - b;",
                    after: "  return a + b;",
                  },
                ],
              }),
            );
          return { truncated: false };
        };
      });
      const workshop = await openCodeWorkshop(page);
      await checkFormControls(workshop);
      for (const name of [
        "Coding goal",
        "Focus line",
        "Source file",
        "Read-only reference",
      ]) {
        await workshop.getByLabel(name).focus();
        await checkFormControls(workshop);
      }
      await workshop.getByLabel("Read-only reference").selectOption("1");
      await workshop
        .getByRole("button", { name: "Plan, edit and review" })
        .click();
      await expect(
        workshop.getByText("Try positive and negative inputs."),
      ).toBeVisible();
      await expect(workshop.getByText(/First attempt/)).toBeVisible();
      await checkFormControls(workshop, true);
      const pick = workshop.getByLabel("Include line 2");
      await pick.focus();
      await checkFormControls(workshop, true);
      await pick.uncheck();
      await expect(
        workshop.getByText("Select at least one change."),
      ).toBeVisible();
      await expect(workshop.getByText("Save revised copy as ZIP")).toHaveCount(
        0,
      );
      await pick.check();
      await workshop.getByText("Revise line 2").click();
      const replacement = workshop.getByLabel("Replacement for line 2");
      await checkFormControls(workshop);
      await replacement.focus();
      await checkFormControls(workshop);
      await replacement.fill("  return a + b + 0;");
      await expect(
        workshop.getByText("Try positive and negative inputs."),
      ).toHaveCount(0);
      await page.screenshot({ path: info.outputPath("code-review.png") });
      await workshop
        .getByRole("button", { name: "Save revised copy as ZIP" })
        .click();
      await expect(workshop.getByText("Saved revised copy.")).toBeVisible();
      await workshop
        .getByRole("button", { name: "Continue from revised copy" })
        .click();
      const lines = workshop.getByLabel("Source lines");
      await expect(lines).toContainText("return a + b + 0;");
      await workshop.getByRole("button", { name: "Undo change" }).click();
      await expect(lines).toContainText("return a - b;");
      await workshop.getByRole("button", { name: "Redo change" }).click();
      await expect(lines).toContainText("return a + b + 0;");
      await page.keyboard.press("Escape");
      await expect(workshop).toHaveCount(0);
      await expect(page.getByLabel("Message Ashkeeper")).toHaveValue(
        "Fix addition on line 2",
      );
      expect(
        await page.evaluate(() => localStorage.getItem("savedVision")),
      ).toBeNull();
    },
  );
}
test("Code workshop handles cancellation and unsafe model replies without exporting", async ({
  page,
}) => {
  const d = await openCodeWorkshop(page);
  await page.evaluate(() => localStorage.setItem("beforeFirst", "yes"));
  const propose = d.getByRole("button", { name: "Propose changes" });
  await propose.click();
  await d.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(propose).toBeEnabled();
  await page.evaluate(() => {
    localStorage.removeItem("beforeFirst");
    localStorage.setItem(
      "sampleReply",
      JSON.stringify({
        edits: [{ line: 2, before: "wrong file", after: "bad" }],
      }),
    );
  });
  await propose.click();
  await expect(d.getByRole("alert")).toContainText("Copy line 2 exactly");
  await expect(d.getByText("Save revised copy as ZIP")).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("lastRequest")),
  ).not.toContain("math.test.ts");
  await d.getByLabel("Source file").selectOption("1");
  await expect(d.getByRole("alert")).toHaveCount(0);
  await expect(d.getByLabel("Source lines")).toContainText("assert(add");
});

test("Code workshop allows a checked manual edit without a model", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("emptyLibrary", "yes"));
  await page.reload();
  const d = await openCodeWorkshop(page);
  await d.getByRole("button", { name: "Edit line 2 manually" }).click();
  const field = d.getByLabel("Replacement for line 2");
  await expect(field).toHaveValue("  return a - b;");
  await field.fill("  return a + b;");
  await d.getByRole("button", { name: "Continue from revised copy" }).click();
  await expect(d.getByLabel("Source lines")).toContainText("return a + b;");
  expect(
    await page.evaluate(() => localStorage.getItem("lastRequest")),
  ).toBeNull();
});

for (const width of [580, 1440]) {
  test(
    "Screen assistant keeps OCR and window actions independent at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await page.evaluate(() => {
        const api = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (
                cmd: string,
                args: Record<string, unknown>,
              ) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        const orig = api.invoke;
        let checks = 0;
        api.invoke = async (cmd, args) => {
          if (cmd === "extract_text") return "File\nPassword: abc\nLocked";
          if (cmd === "reply") {
            sessionStorage.setItem("ocrPrompt", JSON.stringify(args.request));
            (args.tokens as { onmessage: (s: string) => void }).onmessage(
              JSON.stringify({
                line: 1,
                meaning: "This document is read-only.",
                check: "Is a lock shown?",
              }),
            );
            return { truncated: false };
          }
          if (cmd === "save_screen_text") {
            sessionStorage.setItem("ocrExport", JSON.stringify(args));
            return false;
          }
          if (cmd === "window_access") {
            sessionStorage.setItem("requestedAccess", String(args.prompt));
            return checks++ === 0 ? null : Boolean(args.prompt);
          }
          if (cmd === "inspect_window")
            return {
              app: args.app,
              token: "lease",
              title: "Meeting",
              position: args.app === "Preview" ? 0 : null,
            };
          if (cmd === "act_on_window") {
            sessionStorage.setItem("windowAction", JSON.stringify(args));
            if (args.token === "receipt" && args.action === "Restore")
              throw "Selection expired. Inspect again.";
            if (args.action === "ScrollDown")
              return { message: "Position confirmed.", undo: "receipt" };
            return { message: "Cancelled. No action taken.", undo: null };
          }
          if (cmd === "forget_window") {
            sessionStorage.setItem("forgot", String(args.token));
            return;
          }
          return orig(cmd, args);
        };
      });
      await page
        .locator("input[type=file]")
        .setInputFiles("public/lantern.png");
      await page.getByRole("button", { name: "Crop or redact" }).click();
      const review = page.getByRole("dialog", { name: "Review image" });
      const button = (name: string) =>
        review.getByRole("button", { name, exact: true });
      const area = review.getByLabel("Select image area");
      await area.press("ArrowRight");
      await button("Read selection").click();
      await expect(review.getByText("Check privacy")).toBeVisible();
      await button("Select unmarked").click();
      await expect(button("Attach text only · 2")).toBeEnabled();
      await expect(button("Explain this line locally")).toHaveCount(0);
      await review.getByRole("button", { name: /^File$/ }).click();
      const explain = button("Explain this line locally");
      await explain.focus();
      await expect(explain).toBeFocused();
      await explain.press("Enter");
      await expect(
        review.getByRole("region", { name: "Screen explanation" }),
      ).toContainText("This document is read-only.");
      const prompt = await page.evaluate(() =>
        JSON.parse(sessionStorage.getItem("ocrPrompt")!),
      );
      expect(prompt.images).toBeUndefined();
      expect(JSON.parse(prompt.messages[1].content)).toEqual([
        { line: 1, text: "Locked" },
      ]);
      await button("Export selected lines").click();
      await expect(
        review.getByRole("region", { name: "Export preview" }).locator("pre"),
      ).toHaveText("Locked");
      await button("Save new TXT").click();
      await expect(review.getByText("Save cancelled.")).toBeVisible();
      expect(
        await page.evaluate(() =>
          JSON.parse(sessionStorage.getItem("ocrExport")!),
        ),
      ).toEqual({ text: "Locked", open: false });
      expect(
        await page.evaluate(() => sessionStorage.getItem("requestedAccess")),
      ).toBeNull();
      await area.press("ArrowDown");
      await expect(button("Read selection")).toBeVisible();
      await expect(review.getByText("Check privacy")).toHaveCount(0);
      await button("Window tools").click();
      await expect(
        review.getByText(/Window controls require macOS/),
      ).toBeVisible();
      await button("Close window tools").click();
      await button("Window tools").click();
      expect(
        await page.evaluate(() => sessionStorage.getItem("requestedAccess")),
      ).toBe("false");
      await button("Request Accessibility access").click();
      await button("Inspect Preview").click();
      await expect(button("Scroll up…")).toBeDisabled();
      expect(
        await page.evaluate(() => sessionStorage.getItem("windowAction")),
      ).toBeNull();
      await button("Scroll down…").click();
      await expect(button("Raise window…")).toHaveCount(0);
      expect(
        await page.evaluate(() =>
          JSON.parse(sessionStorage.getItem("windowAction")!),
        ),
      ).toEqual({ token: "lease", action: "ScrollDown" });
      await button("Restore position…").click();
      await expect(
        review.getByText("Selection expired. Inspect again."),
      ).toBeVisible();
      await expect(button("Restore position…")).toHaveCount(0);
      await button("Inspect TextEdit").click();
      await expect(button("Scroll up…")).toHaveCount(0);
      await button("Raise window…").click();
      await expect(
        review.getByText("Cancelled. No action taken."),
      ).toBeVisible();
      await button("Inspect TextEdit").click();
      await button("Forget window").click();
      await expect(button("Raise window…")).toHaveCount(0);
      await expect
        .poll(() => page.evaluate(() => sessionStorage.getItem("forgot")))
        .toBe("lease");
      await button("Read selection").click();
      await review.getByRole("button", { name: /^Locked$/ }).click();
      await button("Attach text only · 1").click();
      await expect(review).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Remove image 1" }),
      ).toHaveCount(0);
      await expect(page.getByText("Reviewed text.txt")).toBeVisible();
    },
  );
}

for (const width of [580, 1440])
  test(
    "Project tasks and shared form controls at " + width,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() => {
        localStorage.setItem("project", "coast");
        localStorage.setItem(
          "projects",
          JSON.stringify([
            {
              id: "coast",
              name: "Coast",
              shelves: [],
              studio: "",
              canvas: "",
              instructions: "",
            },
          ]),
        );
        localStorage.setItem(
          "sampleReply",
          "- Book hall\n- [ ] Send invites\n- [x] Archive",
        );
      });
      await page.reload();
      await page.evaluate(() => {
        const api = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (
                cmd: string,
                args: { kind: string; data: string; launch?: boolean },
              ) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        const original = api.invoke;
        api.invoke = async (cmd, args) => {
          if (cmd === "export_media") {
            if (args.launch) throw Error("Unexpected automatic launch");
            sessionStorage.setItem("tasks." + args.kind, atob(args.data));
            return true;
          }
          if (
            cmd === "workspace_record" &&
            args.kind === "project-tasks-v1" &&
            args.data &&
            sessionStorage.getItem("testTaskSave") === "fail"
          )
            throw Error("Disk unavailable");
          return original(cmd, args);
        };
      });
      const input = page.getByLabel("Message Ashkeeper");
      await input.fill("Help plan the meetup");
      await input.press("Enter");
      await page.getByRole("button", { name: "Save project tasks" }).click();
      const d = page.getByRole("dialog");
      await checkFormControls(d, true);
      await d.getByLabel("Book hall").focus();
      await checkFormControls(d, true);
      await expect(
        d.getByLabel("Keep a link to this conversation"),
      ).not.toBeChecked();
      await expect(
        d.getByRole("button", { name: "Save selected tasks" }),
      ).toBeDisabled();
      await d.getByRole("button", { name: "Select all" }).click();
      await d.getByLabel("Keep a link to this conversation").check();
      await d.getByRole("button", { name: "Save selected tasks" }).click();
      await expect(d.getByText("Saved to project tasks.")).toBeVisible();
      await d.getByRole("button", { name: "Open workspace" }).click();
      await d.getByText("Project tasks", { exact: true }).click();
      const board = d.getByRole("region", { name: "Task list" });
      const button = (name: string) =>
        board.getByRole("button", { name, exact: true });
      await checkFormControls(board);
      const add = board.getByLabel("New task");
      await add.focus();
      await checkFormControls(board);
      await page.evaluate(() => sessionStorage.setItem("testTaskSave", "fail"));
      await add.fill("Prepare room");
      await button("Add task").click();
      await expect(board.getByRole("alert")).toContainText("Disk unavailable");
      await expect(add).toHaveValue("Prepare room");
      await page.evaluate(() => sessionStorage.removeItem("testTaskSave"));
      await button("Add task").click();
      await expect(add).toHaveValue("");
      await button("Edit task Send invites").click();
      await checkFormControls(board);
      for (const field of await board
        .locator("select:visible,input:visible")
        .all()) {
        await field.focus();
        await checkFormControls(board);
      }
      await board
        .getByLabel("Wait for task")
        .selectOption({ label: "Book hall" });
      await board.getByLabel("Prioritise this task").check();
      await board.getByLabel(/Due date/).fill("2026-02-29");
      await expect(button("Save task")).toBeDisabled();
      await button("Today").click();
      await button("Save task").click();
      await expect(board.getByText(/Waiting for · Book hall/)).toBeVisible();
      await expect(
        board.getByRole("checkbox", { name: /Send invites/ }),
      ).toBeDisabled();
      await button("Focus").click();
      await expect(board.getByText(/Needed for 1 more/)).toBeVisible();
      await board.getByRole("checkbox", { name: "Book hall" }).click();
      await expect(
        board.getByRole("checkbox", { name: /Send invites/ }),
      ).toBeEnabled();
      await button("Undo task change").click();
      await expect(
        board.getByRole("checkbox", { name: "Book hall" }),
      ).toBeVisible();
      await button("Redo task change").click();
      await button("Due now").click();
      await button("Save calendar · 1").click();
      await expect
        .poll(() => page.evaluate(() => sessionStorage.getItem("tasks.ics")))
        .toContain("SUMMARY:Send invites");
      await button("Save Markdown · 1").click();
      await expect
        .poll(() => page.evaluate(() => sessionStorage.getItem("tasks.md")))
        .toContain("Send invites");
      expect(
        await page.evaluate(() => sessionStorage.getItem("tasks.md")),
      ).not.toContain("Book hall");
      await button("Draft plan · 1").click();
      await expect(input).toHaveValue(/Send invites/);
      await expect(input).not.toHaveValue(/Prepare room/);
      await page.reload();
      await page.getByTitle("Project workspace").click();
      await d.getByText("Project tasks", { exact: true }).click();
      await expect(
        board.getByRole("checkbox", { name: "Book hall" }),
      ).toBeChecked();
      await expect(
        board.getByText("Source chat unavailable").first(),
      ).toBeVisible();
    },
  );

test("Task capture privacy excludes temporary chats and never writes when dismissed", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("project", "solo");
    localStorage.setItem(
      "projects",
      JSON.stringify([
        {
          id: "solo",
          name: "Solo",
          shelves: [],
          studio: "",
          canvas: "",
          instructions: "",
        },
      ]),
    );
    localStorage.setItem("sampleReply", "- Private task");
  });
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  const capture = page.getByRole("button", { name: "Save project tasks" });
  await input.fill("Suggest a task");
  await input.press("Enter");
  await capture.click();
  await page
    .getByRole("dialog")
    .getByRole("checkbox", { name: "Private task" })
    .check();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByLabel("Temporary chat").click();
  await input.fill("Suggest a task");
  await input.press("Enter");
  await expect(
    page.getByRole("article").getByText("Private task"),
  ).toBeVisible();
  await expect(capture).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("work.solo.project-tasks-v1"),
    ),
  ).toBeNull();
});

for (const width of [580, 1440]) {
  test(
    "Source picker shared form controls and reviewed code requests at " + width,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      await page.evaluate(() => {
        const read = File.prototype.arrayBuffer;
        File.prototype.arrayBuffer = function () {
          if (this.name === "unused.ts" || this.name === "secrets.json")
            throw Error("Read an unselected file");
          return read.call(this);
        };
      });
      const input = page.getByLabel("Message Ashkeeper");
      await input.fill("/code Fix the rounding");
      await input.press("Enter");
      await page
        .getByRole("button", { name: "Source files", exact: true })
        .click();
      const picker = page.getByRole("dialog", { name: "Choose source files" });
      const files = picker.getByLabel("Select source files", { exact: true });
      const source = (name: string, text: string) => ({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(text),
      });
      await files.setInputFiles([
        source("main.ts", "import { round } from './round';"),
        source("round.ts", "export const round = Math.ceil;"),
        source("unused.ts", "do not read"),
        source("secrets.json", "do not read"),
        source("private.ts", 'const password = "sample-value"'),
      ]);
      await expect(picker.getByRole("status")).toContainText("1 excluded");
      const filter = picker.getByLabel("Filter source paths");
      await checkFormControls(picker);
      await filter.focus();
      await checkFormControls(picker);
      await picker.getByLabel("private.ts").check();
      await picker.getByText("Attach selected files").click();
      await expect(picker.getByRole("alert")).toContainText(
        "private.ts · line 1",
      );
      await expect(picker.getByRole("alert")).not.toContainText("sample-value");
      await picker.getByText("Clear selection").click();
      await filter.fill("MAIN");
      await picker.getByLabel("main.ts").check();
      await picker.getByText("Find related files").click();
      await picker.getByText("Add round.ts").click();
      await picker.getByText("Attach selected files").click();
      await expect(picker).toHaveCount(0);
      await input.press("Enter");
      const workshop = page.getByRole("dialog", { name: "Code workshop" });
      await expect(workshop.getByLabel("Coding goal")).toHaveValue(
        "Fix the rounding",
      );
      await expect(
        workshop.getByRole("combobox", { name: "Source file", exact: true }).locator("option"),
      ).toHaveCount(2);
      await expect(workshop.getByLabel("Source lines")).toContainText(
        "from './round'",
      );
      await page.keyboard.press("Escape");
      await expect(input).toHaveValue("/code Fix the rounding");
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).toBeNull();
    },
  );
}

for (const width of [580, 1440])
  test(
    "Code verification runs static examples and checks focused controls at " +
      width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      const d = await openCodeWorkshop(page);
      await d.getByRole("button", { name: "Check source syntax" }).click();
      await expect(d.getByText(/Babel parsed the source/)).toBeVisible();
      await d.getByLabel("Read-only reference").selectOption("1");
      await d.getByText("Acceptance checks (optional)").click();
      await checkFormControls(d);
      const field = d.getByLabel("Requirements for revised code");
      await field.focus();
      await checkFormControls(d);
      await d
        .getByRole("button", { name: "Add from reference · add(2, 3) = 5" })
        .click();
      await expect(field).toHaveValue("add(2, 3) = 5");
      await d.getByRole("button", { name: "Edit line 2 manually" }).click();
      const after = d.getByLabel("Replacement for line 2");
      const save = d.getByRole("button", { name: "Save revised copy as ZIP" });
      await after.fill("  return a + ;");
      await expect(d.getByRole("alert")).toContainText(
        "Revised syntax · Line 2",
      );
      await expect(save).toBeDisabled();
      await after.fill("  return a * b;");
      const results = d.getByLabel("Acceptance results");
      await expect(results).toContainText("Calculated 6 instead of 5.");
      await expect(save).toBeDisabled();
      await after.fill("  return a + b;");
      await expect(results).toContainText("now passes");
      await expect(save).toBeEnabled();
      await field.fill("+ missing text");
      await expect(save).toBeDisabled();
      await expect(results).toContainText("Required text is missing.");
      await field.fill("+ return a + b;\nadd(2, 3) = 5");
      await expect(save).toBeEnabled();
      await save.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("code-verification.png") });
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).toBeNull();
    },
  );
test("Code verification shares only one visible failing check on explicit repair", async ({
  page,
}) => {
  const d = await openCodeWorkshop(page);
  await d.getByText("Acceptance checks (optional)").click();
  await d
    .getByLabel("Requirements for revised code")
    .fill("add(2, 3) = 5\n- private example");
  const draft = (after: string) =>
    page.evaluate(
      (after) =>
        localStorage.setItem(
          "sampleReply",
          JSON.stringify({
            edits: [{ line: 2, before: "  return a - b;", after }],
          }),
        ),
      after,
    );
  await draft("  return a * b;");
  await d.getByRole("button", { name: "Propose changes" }).click();
  const repair = d.getByRole("button", { name: "Repair failed check" });
  await expect(repair).toBeVisible();
  const request = () =>
    page.evaluate(() => localStorage.getItem("lastRequest"));
  expect(await request()).not.toContain("add(2, 3) = 5");
  await draft("  return a + b;");
  await repair.click();
  await expect(d.getByLabel("Acceptance results")).toContainText("now passes");
  expect(await request()).toContain("Calculated 6 instead of 5.");
  expect(await request()).not.toContain("private example");
  await expect(
    d.getByRole("button", { name: "Continue from revised copy" }),
  ).toBeEnabled();
});
test("Code verification blocks export while worker startup fails and recovers on retry", async ({
  page,
}) => {
  const d = await openCodeWorkshop(page);
  await d.getByRole("button", { name: "Edit line 2 manually" }).click();
  await page.evaluate(() => {
    const real = window.Worker;
    window.Worker = new Proxy(real, {
      construct() {
        window.Worker = real;
        throw Error("Worker unavailable");
      },
    });
  });
  await d.getByLabel("Replacement for line 2").fill("  return a + b;");
  await expect(d.getByRole("alert")).toContainText(
    "Could not check the revised syntax",
  );
  const save = d.getByRole("button", { name: "Save revised copy as ZIP" });
  await expect(save).toBeDisabled();
  await d.getByRole("button", { name: "Retry syntax check" }).click();
  await expect(save).toBeEnabled();
});
test("Code verification checks a JSON pointer across the complete revision", async ({
  page,
}) => {
  await page
    .locator("form input[type=file]")
    .setInputFiles({
      name: "config.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"items":[{"x":1}]}'),
    });
  await page.getByRole("button", { name: "Code workshop" }).click();
  const d = page.getByRole("dialog", { name: "Code workshop" });
  await d.getByText("Acceptance checks (optional)").click();
  await d.getByLabel("Requirements for revised code").fill("at /items/0/x = 2");
  await d.getByRole("button", { name: "Edit line 1 manually" }).click();
  const after = d.getByLabel("Replacement for line 1");
  await after.fill('{"items":[{"x":"2"}]}');
  await expect(d.getByLabel("Acceptance results")).toContainText(
    "Value does not match.",
  );
  await after.fill('{"items":[{"x":2}]}');
  await expect(d.getByLabel("Acceptance results")).toContainText("now passes");
});

for (const width of [580, 1440]) {
  test(
    "Screen checks review and export only selected OCR cells at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await page.evaluate(() => {
        const api = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (
                cmd: string,
                args: Record<string, unknown>,
              ) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        const orig = api.invoke;
        const readings = [
          "Status\nNot saved",
          "Status\nSaved",
          "Name | Total\nMap | 7\nPassword | secret",
        ];
        api.invoke = async (cmd, args) => {
          if (cmd === "extract_text") return readings.shift();
          if (cmd === "save_screen_text") {
            sessionStorage.setItem("tableExport", JSON.stringify(args));
            return true;
          }
          return orig(cmd, args);
        };
      });
      await page
        .locator("input[type=file]")
        .setInputFiles("public/lantern.png");
      await page.getByRole("button", { name: "Crop or redact" }).click();
      const review = page.getByRole("dialog", { name: "Review image" });
      const button = (name: string) =>
        review.getByRole("button", { name, exact: true });
      const region = (name: string) =>
        review.getByRole("region", { name, exact: true });
      const area = review.getByLabel("Select image area");
      await area.press("ArrowRight");
      await button("Magnify selection").click();
      await button("400%").click();
      await expect(review.getByLabel("Selected area at 400%")).toBeVisible();
      await button("Black out").click();
      await expect(review.getByText(/verified opaque black/)).toBeVisible();
      await button("Undo last edit").click();
      await expect(area).toBeFocused();
      await area.press("ArrowRight");
      await button("Check another screenshot").click();
      const followup = region("Follow-up check");
      const file = followup.getByLabel("Later screenshot");
      await checkFormControls(followup);
      await file.focus();
      await expect(file).toBeFocused();
      await checkFormControls(followup);
      await file.setInputFiles({
        name: "notes.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("bad"),
      });
      await expect(followup.getByRole("alert")).toContainText("Choose a PNG");
      await file.setInputFiles("public/lantern.png");
      await expect(followup.getByRole("alert")).toContainText(
        "Selected pixels are identical",
      );
      const newer = await area.evaluate((source: HTMLCanvasElement) => {
        const canvas = document.createElement("canvas");
        canvas.width = source.width;
        canvas.height = source.height;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "red";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        return canvas.toDataURL().split(",")[1];
      });
      await file.setInputFiles({
        name: "later.png",
        mimeType: "image/png",
        buffer: Buffer.from(newer, "base64"),
      });
      await button("Compare recognized lines").click();
      await expect(region("Text comparison")).toContainText("Not saved");
      await button("Check expected text").click();
      const expected = region("Expected text");
      await checkFormControls(expected);
      const target = expected.getByLabel("Exact line to find");
      await target.focus();
      await checkFormControls(expected);
      await target.fill("Saved");
      await expect(expected).toContainText("First image · no matching line");
      await expect(expected).toContainText("Second image · matched on line 2");
      await area.press("ArrowLeft");
      await expect(target).toHaveCount(0);
      await button("Read selection").click();
      await button("Select unmarked").click();
      await button("Review as table").click();
      const table = region("Recognized table");
      await checkFormControls(table);
      const cell = table.getByLabel("Cell to correct");
      await cell.focus();
      await checkFormControls(table);
      await cell.selectOption("3");
      const value = table.getByLabel("Cell text");
      await expect(value).toHaveValue("7");
      await value.focus();
      await checkFormControls(table);
      await value.fill("=2+2");
      await button("Restore cell").click();
      await expect(value).toHaveValue("7");
      await value.fill("=2+2");
      await button("Preview corrected TSV").click();
      await expect(region("TSV preview").locator("pre")).toHaveText(
        "Name\tTotal\nMap\t'=2+2",
      );
      await button("Save new TSV").click();
      await expect(table.getByText("New table saved.")).toBeVisible();
      expect(
        await page.evaluate(() =>
          JSON.parse(sessionStorage.getItem("tableExport")!),
        ),
      ).toEqual({ text: "Name\tTotal\nMap\t'=2+2", table: true, open: false });
      await value.fill("6");
      await expect(region("TSV preview")).toHaveCount(0);
      await button("Preview corrected TSV").click();
      await button("Attach table as text").click();
      await expect(page.getByText("Reviewed text.txt")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Remove image 1" }),
      ).toHaveCount(0);
    },
  );
}
test("Screen checks separate changed areas and discard stale comparisons", async ({
  page,
}) => {
  const images = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 120;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 240, 120);
    const first = canvas.toDataURL();
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, 8, 8);
    ctx.fillRect(216, 80, 8, 8);
    return [first, canvas.toDataURL()];
  });
  await page.locator("input[type=file]").setInputFiles(
    images.map((src, i) => ({
      name: i + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(src.split(",")[1], "base64"),
    })),
  );
  await page.getByRole("button", { name: "Find screen changes" }).click();
  const review = page.getByRole("dialog", { name: "Review image" });
  const button = (name: string) =>
    review.getByRole("button", { name, exact: true });
  await button("Next change").click();
  await expect(review.getByText("Area 1 of 2")).toBeVisible();
  await button("Compare same area").click();
  await expect(review.getByLabel("First image selection")).toBeVisible();
  await button("Previous change").click();
  await expect(review.getByLabel("First image selection")).toHaveCount(0);
  await expect(review.getByText("Area 2 of 2")).toBeVisible();
  await expect(review.getByRole("status")).toContainText("x 216, y 80");
});

async function openTaskReview(
  page: import("@playwright/test").Page,
  offline = false,
) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate((offline) => {
    localStorage.setItem("project", "cedar");
    localStorage.setItem(
      "projects",
      JSON.stringify([
        {
          id: "cedar",
          name: "Cedar",
          shelves: [],
          canvas: "",
          studio: "",
          instructions: "",
        },
      ]),
    );
    if (offline) localStorage.setItem("emptyLibrary", "yes");
    localStorage.setItem(
      "work.cedar.project-tasks-v1",
      JSON.stringify({
        revision: "seed",
        items: [{ id: "a", title: "Book hall", done: false }],
      }),
    );
  }, offline);
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  const dialog = page.getByRole("dialog", { name: "Project tasks" });
  const ask = async (text: string) => {
    await input.fill(text);
    await input.press("Enter");
    await expect(dialog).toBeVisible();
  };
  const button = (name: string) =>
    dialog.getByRole("button", { name, exact: true });
  const saved = async () => {
    await expect(dialog.getByText("Saved to project tasks.")).toBeVisible();
    await button("Back to chat").click();
    await expect(input).toHaveValue("");
  };
  const data = () =>
    page.evaluate(() => localStorage.getItem("work.cedar.project-tasks-v1")!);
  return { input, dialog, ask, button, saved, data };
}

for (const width of [580, 1440])
  test("Task requests and shared controls at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    const {
      input,
      dialog: d,
      ask,
      button,
      saved,
      data,
    } = await openTaskReview(page, width === 580);
    await ask("Add a task: ! Send invites tomorrow");
    await checkFormControls(d);
    for (const control of await d
      .locator("input:visible,select:visible")
      .all()) {
      await control.focus();
      await checkFormControls(d);
    }
    await expect(d.getByLabel("Task title")).toHaveValue("Send invites");
    await expect(d.getByLabel("Prioritise this task")).toBeChecked();
    await expect(d.getByLabel(/Due date/)).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    expect(await data()).not.toContain("Send invites");
    await d.getByLabel("Wait for task").selectOption("a");
    await button("Save task").click();
    await saved();
    await ask("What is due tomorrow?");
    await expect(d.getByText(/Waiting for Book hall/)).toBeVisible();
    await button("Back to chat").click();
    await ask("/tasks next");
    await expect(d.getByText(/Start with Book hall/)).toBeVisible();
    await button("Back to chat").click();
    await ask("/tasks review");
    await expect(d.getByText(/Needed for Send invites/)).toBeVisible();
    await button("Back to chat").click();
    await ask("/tasks week");
    await checkFormControls(d, true);
    const first = d.getByLabel("Book hall");
    await first.focus();
    await checkFormControls(d, true);
    await first.check();
    await button("Set selected dates · 1").click();
    await saved();
    await ask("Complete task Send invites");
    await expect(d.getByRole("alert")).toContainText("prerequisite");
    await page.keyboard.press("Escape");
    await expect(input).toHaveValue("Complete task Send invites");
    await ask("Complete task Book hall");
    await button("Mark complete").click();
    await saved();
    await ask("Reschedule task Send invites to 2099-12-01");
    await button("Move to 2099-12-01").click();
    await saved();
    expect(await data()).toContain("2099-12-01");
    await ask("/tasks reopen Book hall");
    await button("Reopen task").click();
    await saved();
    await ask("/tasks import");
    const file = d.getByLabel("Preview local calendar (.ics)");
    await checkFormControls(d);
    await file.focus();
    await checkFormControls(d);
    const upload = (text: string) =>
      file.setInputFiles({
        name: "local.ics",
        mimeType: "text/calendar",
        buffer: Buffer.from(text),
      });
    await upload("BEGIN:VCALENDAR\nBEGIN:VEVENT");
    await expect(d.getByRole("alert")).toContainText("complete iCalendar");
    const calendar = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      ...["Book hall", "Design posters", "Leave this out"].map(
        (title) =>
          "BEGIN:VEVENT\nSUMMARY:" +
          title +
          "\nDTSTART;VALUE=DATE:20991210\nDESCRIPTION:Private notes\nEND:VEVENT",
      ),
      "END:VCALENDAR",
    ].join("\r\n");
    await upload(calendar);
    await expect(d.getByLabel(/Book hall/)).toBeDisabled();
    const selected = d.getByLabel(/Design posters/);
    await selected.focus();
    await checkFormControls(d, true);
    await expect(button("Add selected tasks · 0")).toBeDisabled();
    await selected.check();
    await button("Add selected tasks · 1").click();
    await saved();
    const json = await data();
    expect(json).toContain("Design posters");
    expect(json).not.toMatch(/Private notes|Leave this out/);
    await expect(page.getByRole("article")).toHaveCount(0);
  });

test("Task requests guard stale lists, cancellation and temporary chats", async ({
  page,
}) => {
  const { input, ask, dialog, button, data } = await openTaskReview(page);
  const initial = await data();
  await ask("/task Private decision");
  await button("Cancel").click();
  await expect(input).toHaveValue("/task Private decision");
  expect(await data()).toEqual(initial);
  await ask("/tasks done Book hall");
  await expect(button("Mark complete")).toBeEnabled();
  await page.evaluate(() =>
    localStorage.setItem(
      "work.cedar.project-tasks-v1",
      JSON.stringify({ revision: "new", items: [] }),
    ),
  );
  await button("Mark complete").click();
  await expect(dialog).toContainText("task list changed");
  await page.keyboard.press("Escape");
  await input.fill("");
  await page.getByLabel("Temporary chat").click();
  await input.fill("/tasks");
  await input.press("Enter");
  await expect(
    page.getByText(
      /Choose a project and use a saved chat to review project tasks/,
    ),
  ).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(JSON.parse(await data()).revision).toBe("new");
});
test("Task requests preserve a failed agenda query in automatic mode", async ({
  page,
}) => {
  await openTaskReview(page);
  await page.evaluate(() => {
    sessionStorage.setItem("useDefaults", "yes");
    localStorage.setItem("creation.mode", "Automatic");
    localStorage.setItem("work.cedar.project-tasks-v1", "null");
  });
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("/tasks today");
  await input.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Project tasks" });
  await expect(dialog.getByRole("alert")).toContainText(
    "Couldn’t load project tasks",
  );
  await page.keyboard.press("Escape");
  await expect(input).toHaveValue("/tasks today");
  await input.press("Enter");
  await page.evaluate(() =>
    localStorage.removeItem("work.cedar.project-tasks-v1"),
  );
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog).toContainText("Due today · 0");
  await dialog.getByRole("button", { name: "Back to chat" }).click();
  await expect(input).toHaveValue("");
});

for (const width of [580, 1440]) {
  test(
    "Unified patch shared form controls and selective source handoff at " +
      width,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      const file = (name: string, text: string) => ({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(text),
      });
      const sample =
        "--- a/sum.ts\n+++ b/sum.ts\n@@ -1 +1 @@\n-x\n+one\n@@ -3 +3 @@\n-z\n+three\n";
      await page
        .locator("form input[type=file]")
        .setInputFiles(
          file("example.diff", sample + sample.replaceAll("sum", "prod")),
        );
      await page.getByRole("button", { name: "Review patch" }).click();
      const review = page.getByRole("dialog", { name: "Review patch" });
      await checkFormControls(review);
      const menu = review.getByRole("combobox");
      await menu.focus();
      await checkFormControls(review);
      await menu.selectOption("1");
      const original = review.getByLabel("Choose original for prod.ts");
      await original.setInputFiles(file("prod.ts", "x\ny\nstale\n"));
      await expect(review.getByText(/differs at line 3/)).toBeVisible();
      await original.setInputFiles(file("prod.ts", "x\ny\nz\n"));
      const section = review.getByRole("checkbox").first();
      await checkFormControls(review, true);
      await section.focus();
      await checkFormControls(review, true);
      await section.uncheck();
      await expect(review.getByText(/1 added · 1 removed/)).toBeVisible();
      await review.getByText("Preview revised copy", { exact: false }).click();
      await expect(review.locator("details pre")).toHaveText("x\ny\nthree\n");
      await review
        .getByText("Replace patch attachment with revised source")
        .click();
      await expect(review).toHaveCount(0);
      await page.getByRole("button", { name: "Code workshop" }).click();
      await expect(
        page.getByRole("dialog", { name: "Code workshop" }),
      ).toContainText("three");
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).toBeNull();
    },
  );
}

for (const width of [580, 1440]) {
  test(
    "Table explorer shared form controls and selected local records at " +
      width,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      await page.evaluate(() => {
        const api = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (
                cmd: string,
                args: { data: string; kind: string },
              ) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        const call = api.invoke;
        api.invoke = async (cmd, args) => {
          if (cmd !== "export_media") return call(cmd, args);
          if (args.kind !== "json") throw Error("Expected JSON");
          localStorage.setItem("tableCheck", atob(args.data));
          return true;
        };
      });
      await page
        .locator("form input[type=file]")
        .setInputFiles({
          name: "count.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(
            "Item;Price;Personal\nBlue;0.1;private\nRed;0.2;private\nOther;10;private",
          ),
        });
      await page.getByRole("button", { name: "Explore table" }).click();
      const d = page.getByRole("dialog", { name: "Explore table" });
      await checkFormControls(d);
      await d.getByLabel("Find records").focus();
      await checkFormControls(d);
      await d.getByText("Choose columns", { exact: false }).click();
      const sensitive = d.getByRole("checkbox", { name: /Personal/ });
      await checkFormControls(d, true);
      await sensitive.focus();
      await checkFormControls(d, true);
      await sensitive.uncheck();
      await expect(d.getByText("Save matches as JSON")).toHaveCount(0);
      await d.getByText("Apply columns").click();
      await d.getByLabel("Find records").fill("private");
      await expect(d.getByRole("status")).toContainText("0 records");
      await d.getByLabel("Find records").fill("");
      await d
        .getByRole("combobox", { name: "Column", exact: true })
        .selectOption("1");
      await d.getByText("Numeric range", { exact: false }).click();
      await d.getByLabel("Maximum").fill("0.2");
      await checkFormControls(d);
      await d.getByLabel("Sort records").selectOption("desc");
      await expect(d.getByText(/Sum 0.3 · Mean 0.15/)).toBeVisible();
      await d.getByText("Save matches as JSON").click();
      await expect(d.getByText("Saved records.")).toBeVisible();
      expect(
        await page.evaluate(() =>
          JSON.parse(localStorage.getItem("tableCheck")!),
        ),
      ).toEqual({
        headers: ["Item", "Price"],
        rows: [
          { record: 3, cells: ["Red", "0.2"] },
          { record: 2, cells: ["Blue", "0.1"] },
        ],
      });
      await d.getByText("Replace attachment with matches").click();
      await expect(d).toHaveCount(0);
      await page.getByRole("button", { name: "Code workshop" }).click();
      const workshop = page.getByRole("dialog", { name: "Code workshop" });
      await expect(workshop).toContainText("Blue");
      await expect(workshop).not.toContainText("private");
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).toBeNull();
    },
  );
}

async function openContinuity(
  page: import("@playwright/test").Page,
  width: number,
) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
  await page.evaluate(() =>
    localStorage.setItem(
      "memories",
      JSON.stringify([
        { id: 1, project: null, text: "Units: metric", tag: "High · Work" },
        { id: 2, project: null, text: "Restricted note", tag: "@only Writer" },
      ]),
    ),
  );
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  await input.fill("I prefer tea.");
  await input.press("Enter");
  await expect(page.getByText("Example reply")).toBeVisible();
  await page.getByLabel("Explore", { exact: true }).click();
  const d = page.getByRole("dialog");
  await d.getByRole("button", { name: "Context", exact: true }).click();
  return d;
}
for (const width of [580, 1440]) {
  test(
    "Memory continuity filters, restrictions and import preflight at " + width,
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.evaluate(() =>
        localStorage.setItem(
          "memories",
          JSON.stringify([
            { id: 1, project: null, text: "Units: metric", tag: "High · Work" },
            { id: 2, project: null, text: "Story notes", tag: "@only Writer" },
          ]),
        ),
      );
      await page.reload();
      const click = async (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      if (width === 580) await click("Show sidebar");
      await click("Settings");
      await click("Memories");
      const d = page.getByRole("dialog");
      await d.getByText("Find memories").click();
      await checkFormControls(d);
      for (const name of ["Text or category", "Show notes"]) {
        await d.getByLabel(name).focus();
        await checkFormControls(d);
      }
      await d.getByLabel("Text or category").fill("writer");
      await expect(d.getByText("Units: metric")).toHaveCount(0);
      await d.getByLabel("Show notes").selectOption("priority");
      await expect(d.getByText("No matching memories.")).toBeVisible();
      await click("Clear filters");
      await d.getByText("Transfer memories").click();
      const upload = async (data: unknown) =>
        d
          .getByLabel("Import memory JSON")
          .setInputFiles({
            name: "notes.json",
            mimeType: "application/json",
            buffer: Buffer.from(JSON.stringify(data)),
          });
      await upload([{ text: "private", tag: "@only" }]);
      await expect(d.getByRole("alert")).toContainText("note 1");
      await upload([
        { text: "Units: metric" },
        { text: "Expired", expires: 1 },
        { text: "x".repeat(800) },
      ]);
      await expect(
        d.getByText(/1 new · 1 duplicate · 1 expired/),
      ).toBeVisible();
      await expect(
        d.getByRole("button", { name: "Add reviewed memories" }),
      ).toBeDisabled();
      await click("Discard import");
      await click("New memory");
      await d.getByLabel("Memory", { exact: true }).fill("Tea is best.");
      await d.getByLabel("Category").fill("@only");
      await expect(
        d.getByRole("button", { name: "Save memory" }),
      ).toBeDisabled();
      await d.getByLabel("Category").fill("@Only Writer");
      await expect(
        d.getByText(/Only for the assistant named writer/),
      ).toBeVisible();
      await page.screenshot({ path: info.outputPath("audience.png") });
    },
  );
  test(
    "Memory continuity previews, excerpts and reviewed approval at " + width,
    async ({ page }, info) => {
      const d = await openContinuity(page, width);
      const button = (name: string) =>
        d.getByRole("button", { name, exact: true });
      const focus = async (name: string) => {
        await checkFormControls(d);
        await d.getByLabel(name).focus();
        await checkFormControls(d);
      };
      await d.getByText("Choose how the Keeper responds").click();
      await focus("Conversation approach");
      await d.getByLabel("Conversation approach").selectOption("Listen");
      await expect(d.getByLabel("Response length")).toHaveValue("Brief");
      await button("Restore previous style and length").click();
      await expect(d.getByLabel("Response style")).toHaveValue("");
      await d.getByText("Preview memory for a question").click();
      await focus("Example question");
      await d.getByLabel("Example question").fill("Units?");
      await expect(d.getByText(/1 selected · 1 restricted/)).toBeVisible();
      await d.getByText("Keep excerpts in this conversation").click();
      const quote = d.getByRole("checkbox", { name: "I prefer tea." });
      await checkFormControls(d, true);
      await quote.focus();
      await checkFormControls(d, true);
      await quote.check();
      await button("Append to summary").click();
      await expect(d.getByLabel("Conversation summary")).toHaveValue(
        "User · I prefer tea.",
      );
      await button("Undo appended excerpts").click();
      await expect(d.getByLabel("Conversation summary")).toHaveValue("");
      await d.getByText("Memory sources and exclusions").click();
      await d.getByRole("checkbox", { name: /Units: metric/ }).uncheck();
      await expect(
        d.getByText(/0 selected · 1 restricted · 1 excluded/),
      ).toBeVisible();
      await d.getByText("Use my own wording").click();
      await button("Review · I prefer tea.").click();
      await focus("Review before saving");
      await focus("Keep memory for");
      const note = d.getByLabel("Review before saving");
      await note.fill("Units: metric");
      await expect(button("Approve memory")).toBeDisabled();
      await note.fill("I prefer tea.");
      await d.getByLabel("Keep memory for").selectOption("7");
      await page.screenshot({ path: info.outputPath("review-memory.png") });
      await button("Approve memory").click();
      await expect(d.getByText("Saved on this device.")).toBeVisible();
      expect(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("memories")!)[0],
        ),
      ).toMatchObject({
        text: "I prefer tea.",
        days: 7,
        tag: "Reviewed",
        project: null,
      });
    },
  );
}
test("Memory continuity refuses invented preferences and keeps summaries intact on cancellation", async ({
  page,
}) => {
  const d = await openContinuity(page, 1440);
  const button = (name: string) => d.getByRole("button", { name, exact: true });
  await d.getByText("Memory sources and exclusions").click();
  await button("Suggest a memory").click();
  await expect(d.getByRole("alert")).toContainText("did not match");
  await expect(button("Approve memory")).toHaveCount(0);
  await page.evaluate(() =>
    localStorage.setItem("sampleReply", "I prefer tea."),
  );
  await button("Suggest a memory").click();
  await expect(d.getByLabel("Review before saving")).toHaveValue(
    "I prefer tea.",
  );
  await button("Discard suggestion").click();
  const summary = d.getByLabel("Conversation summary");
  await summary.fill("Keep me");
  await button("Summarise locally").click();
  await expect(button("Use proposed summary")).toBeVisible();
  await expect(summary).toHaveValue("Keep me");
  await button("Discard summary draft").click();
  await page.evaluate(() => localStorage.setItem("beforeFirst", "1"));
  await button("Summarise locally").click();
  await button("Stop memory draft").click();
  await expect(summary).toBeEnabled();
  await expect(summary).toHaveValue("Keep me");
  await expect(button("Use proposed summary")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("memories")!).length,
    ),
  ).toBe(2);
});

for (const width of [580, 1440]) {
  test(
    "Precise editor checks mask, generated seed and animated PNG at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        const c = canvas.getContext("2d")!;
        c.fillStyle = "black";
        c.fillRect(0, 0, 320, 240);
        c.fillStyle = "red";
        c.fillRect(0, 0, 160, 240);
        const thumb = canvas.toDataURL();
        localStorage.setItem("art-1", thumb.split(",")[1]);
        localStorage.setItem("art", JSON.stringify(["dreamshaper"]));
        localStorage.setItem(
          "priorChats",
          JSON.stringify([
            {
              id: "art",
              title: "Two tones",
              messages: [
                {
                  role: "assistant",
                  content: "",
                  tool: true,
                  media: { kind: "image", id: 1, prompt: "Trees", seed: 1 },
                  images: [{ id: "1", name: "drawing", thumb }],
                },
              ],
            },
          ]),
        );
      });
      await page.reload();
      await page.evaluate(() => {
        const api = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (
                cmd: string,
                args: { kind: string; data: string },
              ) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        const orig = api.invoke;
        api.invoke = async (cmd, args) => {
          if (cmd !== "export_media") return orig(cmd, args);
          if (args.kind !== "png") throw Error("Expected PNG");
          const image = new Image();
          image.src = "data:image/png;base64," + args.data;
          await image.decode();
          const raw = atob(args.data);
          sessionStorage.setItem(
            "animationExport",
            JSON.stringify({
              animated: raw.includes("acTL") && raw.includes("fdAT"),
              width: image.naturalWidth,
              height: image.naturalHeight,
            }),
          );
          return true;
        };
      });
      if (width === 580)
        await page.getByRole("button", { name: "Show sidebar" }).click();
      await page.getByText("Two tones", { exact: true }).click();
      await page
        .getByRole("button", { name: "Edit image", exact: true })
        .click();
      const editor = page.getByRole("region", { name: "Image editor" });
      const button = (name: string) =>
        editor.getByRole("button", { name, exact: true });
      const mask = editor.getByLabel("Paint selection");
      const alpha = (x: number, y: number) =>
        mask.evaluate(
          (canvas: HTMLCanvasElement, [x, y]) =>
            canvas.getContext("2d")!.getImageData(x, y, 1, 1).data[3],
          [x, y],
        );
      await editor.getByText("Precise selection", { exact: true }).click();
      const coordinates = editor.getByRole("region", {
        name: "Pixel coordinates",
      });
      await checkFormControls(coordinates);
      for (const name of ["Left", "Top", "Width", "Height"]) {
        await coordinates.getByLabel(name + " (px)").focus();
        await checkFormControls(coordinates);
      }
      await button("Select connected color").click();
      expect(await alpha(159, 100)).toBe(255);
      expect(await alpha(160, 100)).toBe(0);
      await button("Store mask").click();
      await button("Shrink 2 px").click();
      expect(await alpha(159, 100)).toBe(0);
      await button("Recall mask").click();
      expect(await alpha(159, 100)).toBe(255);
      await button("Subtract mask").click();
      await coordinates.getByLabel("Width (px)").fill("32");
      await coordinates.getByLabel("Height (px)").fill("32");
      await button("Select rectangle").click();
      expect(await alpha(31, 31)).toBe(0);
      expect(await alpha(32, 32)).toBe(255);
      await editor.getByText("Place an image in the selection").click();
      const placement = editor.getByRole("region", { name: "Image placement" });
      await checkFormControls(placement);
      const local = placement.getByLabel("Local image");
      await local.focus();
      await checkFormControls(placement);
      await local.setInputFiles("public/lantern.png");
      await button("Preview cover").click();
      await button("Recall mask").click();
      await button("Apply placement").click();
      await expect(placement.getByRole("alert")).toContainText(
        "selection changed",
      );
      await button("Preview fit").click();
      await button("Apply placement").click();
      await button("Undo last edit").click();
      await expect(button("Recall mask")).toHaveCount(0);
      await editor.getByText("Repeat an AI edit").click();
      const seed = editor.getByLabel("Edit seed");
      await checkFormControls(editor);
      await seed.focus();
      await checkFormControls(editor);
      await seed.fill("2147483648");
      await button("Restore image").click();
      await expect(editor.getByRole("alert")).toContainText("seed");
      await seed.fill("0");
      await button("Restore image").click();
      await expect(button("Reuse seed 0")).toBeVisible();
      expect(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("render")!).seed,
        ),
      ).toBe(0);
      await button("Undo last edit").click();
      await coordinates.getByLabel("Width (px)").fill("160");
      await coordinates.getByLabel("Height (px)").fill("240");
      await button("Select rectangle").click();
      await button("Animate image").click();
      const panel = page.getByRole("dialog", { name: "Animate image" });
      const action = (name: string) =>
        panel.getByRole("button", { name, exact: true });
      await action("Inside selection").click();
      await panel.getByText("Wind and density", { exact: true }).click();
      await action("Drift right").click();
      await action("Dense").click();
      await action("Rain").click();
      await panel.getByText("Inspect and save a frame").click();
      await action("Previous frame").click();
      await expect(panel.getByText("Frame 80 of 80")).toBeVisible();
      await action("Next frame").click();
      await expect(panel.getByText("Frame 1 of 80")).toBeVisible();
      await expect
        .poll(() =>
          panel
            .getByLabel("Rain preview")
            .evaluate((canvas: HTMLCanvasElement) => {
              const data = canvas
                .getContext("2d")!
                .getImageData(0, 0, 320, 240).data;
              let left = 0,
                right = 0;
              for (let i = 1; i < data.length; i += 4)
                if (data[i] > 0) {
                  if (Math.floor(i / 4) % 320 < 160) left++;
                  else right++;
                }
              return left > 0 && right === 0;
            }),
        )
        .toBe(true);
      await action("Save frame PNG").click();
      await expect(panel.getByText("Frame saved.")).toBeVisible();
      const saved = () =>
        page.evaluate(() =>
          JSON.parse(sessionStorage.getItem("animationExport")!),
        );
      expect(await saved()).toEqual({
        animated: false,
        width: 320,
        height: 240,
      });
      await action("Save animated PNG").click();
      await expect(panel.getByText("Animated PNG saved.")).toBeVisible({
        timeout: 15000,
      });
      expect(await saved()).toEqual({
        animated: true,
        width: 288,
        height: 216,
      });
    },
  );
}

for (const width of [580, 1440])
  test("Voice review and shared controls at " + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
    await page.evaluate(() => {
      localStorage.setItem("project", "pines");
      localStorage.setItem(
        "projects",
        JSON.stringify([
          {
            id: "pines",
            name: "Pines",
            shelves: [],
            studio: "",
            canvas: "",
            instructions: "",
          },
        ]),
      );
    });
    await page.reload();
    const input = page.getByLabel("Message Ashkeeper");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const click = (name: string) => button(name).click();
    const d = page.getByRole("dialog");
    if (width === 580) await click("Show sidebar");
    await click("Settings");
    await click("Voice");
    await d.getByLabel("Review dictation before inserting").check();
    await d.getByLabel("Reading speed").selectOption("200");
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem("voice.speed.pines")),
      )
      .toBe("200");
    await click("Use default voice settings for this project");
    await expect(d.getByLabel("Reading speed")).toHaveValue("180");
    await d.getByText("Try your own words").click();
    const sample = d.getByLabel("Preview text");
    await checkFormControls(d);
    await sample.focus();
    await checkFormControls(d);
    await sample.fill("Hello [Pat](https://example.invalid)");
    await expect(d.getByText("Spoken version · Hello Pat")).toBeVisible();
    await click("Preview voice");
    await click("Stop preview");
    await click("Close");
    await input.fill("Hi there");
    await input.evaluate((field: HTMLTextAreaElement) =>
      field.setSelectionRange(3, 8),
    );
    await click("Dictate message");
    await click("Done");
    const transcript = d.getByRole("textbox", {
      name: "Transcript",
      exact: true,
    });
    await expect(transcript).toHaveValue("test sentence");
    await checkFormControls(d);
    await transcript.fill("test sentence comma start now full stop.");
    await click("Format spoken punctuation");
    await expect(transcript).toHaveValue("test sentence, start now.");
    await d.getByText("Saved corrections").click();
    await expect(d.getByLabel("Heard phrase")).toBeVisible();
    await checkFormControls(d);
    for (const control of await d
      .locator("input:visible,textarea:visible")
      .all()) {
      await control.focus();
      await checkFormControls(d);
    }
    await d.getByLabel("Heard phrase").fill("test sentence");
    await d.getByLabel("Replace with").fill("Pat");
    await click("Save correction");
    await click("Apply corrections");
    await expect(transcript).toHaveValue("Pat, start now.");
    await click("Insert in draft");
    await expect(input).toHaveValue("Hi Pat, start now.");
    await click("Undo dictation");
    await expect(input).toHaveValue("Hi there");
    await expect
      .poll(() =>
        input.evaluate((field: HTMLTextAreaElement) => [
          field.selectionStart,
          field.selectionEnd,
        ]),
      )
      .toEqual([3, 8]);
    await click("Dictate message");
    await click("Done");
    await d.getByText("Saved corrections").click();
    await click("Apply corrections");
    await expect(transcript).toHaveValue("Pat");
    await click("Restore original");
    await expect(transcript).toHaveValue("test sentence");
    await click("Discard transcript");
    await expect(input).toHaveValue("Hi there");
    await input.fill("");
    await page.evaluate(() => localStorage.setItem("utterance", "misheard"));
    await click("Voice chat");
    await checkFormControls(d);
    const mode = d.getByLabel("Conversation mode");
    await mode.focus();
    await checkFormControls(d);
    await mode.selectOption("text");
    await expect(d.getByLabel("Talk over replies")).toHaveCount(0);
    await d.getByLabel("Review each turn").check();
    await click("Start conversation");
    await expect(transcript).toHaveValue("misheard");
    await checkFormControls(d);
    await transcript.focus();
    await checkFormControls(d);
    await expect(d.getByText("Review · Mic off")).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem("lastRequest")),
    ).toBeNull();
    await transcript.fill("a quiet example");
    await click("Use this turn");
    await expect(d.getByText("Example reply")).toBeVisible();
    await expect(button("Start conversation")).toBeVisible();
    const request = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("lastRequest")!),
    );
    expect(request.messages.at(-1).content).toContain("a quiet example");
    expect(JSON.stringify(request)).not.toContain("misheard");
    expect(
      await page.evaluate(() => localStorage.getItem("spokenChunk")),
    ).toBeNull();
    await click("Close");
  });

test("Voice cancellation during review and undo after a later edit", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("voice.review", "yes"));
  await page.reload();
  const input = page.getByLabel("Message Ashkeeper");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await input.fill("Keep");
  await click("Dictate message");
  await click("Done");
  const dialog = page.getByRole("dialog", { name: "Review dictation" });
  await expect(dialog).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("voice-lock")));
  await expect(dialog).toHaveCount(0);
  await expect(input).toHaveValue("Keep");
  await click("Dictate message");
  await click("Done");
  await click("Insert in draft");
  await expect(
    page.getByRole("button", { name: "Undo dictation" }),
  ).toBeVisible();
  await input.fill("Newer");
  await expect(
    page.getByRole("button", { name: "Undo dictation" }),
  ).toHaveCount(0);
  await expect(input).toHaveValue("Newer");
});

test("Voice single turn and paced replay use one local response", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("utterance", "an example");
    const api = (
      window as unknown as {
        __TAURI_INTERNALS__: {
          invoke: (cmd: string, args: { speed: number }) => Promise<unknown>;
        };
      }
    ).__TAURI_INTERNALS__;
    const original = api.invoke;
    api.invoke = async (cmd, args) => {
      if (cmd === "speak") {
        sessionStorage.setItem("replayRate", String(args.speed));
        if (args.speed === 180)
          localStorage.setItem("utterance", "please repeat that slower");
        return;
      }
      if (cmd === "dictate")
        sessionStorage.setItem(
          "recordCount",
          String(Number(sessionStorage.getItem("recordCount")) + 1),
        );
      return original(cmd, args);
    };
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Voice chat");
  await page.getByLabel("Conversation mode").selectOption("once");
  await click("Start conversation");
  await expect(
    page.getByRole("dialog").getByText("Example reply"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start conversation" }),
  ).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("recordCount"))).toBe(
    "1",
  );
  await page.evaluate(() =>
    localStorage.setItem("utterance", "another example"),
  );
  await page.getByLabel("Conversation mode").selectOption("continuous");
  await click("Start conversation");
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("replayRate")))
    .toBe("140");
  const request = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("lastRequest")!),
  );
  expect(JSON.stringify(request)).not.toContain("repeat that slower");
  await click("End");
});
test("Voice review guards changed corrections and still works offline", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("voice.review", "yes"));
  await page.reload();
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  const input = page.getByLabel("Message Ashkeeper");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await input.fill("Keep");
  await click("Dictate message");
  await click("Done");
  const d = page.getByRole("dialog");
  await d.getByText("Saved corrections").click();
  await d.getByLabel("Heard phrase").fill("hello");
  await d.getByLabel("Replace with").fill("hi");
  await page.evaluate(() =>
    localStorage.setItem(
      "work..dictation-corrections-v1",
      JSON.stringify([{ from: "x", to: "y" }]),
    ),
  );
  await click("Save correction");
  await expect(d.getByRole("alert")).toContainText("Saved corrections changed");
  await click("Discard transcript");
  await expect(input).toHaveValue("Keep");
  expect(
    JSON.parse(
      (await page.evaluate(() =>
        localStorage.getItem("work..dictation-corrections-v1"),
      ))!,
    ),
  ).toEqual([{ from: "x", to: "y" }]);
});

for (const width of [580, 1440]) {
  test(
    "Local calculation checks values without sending the draft at " + width,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      const draft = page.getByLabel("Message Ashkeeper");
      await draft.fill("What is 12.5% of 80?");
      await draft.press("Enter");
      const calc = page.getByRole("dialog", { name: "Local calculation" });
      await expect(calc.locator("output")).toHaveText("10");
      await calc.getByText("Show calculation steps").click();
      await expect(calc.getByRole("listitem")).toHaveCount(2);
      await calc.getByText("Replace draft with result").click();
      await expect(draft).toHaveValue("10");
      await draft.fill("/calc 0.1 + 0.2 = 0.3");
      await draft.press("Enter");
      await expect(calc.locator("output")).toHaveText("Equal");
      await page.keyboard.press("Escape");
      await expect(calc).toHaveCount(0);
      await draft.fill("/calc 33 / 0");
      await draft.press("Enter");
      await expect(calc.getByRole("alert")).toContainText("Division by zero");
      await page.keyboard.press("Escape");
      await expect(draft).toHaveValue("/calc 33 / 0");
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).toBeNull();
    },
  );
}

for (const width of [580, 1440]) {
  test(
    "Table separator shared form controls and local command ownership at " +
      width,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 580 ? 520 : 860 });
      await page.reload();
      const draft = page.getByLabel("Message Ashkeeper");
      await page
        .locator("form input[type=file]")
        .setInputFiles({
          name: "mixed.csv",
          mimeType: "text/csv",
          buffer: Buffer.from("group;name,detail\n100;A," + "x".repeat(220)),
        });
      const explore = page.getByRole("button", { name: "Explore table" });
      await expect(explore).toBeVisible();
      await draft.fill("/calc 2 + 3");
      await draft.press("Enter");
      await expect(
        page.getByText("Remove the attachment to calculate locally."),
      ).toBeVisible();
      await explore.click();
      const table = page.getByRole("dialog", { name: "Explore table" });
      await expect(table.getByRole("alert")).toContainText(
        "Multiple field separators",
      );
      const separator = table.getByRole("combobox", {
        name: "Field separator",
      });
      await checkFormControls(table);
      await separator.focus();
      await checkFormControls(table);
      await separator.selectOption(";");
      await table.getByText("Show full cell").click();
      await expect(table.getByText("Collapse cell")).toBeVisible();
      await table.getByText("Choose columns", { exact: false }).click();
      await table.getByRole("checkbox").first().uncheck();
      await table.getByText("Discard column changes").click();
      await expect(table.getByText("Apply columns")).toBeDisabled();
      await expect(table.getByText("Save matches as JSON")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(draft).toHaveValue("/calc 2 + 3");
      expect(
        await page.evaluate(() => localStorage.getItem("lastRequest")),
      ).toBeNull();
    },
  );
}
