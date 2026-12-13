<p align="center"><img src="public/keeper.png" width="104" alt="Keeper holding a small flame"></p>

# Ashkeeper

The storm has taken the last tower on the ridge. Your laptop has three hours of battery left, the bug is still there, and the little figure in the purple hood has just put another log on the fire.

Pull up a chair. The Keeper can still read your code.

Ashkeeper runs a language model on your computer. Download it before the storm, then ask questions, talk through a draft, or bring a stubborn piece of code to the fire. Your chats stay on this machine. You don't need an account.

![Ashkeeper's new chat screen with the Keeper and the model picker](docs/home.png)

This is an early desktop build. The macOS version has run on Apple silicon with Qwen 3.5 2B. Windows and Linux share the codebase and still need native testing.

## Download a preview

Open [Desktop builds](https://github.com/Vuka951/Ashkeeper/actions/workflows/desktop.yml?query=branch%3Amain), sign in to GitHub and pick a successful **main** run. Look under **Artifacts**. Unzip the download for your computer.

| Artifact | Inside |
| --- | --- |
| Ashkeeper-macOS-arm64 | DMG for Apple silicon |
| Ashkeeper-Windows-x64 | NSIS installer for 64-bit Windows |
| Ashkeeper-Linux-x64 | DEB package for 64-bit Ubuntu 24.04 |

These are developer previews. They expire after 14 days and have no trusted publisher signature. macOS builds are not notarized. If your system blocks a preview, build from source instead. Install [llama.cpp](https://github.com/ggml-org/llama.cpp/releases) separately and make sure `llama-server` is on PATH. The installers leave out models, Whisper and personal data. Once the app opens, skip to [First conversation](#first-conversation).

## Build and run

Use Node.js 24 LTS or 26 with npm, stable [Rust](https://rustup.rs/), and a recent [llama.cpp](https://github.com/ggml-org/llama.cpp/releases) build. Install the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

| Platform | Setup |
| --- | --- |
| macOS | Install the Xcode Command Line Tools with `xcode-select --install`. Install llama.cpp with `brew install llama.cpp`. |
| Windows | Install Microsoft C++ Build Tools with Desktop development with C++, WebView2, and the MSVC Rust toolchain. Try `winget install llama.cpp`. |
| Linux | Install ALSA development headers such as `libasound2-dev`, WebKitGTK 4.1 and the other Tauri development packages for your distribution. Put a compatible llama.cpp release on your PATH, keeping its shared libraries together. |

Check that `node -v`, `cargo -V` and `llama-server --version` work in a new terminal. On macOS or Linux, run `source "$HOME/.cargo/env"` if Rust is installed but the shell cannot find Cargo.

```sh
git clone https://github.com/Vuka951/Ashkeeper.git
cd Ashkeeper
npm ci
npm run tauri dev
```

The desktop command starts Vite and the Rust application. The first compilation takes a few minutes. Opening the Vite URL alone won't connect to the native commands.

To make a standalone desktop build, run `npm run tauri build`. Look under `src-tauri/target/release/bundle/`. On macOS use `npm run tauri build -- --bundles app` to build just the .app. The installed app starts and stops llama-server itself. Keep llama.cpp installed. It looks for the executable beside the app binary, in the usual Homebrew locations, or on PATH.

## First conversation

1. Open **Model library** and select **Add a GGUF file**. Choose a trusted chat model with a built-in chat template. Ashkeeper remembers its location without copying the weights.
2. If you have no model yet, choose the [Qwen 3.5 2B Q4_K_M download](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF). Allow about 1.3 GB of disk space. Ashkeeper checks the SHA-256 digest before adding the file.
3. Send a message with Enter. Shift+Enter inserts a line break. Use the stop button or Escape to interrupt a reply. Switch models from the top left. The next message loads your selection.
4. Quit and reopen the app without a network connection to check your setup.

## Teach the Keeper a trick

A Cinder is a set of instructions you can reuse. Choose **Cinders → New Cinder**, give it a name, and tell the Keeper how to help. Here's one called "Rubber duck" for the next time a bug survives three cups of coffee.

> Ask me what I expected the code to do, then what happened. Ask one question at a time. Let me find the bug before you suggest a fix.

Choose **Save and use** to apply it to this chat. The pencil lets you edit or delete your own Cinders. The built-in three are always available. To switch off a Cinder, click its name in the composer. Cinders provide instructions and have no file permissions.

## Chat tips

**Reasoning** appears for files starting with `Qwen3.5-`. It requests thinking through the model's chat template. Support depends on the template and llama.cpp version.

**Attachments** accept one searchable PDF or UTF-8 text file per message, including Markdown and code. Choose a file up to 20 MB. For PDFs the reader examines the first 100 pages. It picks up to four excerpts using words from your question. Ask about a specific topic for better results. Scans require OCR beforehand. Reattach a file to ask about another passage.

## Build a Bonfire

A Cinder gives the Keeper one job. A Bonfire puts several jobs in order. For example, start with **Review code** and follow it with **Explain a topic**. Paste in a function and the Keeper will review it, then explain the review in plain language.

Choose **Bonfires → New Bonfire**, name the sequence and pick two to five steps. Each step sees the previous answer. You can inspect each result, stop early or append the final answer to your draft. Closing the window discards the results. Bonfires remember their instructions even if you later change a Cinder. They cannot run the file agent.

## Give the Keeper one errand

Open **File agent** and try "Find my invoices". A local model can suggest a filename search or a single folder to create. Review the suggestion or set the action yourself. Choose the folder in the system picker each time. Creating a folder requires another confirmation and never replaces an existing item.

Search reads filenames only. It checks up to 10,000 entries, six levels down, and returns at most 60 matches. It skips dotfiles, symbolic links and `node_modules`. The list stays in the dialog unless you add it to your draft. Check the names before you send them.

## Talk to the Keeper

Click the microphone, speak, then click **Done**. Whisper adds the words at your cursor. Edit the draft and press Enter when you're ready. Escape discards the recording. The microphone stops after two minutes.

Install [whisper.cpp](https://github.com/ggml-org/whisper.cpp) for dictation. On macOS, use `brew install whisper-cpp`. Check that `whisper-cli` is on PATH, then restart Ashkeeper. Under **Voice**, download the multilingual [Whisper Base model](https://huggingface.co/ggerganov/whisper.cpp) once, or put `ggml-base.bin` in the app's `models/` folder. Choose a language if automatic detection struggles with short phrases.

Click the speaker below a reply to hear it. Escape stops playback. **Voice** lets you change speed and turn on automatic reading. The app uses macOS `say`, Windows PowerShell with System.Speech, or `espeak-ng` on Linux. Reading works without Whisper.

Ashkeeper passes audio to Whisper in memory. It saves the text as part of your conversation when you send it.

## Data on your computer

Ashkeeper uses the system application data directory under `io.github.vuka951.ashkeeper`.

| OS | Directory |
| --- | --- |
| macOS | `~/Library/Application Support/io.github.vuka951.ashkeeper/` |
| Windows | `%APPDATA%\io.github.vuka951.ashkeeper\` |
| Linux | `$XDG_DATA_HOME/io.github.vuka951.ashkeeper/` or `~/.local/share/io.github.vuka951.ashkeeper/` |

The unencrypted `ashkeeper.sqlite` stores chats, custom Cinders, Bonfires, attachment names and registered model paths. Replies may quote private file content. Downloaded weights go in `models/`. To back up, close Ashkeeper and copy this directory. Back up model files added from other folders separately. Moving them requires adding them again.

The engine listens on a random loopback port with a per-process token. The app starts one model at a time with a 4,096-token context. It sends recent turns that fit a character estimate. Long prompts may still exceed the model's context. The app only needs external network access for optional model downloads after installation.

## Development

See [Contributing](CONTRIBUTING.md) for the architecture, tests and checks.

[MIT license](LICENSE). Model weights have their own licenses and stay outside this repository.
