# Creating and chatting by the fire

![The Keeper thinking, reading, playing music, drawing and presenting a picture](keeper-poses.png)

## 0.107.0 · Fix a picture

With **Reasoning** on and a matching vision adapter installed, a local image check can flag a **Possible mismatch**. Choose **Fix it** to make one new version with the previous picture as a reference. Ashkeeper asks the chat model for a correction. If it can't use the suggestion, the original description and reference still guide the redraw. Compare the two and keep the one you like. A review can miss a detail or flag something that was already right.

Try “Make the first image snowy, same layout and style”. Referencing the original helps preserve characters and framing, though details can still change.

## 0.108.0 · See the work

The Keeper puts on glasses for the Journal, considers a request, draws, plays music and presents your results. For a simple reply, open **More reply actions** to see its timestamp and model.

Use the fullscreen icon below an image or map. Zoom with **+** and **−**, drag to pan, press **0** to fit, then **Escape** to return to the same point in chat.

## 0.109.0 · Connect steps and come back later

- Ask “Draw a misty port and compose music for it”. When the planner links those steps, the music uses the port description. “Score the first image” picks an earlier result by number.
- Saved chats restore queued messages paused. Select **Resume messages** when ready. After canceling a queued message, you have ten seconds to undo.
- Automatic mode can retry eligible interrupted background work once, skipping completed steps. Keep Ashkeeper open while a queue runs. Source edits, mixes and project changes still need review.
- Temporary chats can undo and redo turns in memory until you leave. Project changes keep their separate safeguards.

## 0.110.0 · Give the fire a rest

**Appearance and shortcuts → Fireside power → Automatic** pauses decorative motion on battery or after 45 seconds of inactivity. Typing or moving the pointer wakes the scene when plugged in. **Full** keeps motion available. Reduced motion takes priority.

Chat and vision now look up the selected model directly. Ashkeeper remembers whether a model supports reasoning and checks for changed files before reusing a running model.

### Repeating the checks

Use a production preview as described in the [0.102 performance notes](releases-099-102.md). Add `ASHKEEPER_REST=yes` with `--timeout=85000` and `-g "Fireside performance sample"` to measure the resting scene. Use `-g "Streaming cost sample"` for a 240-message chat and set `ASHKEEPER_LONG=yes` to test 2,400 messages. The browser tests simulate desktop responses. They measure interface work separately from inference.

On the Apple silicon test Mac, three Chromium runs at 1440 × 860 held 60 fps. The animated campsite used 72–92 ms of main-thread time per idle second. A separate sample after 45 seconds of inactivity used 23 ms per second, with no active animations. These results don't measure GPU power or battery life.

In three 2,400-message conversations the browser displayed at most 60 messages at once. The median main-thread time for a simulated 100-chunk reply was 527 ms.
