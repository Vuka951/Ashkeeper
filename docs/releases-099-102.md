# By the fire in Ashkeeper 0.99–0.102

## 0.99 · Picking up where you left off

Ask a follow-up during a render. If you choose **Stop generation**, reopening Ashkeeper leaves that job stopped. An unexpected interruption can still trigger one automatic retry for eligible jobs. In Studio, expand a recording to listen. Collapse it to stop playback.

## 0.100 · A more expressive Keeper

Watch the Keeper sketch, unfold a map or present a recording as you work. Open the trees menu and choose **Changing** for clear skies, rain and snow on a 20-minute cycle. Weather runs locally. Try greeting the owl or petting the fox before your first message.

![The Keeper unfolds a map beside the fire in a compact window](fireside-map-compact.png)

## 0.101 · Follow up naturally

- Try “Add a room called Moon Vault south of the second junction and put a chest in Moon Vault”.
- With project memory enabled, pin a portrait and ask “Draw the same character at night”. Details can vary between images.
- Turn on **Remember new creations** in Journal → Creations to recall descriptions across chats in the same project. This is optional and starts off.
- In Automatic Fireside voice chat, opt into **Listen after creations** before starting. The microphone stops during generation. It can resume after a successful save within three minutes. Switching away, locking or ending the session cancels the follow-up. This setting starts off each session.

## 0.102 · Long chats and battery life

Scroll back through history or use **Earlier messages** and **Latest**. Ashkeeper renders up to 60 messages at once. The rest remain in the conversation. Changing chat models frees the previous idle engine.

Open **Appearance and shortcuts → Fireside power**. Automatic pauses scene animations on battery. Saver keeps the scene still. Full allows animation on battery. Reduced motion takes priority.

### Local performance check

Chrome at 1440 × 860, production build with a simulated desktop backend, 240 messages. These measurements cover the frontend only. Battery status was simulated.

| Measurement | Animated, 3 runs | On battery, 2 runs |
| --- | ---: | ---: |
| Idle main-thread time per second | 71–80 ms | 14–16 ms |
| Active animations | 12 | 0 |
| Main-thread time typing the same prompt | 86–87 ms | 85–87 ms |
| Frame rate | 60 fps | 60 fps |

To repeat, run `npm run build` and serve the frontend with `npx vite preview --host 127.0.0.1 --port 1420 --strictPort`. In another terminal run `ASHKEEPER_BENCH=yes CHROME_CHANNEL=chrome npm run test:ui -- --timeout=60000 --repeat-each=3 --workers=1 -g "Fireside performance sample"`. Add `ASHKEEPER_ECO=yes` to simulate battery power.
