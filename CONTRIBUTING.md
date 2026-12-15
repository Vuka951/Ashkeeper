# Contributing to Ashkeeper

Follow the [setup guide](README.md#build-and-run) first. Use a throwaway conversation for tests and screenshots.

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
| `src-tauri/src/store.rs` | SQLite history and model registry |
| `tests/` | Prompt unit tests and desktop UI tests |

Keep file access and process management in Rust. Treat attachments and model output as untrusted text. Don't load remote images from responses or give a model unrestricted access to the shell. Keep app data, credentials, personal file paths and model weights out of commits.

The native recorder and speech adapters live in `src-tauri/src/voice/`. Run `cargo test --locked synthetic_dictation -- --ignored` from `src-tauri` with `ASHKEEPER_TEST_WHISPER` pointing to the multilingual base model and `ASHKEEPER_TEST_WAV` pointing to a 16 kHz mono WAV of "Please review my code and explain the changes." The macOS test `render_without_playback` synthesizes a sentence to a temporary file. Neither test opens the microphone.

## Bonfires

The Bonfires library reads two existing SQLite collections. Keep file-only Bonfires in `commands` so they work by name in chat without a model. Save Cinders in `workflows` with any trailing file steps in the optional `files` field. Count both kinds toward the five-step limit. Cinders generate text only. Keep the explicit review and folder choice before file actions, even when the answer supplies `{input}`. Opening the library must leave chat permissions intact. Leaving a file run must release its folder.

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

Follow the [shared control sizing rule](AGENTS.md#keep-form-controls-consistent) for UI changes. Run the form checks in WebKit as well. This catches native dropdown sizing differences on macOS.

```sh
npx playwright install webkit
ASHKEEPER_WEBKIT=1 npm run test:ui -- -g "shared form controls"
```

To exercise a real model, set `ASHKEEPER_TEST_MODEL` to the absolute path of a local Qwen 3.5 2B GGUF and run `cargo test --locked local_inference -- --ignored` inside `src-tauri/`. The test starts llama-server, requests a short numeric answer and stops it.

Before submitting a UI change, check keyboard focus, reduced motion, narrow windows and the empty model library. For engine changes, check cancellation during startup, switching models and reopening offline. Include the OS, model and llama.cpp version when reporting a failure. Remove private content from logs.

## Desktop previews

[Desktop CI](.github/workflows/desktop.yml) runs on pushes to main, pull requests and manual dispatch. The macOS, Windows and Ubuntu runners build their native installers independently. Linux runs the full Playwright suite in Chromium. macOS checks form dimensions in WebKit. The Rust suite uses temporary folders and skips tests that need real model weights or system voices.

Push and manual runs upload the DMG, NSIS installer and DEB for 14 days. Pull requests build without publishing artifacts. The workflow has read-only repository access. Check the version in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` and both lockfiles before cutting a new build.

### Packaging the engines

`scripts/engines.mjs` pins the source archives and SHA-256 checksums for llama.cpp and whisper.cpp. Verify new digests against upstream before changing them. Build on each target OS. Run `npm run engines` to compile the tools and stage their license notices. The package script applies `src-tauri/standalone.json` so Tauri installs both executables beside Ashkeeper. Keep the platform suffix on staged files. Tauri removes it when bundling.

Check the installed app on a machine without developer tools. Download a model, disconnect, send a message and test dictation with the optional speech model. Check the release files against SHA256SUMS. Never include a model, conversation, recording or personal configuration in the installer.
