# Contributing to Ashkeeper

Follow the [setup guide](README.md#build-and-run-from-source) first. Use a throwaway conversation for tests and screenshots.

## Where changes belong

| Path | Responsibility |
| --- | --- |
| `src/App.tsx` | Compose the chat, library and dialogs |
| `src/components/` | Feature folders with one default-exported component per PascalCase file. Put shared controls under `shared/`. |
| `src/globals.css` | Tailwind theme tokens. Style components with utilities. |
| `src/lib/queries/` | TanStack Query, Tauri IPC and streamed reply state |
| `src/lib/constants/` | Built-in Cinders and shared control styles |
| `src/lib/types/` and `src/lib/utils/` | Shared types, excerpt selection and prompt assembly |
| `src-tauri/src/engine.rs` | Loopback inference process, cancellation, model switching and streaming |
| `src-tauri/src/models.rs` | File selection, inventory and download verification |
| `src-tauri/src/canvas.rs` | Image model registry, offline rendering and PNG export |
| `src-tauri/src/store.rs` | SQLite history and model registry |
| `tests/` | Prompt unit tests and desktop UI tests |

Keep file access and process management in Rust. Treat attachments and model output as untrusted text. Don't load remote images from responses or give a model unrestricted access to the shell. Keep app data, credentials, personal file paths and model weights out of commits.

The native recorder and speech adapters live in `src-tauri/src/voice/`. Run `cargo test --locked synthetic_dictation -- --ignored` from `src-tauri` with `ASHKEEPER_TEST_WHISPER` pointing to the multilingual base model and `ASHKEEPER_TEST_WAV` pointing to a 16 kHz mono WAV of "Please review my code and explain the changes." The macOS test `render_without_playback` synthesizes a sentence to a temporary file. Neither test opens the microphone.

## Chat and attachments

Send the selected model only chat messages, the active Cinder instructions and excerpts from a file the user attached. Keep model output as text. Chat must never run local actions or search a folder. Old action results remain visible in saved conversations. Exclude those turns from new prompts and leave unused collections intact on upgrade.

## Canvas

Keep image weights and chat weights in separate directories. Canvas takes a model ID, a prompt, a seed, an optional LoRA ID and an optional quick draft flag. Keep LoRAs optional and separate from presets. Filter checkpoints and adapters by base family. Legacy downloads remain in place and use the same installed list. Use standard steps and keep engine tags out of user text. Rust chooses the engine, file, dimensions and sampler. Keep prompts out of process arguments and remove metadata before exposing the image. Never let a model specify an output path.

For the native smoke test, put `sd-cli` on PATH and point `ASHKEEPER_TEST_IMAGES` at the directory containing the downloaded DreamShaper GGUF. From `src-tauri/`, run `cargo test --locked local_canvas -- --ignored`. It generates one picture with a fixed seed and checks the exported pixels. For a community checkpoint, set `ASHKEEPER_TEST_CHECKPOINT` to its `sd15-<sha256>` or `sdxl-<sha256>` ID. To exercise a LoRA, set `ASHKEEPER_TEST_LORA` to its `addon-<sha256>` or `xladdon-<sha256>` ID. This test never downloads weights. For interactive checks, try both image downloads on a clean profile, interrupt a render, save the previous PNG, and switch back to a chat.

To test real map downloads, run `cargo test --locked local_map_presets -- --ignored` with the same setup. This test needs a network connection. It downloads both LoRAs from Civitai, checks their hashes and renders two maps in a temporary directory. The test uses a hard link to DreamShaper, so keep the temporary directory on the same volume. Set `ASHKEEPER_TEST_OUTPUT` to an existing directory to keep the two test PNGs.

## Run checks

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:ui
cd src-tauri
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

The Playwright tests use a test-only IPC implementation. They check chat interaction at desktop and narrow widths without downloading a model. To use an installed Chrome on macOS or Linux, run `CHROME_CHANNEL=chrome npm run test:ui`.

After `npm run build`, check the packaged frontend with `ASHKEEPER_PREVIEW=1 npm run test:ui -- -g "Canvas only restores"`. This starts a separate preview server on port 4173. The full preview suite uses `--grep-invert "Portable adventure checkpoint"` because those two cases import TypeScript through the development server.

Follow the [shared control sizing rule](AGENTS.md#keep-form-controls-consistent) for UI changes. Run the form checks in WebKit as well. This catches native dropdown sizing differences on macOS.

```sh
npx playwright install webkit
ASHKEEPER_WEBKIT=1 npm run test:ui -- -g "shared form controls"
```

To exercise a real model, set `ASHKEEPER_TEST_MODEL` to the absolute path of a local Qwen 3.5 2B GGUF and run `cargo test --locked local_inference -- --ignored` inside `src-tauri/`. The test starts llama-server, requests a short numeric answer and stops it.

To compare code edits on synthetic fixtures, run `python3 scripts/evaluate-code.py --constrain /path/to/llama-server /path/to/local.gguf`. Add model paths to compare them sequentially. This checks exact text on six small changes. No generated code is run. Use the same hardware, model files and context settings when comparing changes. The test only measures the initial edit response.

Before submitting a UI change, check keyboard focus, reduced motion, narrow windows and the empty model library. For engine changes, check cancellation during startup, switching models and reopening offline. Include the OS, model and llama.cpp version when reporting a failure. Remove private content from logs.

## Desktop previews

[Desktop CI](.github/workflows/desktop.yml) runs on pushes to main, pull requests and manual dispatch. The macOS, Windows and Ubuntu runners build their native installers independently. Linux runs the full Playwright suite in Chromium. macOS runs form controls, chat recovery and history management in WebKit. Windows runs the same checks in Chromium. The Rust suite skips tests that need real model weights or system voices by default.

Push and manual runs upload the DMG, NSIS installer and DEB for 14 days. Pull requests build without publishing artifacts. The workflow has read-only repository access. Check the version in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` and both lockfiles before cutting a new build.

After a successful run, use a clean checkout of the exact tag and download the three matching preview artifacts into a separate directory. For an unsigned preview, run `node scripts/preview-checksums.mjs /path/to/preview > /path/to/preview/SHA256SUMS`. Verify with `shasum -a 256 -c SHA256SUMS` inside that directory. The script checks filenames, container signatures and sizes before hashing. It cannot authenticate the publisher. Keep signed update artifacts in the separate release verification workflow.

The macOS and Windows jobs share the DESKTOP_TESTS filter. Extend it for new interactions that need both engines. Linux also checks the bundled syntax worker, patch review, table explorer, local arithmetic and Canvas restoration against the production frontend.

### Packaging the engines

`scripts/engines.mjs` pins the source archives and SHA-256 checksums for llama.cpp, whisper.cpp, stable-diffusion.cpp and its GGML submodule. Verify new digests against upstream before changing them. Build on each target OS. Run `npm run engines` to compile the tools and stage their license notices. The package script applies `src-tauri/standalone.json` so Tauri installs all three executables beside Ashkeeper. Keep the platform suffix on staged files. Tauri removes it when bundling.

Check the installed app on a machine without developer tools. Download a model, disconnect, send a message and test dictation with the optional speech model. Run Canvas with an image model and save a PNG. Check the release files against SHA256SUMS. Never include a model, conversation, recording or personal configuration in the installer.

### Catalog checks

Run `cargo test --locked live_catalog -- --ignored` from `src-tauri` to check public search responses from Hugging Face and Civitai. This sends example search terms and retrieves metadata only. Keep search opt-in. The webview sends an ID for downloads. Rust owns the catalog URLs, filenames, size limits and hash checks. Use disposable files for removal tests.

## Check Studio on Apple silicon

Install both models from Studio. From `src-tauri`, run the native smoke test against those local weights.

```sh
ASHKEEPER_STUDIO="$HOME/Library/Application Support/io.github.vuka951.ashkeeper/studio" cargo test --locked local_studio -- --ignored --nocapture
```

The test generates a WAV with each model. The browser suite uses a synthetic stereo clip for playback, seeking, saving and cancellation. Keep model files, sample audio and local Python environments out of Git.
