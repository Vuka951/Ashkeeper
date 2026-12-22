# Around the fire · 0.95 through 0.98

## 0.95 · The campsite

Open the trees in the top bar to choose snow, rain, daylight or night. Watch the Keeper change expression, take notes and draw. Secondary actions appear on hover and keyboard focus. Open **More tools** for search, downloads and system load. Reduced motion keeps the scene still.

![The Keeper at a snowy campsite](snow.png)

## 0.96 · Ask aloud

Try “Draw a little house in the forest” in **Voice chat**. Spoken requests use the same local tool planner as typed messages. You can answer a follow-up aloud. The mic stops when a tool takes over. Start voice chat again to keep talking.

**Journal → Creations → Remember new creations** is off by default. Turn it on separately in General or a project to let later chats use matching descriptions from new creations. Temporary chats and chats with memory disabled stay separate.

## 0.97 · Make things together

- Watch a rough image draft appear when the engine provides one. Use **Edit image → Add copy to chat** to keep both versions.
- Try “Make a cave with two T-junctions leading to a great hall.” Then ask “Add a room called Moon Vault south of the second junction.” The map reveals the computed layout as it opens.
- Try “Draw the same character at night” in a project. Pinned references help keep details consistent. Results vary by model.
- Ask “Mix cavern music, dripping ambience and a bat screech.” Play the layers together in chat. Music and sound models must be installed.

## 0.98 · Find and recover work

Search the **Journal** by chat title or text, project name, map caption or media prompt. Pictures and audio come from Canvas and Studio history. Chat-only copies remain in the conversation.

In a workspace, open **Undo history → Keep undo history after restart** to retain up to eight edits within 2 MB per project. This is optional and starts off. Changing the setting clears the undo and redo stacks.

**Settings → About** offers a cancellable download when a release has an installer and matching signature for this platform and the app has a verification key. Installation stays manual.

## Fireside performance

Three local runs per build in Chrome with a 240-message chat at 1440 × 860, motion enabled. These are medians for the production frontend with a simulated desktop backend. They measure browser work, excluding model inference.

| Measurement | 0.94 | 0.98 |
| --- | ---: | ---: |
| Main thread while typing the same prompt | 882 ms | 104 ms |
| Idle main thread per second | 158 ms | 112 ms |
| Frames per second | 60 | 60 |
| Active animations during sample | 51 | 12 |

To repeat on macOS, run `npm run build` and serve `dist` with `npx vite preview --host 127.0.0.1 --port 1420 --strictPort`. In another terminal run `ASHKEEPER_BENCH=yes CHROME_CHANNEL=chrome npm run test:ui -- --timeout=60000 --repeat-each=3 --workers=1 -g "Fireside performance sample"`. To compare an older build, serve its production files and use the same test from this version.
