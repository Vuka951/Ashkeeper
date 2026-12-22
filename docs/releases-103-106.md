# Changing models and making maps by the fire

## 0.103 · Pick a model in chat

Click the **model name at the top left**. Open **Images** to pick an installed model or leave **Automatic** on. Chat, images, music and voice have separate settings. Sound effects use Stable Audio. Vocals require ACE-Step.

![The Images menu in chat with Automatic and Refine prompts selected](chat-models.png)

Ask “Generate a top-down map of a city”. This requests an illustration. For an editable layout, ask “Make a playable walled city map with a river”.

![Playable city with bridges over the river and a wall around its streets](playable-city.png)

## 0.104 · Let the Keeper refine your idea

**Images → Refine prompts** is on by default. Your local chat model can flesh out a short description. **Reasoning** adds a second look at the prompt. Turn refinement off to keep your wording. Expand **Details** under a result to see the render prompt.

The same layout system guides settlements and landscapes at different densities. For a particular shape, attach a drawing. Illustrated streets and buildings can shift as the image model paints them.

| SD-Turbo | DreamShaper 8 LCM |
| --- | --- |
| ![Red rooftops along curved city streets](city-turbo.png) | ![Overhead city with a central circle and radial avenues](city-dreamshaper.png) |

These are local test renders from tuning the layout guide. The two examples use different settings.

## 0.105 · Try another take

Choose **Try** with another installed image model under the result to reuse its prompt and seed without changing your default. Use **Regenerate** for a fresh seed. Select **Compare** to inspect both versions or **Edit image** to work on one. Click a map to enlarge it.

## 0.106 · Follow up and check the result

Try “Make the first image snowy” after several creations. When **Reasoning** is on and a matching vision adapter is installed, the local model can check the finished picture against the request. It can miss mistakes. A warning leaves the picture intact and lets you decide whether to try again.

Long replies now update in batches. The performance test streams 100 chunks into a 240-message chat with simulated desktop events. It measures browser work independently of model generation speed.

### Local performance check

Medians from three Chromium runs per build on the same Mac, using production web assets. Idle work varied between runs (79–90 and 81–98 ms per second respectively). These samples show an improvement during streaming. They don't establish a battery life improvement.

| Browser measurement | 0.105.0 | 0.106.0 |
| --- | ---: | ---: |
| Main thread time during one streamed reply | 610 ms | 433 ms |
| Scripting time during that reply | 369 ms | 146 ms |
| Main thread time while typing | 93 ms | 92 ms |
| Idle main thread time per second | 87 ms | 91 ms |
| Campsite frame rate | 60 fps | 60 fps |
