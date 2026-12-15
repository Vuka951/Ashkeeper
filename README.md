<p align="center"><img src="public/keeper.png" width="104" alt="Keeper holding a small flame"></p>

# Ashkeeper

The storm has taken the last tower on the ridge. Your laptop has three hours of battery left, the bug is still there, and the little figure in the purple hood has just put another log on the fire.

Pull up a chair. The Keeper can still read your code.

Ashkeeper runs a language model on your computer. Download it before the storm, then ask questions, talk through a draft, or bring a stubborn piece of code to the fire. Your chats stay on this machine. You don't need an account.

![Ashkeeper's new chat screen with the Keeper and the model picker](docs/home.png)

This is an early desktop build. The macOS version has run on Apple silicon with Qwen 3.5 2B. Windows and Linux share the codebase and still need native testing.

## Download a preview

Grab the installer for your computer from [GitHub Releases](https://github.com/Vuka951/Ashkeeper/releases). Look for **v0.3.0** or newer. The chat and dictation engines travel with the Keeper. You choose the model after you open the app.

| Computer | What to open |
| --- | --- |
| Mac with Apple silicon | Open the DMG and drag Ashkeeper into Applications. |
| Windows x64 | Run the setup EXE. It includes the WebView2 offline installer. |
| Ubuntu 24.04 x64 | Open the DEB in App Center. Allow it to fetch any missing system libraries and eSpeak NG. |

The x64 builds target CPUs with AVX2. These previews have no trusted publisher signature or Apple notarization. Your OS may block them. Check the release checksums before opening a download. If your device requires a signed installer, follow your administrator’s policy.

## Build and run from source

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

For a standalone installer, install CMake, curl and tar, then run `npm run package -- --bundles dmg` on macOS, `npm run package -- --bundles nsis` on Windows or `npm run package -- --bundles deb` on Ubuntu. The first build downloads and verifies the engine sources and compiles them for your host. Look in `src-tauri/target/release/bundle/`. The plain Tauri development build uses tools on PATH or in Homebrew instead.

## First conversation

1. Click **Choose model** in the message box. Start with [Qwen 3.5 2B](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) (1.28 GB) on an 8 GB laptop. [Qwen 3.5 4B](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF) (2.74 GB) takes more memory. Ashkeeper checks each download against its SHA-256 digest.
2. Already have a trusted chat model with a chat template? Choose **Add a GGUF file** instead. Ashkeeper remembers its location.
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

Choose **Bonfires → New Bonfire**, give it a name and pick up to five steps. Use **Add step** to keep going. A pair of Cinders can work through a draft together. The second gets the first one's answer. Each Bonfire keeps its own copy of those instructions.

You can also finish with a file action. Try **Explain a topic → Append to note**. Enter the name of an existing note such as `Study.md` and put `{input}` in the text field. Save the Bonfire, enter a topic and click **Run Bonfire**. When the Keeper finishes, choose **Review file steps**. Edit the answer if needed, check the preview and choose a folder to run the steps. You can also append the answer to your chat draft.

Cinders always run first. Their output can fill a field you marked with `{input}`. It can't choose the actions or approve them. A Bonfire made entirely of file steps runs by name in chat, even without a model. [Try the trip example](#send-the-keeper-on-an-errand).

## Ask in chat

Type your request in ordinary chat. Ask “What can you do with files?” or “Show my commands” for the built-in actions and saved file Bonfires. Asking what the Keeper can do won’t open a folder. From v0.8.0, you’ll find previously saved commands under **Bonfires**. Their chat shortcuts still work.

Try “Can you list all files on my desktop that are images?” The Keeper looks up Desktop on your computer. You can also name Documents, Downloads, Pictures, Music or Videos. You may still see a permission prompt. Ashkeeper checks common image extensions without opening the images. It lists visible files directly in the folder, up to 2,000 results or 50,000 entries. The list is saved in this chat. The Keeper can do this even before you choose a model.

Lost a folder? Ask “Find a folder called Archive.” If you’ve connected a folder, the Keeper searches inside it. Otherwise it asks once to search Desktop, Documents, Downloads and Pictures. To narrow the search, try “Find a folder called Archive in Downloads.” It skips links, hidden folders and `node_modules`, searches up to six levels deep and returns up to 40 matches.

Say “Use that folder” for a single result or “Use folder 2” for a numbered match. You can also ask “Show images in the Travel folder.” The Keeper can open a single exact match directly. When several folders match, you choose. Connecting a different folder ends the previous connection.

For a longer errand, choose a local model. Try **“Can you duplicate the screenshots on Desktop so there are copies of both?”** Watch the search unfold in chat. If the Keeper comes back empty-handed, it can try another search. If there are three screenshots, you get to pick the two you meant.

Ashkeeper recognizes screenshots by filename. It skips common copy suffixes and gives each new file a fresh name, like `Screenshot copy 2.png`. It compares the bytes before it reports success. You can copy up to ten images or PDF, CSV, TXT and Markdown files at once, each up to 64 MiB. Choose files directly inside the selected folder. Hidden files and links are off limits.

For notes, try “Find my packing list and add a raincoat” or “In Plans.md change Monday to Friday.” Ashkeeper checks that the original text occurs exactly once before replacing it.

Try a few turns in the same chat.

| Ask the Keeper | What happens |
| --- | --- |
| “What files are in Downloads?” | Lists visible files directly inside Downloads. |
| “Create a note called Trip.md in Documents” | Asks before creating a new Markdown or text file. Existing files stay put. |
| “Append Pack a coat to it” | Adds a line to the note. |
| “Preview it” | Saves up to 16 KiB of UTF-8 text or code in this chat. |
| “Check it” | Shows the file size and last modification time. |
| “Rename it to Journey.md” | Shows both names. The extension must stay the same. |
| “Open it” | Asks before handing the document to your system’s default app. |

If a search returns several files, try “Open the second one.” Renaming works on individual images, PDFs, CSV, Markdown and text documents. Opening supports those formats except SVG. The receiving app has its own privacy settings and may use the internet. Ashkeeper can’t delete files or run shell commands.

### Folder access

For searches, folder creation, note edits, copies and moving those copies, choose **Allow once** or **Allow for this chat** when the action comes up. Approval applies only to that action in that folder. Each prompt describes whether it includes subfolders. Cross-folder discovery, file details, text previews, opening, renaming and creating a note ask each time.

To revoke access, click **Local only → Disconnect** in the top right. Changing folders, switching chats, starting a Bonfire’s file actions or quitting the app also clears chat access. Browsing Bonfires leaves the chat connection alone.

Ordinary chat tells the local model what Ashkeeper can do, including the names and step types of up to 20 saved commands. It can propose a search. Requests for file actions get a smaller set of relevant tools. When planning the next step the model can see up to 20 matching names per search, shortened to 100 characters each. The Keeper displays text previews in chat and leaves their contents out of later prompts. The Keeper can take up to four tool turns, or five with **Reasoning** on. Ashkeeper checks each proposal and reports what actually ran. It never retries a write. If a model struggles with the second step of a screenshot request, you can choose from the images it found.

Once the Keeper makes your copies, try **“Now move those copies into a new folder called Archive.”** It checks that each copy is still the same file with the same contents. Originals stay put. If Archive already exists, say “Move those copies into the existing folder Archive.” A name collision stops the move.

The Keeper remembers the latest results and the last complete set of copies while this folder stays connected. Try “What did you find?” or “Copy those.” You can review the list before copying. A move uses only the copies Ashkeeper just made. Disconnecting or leaving the chat clears this memory. Old chat messages can’t restore permission.

Search and edit can reach nested notes. Each edit appends or replaces up to 500 characters in one writable UTF-8 Markdown or text file, up to 1 MiB. Saving an edit replaces the file and may change its metadata. A follow-up can include matching names in a local tool request. Ordinary chat prompts skip tool results. Clear attachments and Cinders before asking for local file actions.

## Send the Keeper on an errand

A summer storm has washed out the road. You have a dozen trips to rearrange. Choose **Bonfires → New Bonfire** and name it **Plan a trip**.

1. Choose **Create folder**. Enter `{input}` as the folder name.
2. Click **Add step**, choose **Append to note** and enter `Trips.md`. This note must already exist in the folder you’ll choose. For the text, try `Plan a route to {input}`.
3. Click **Save Bonfire**. Enter `Prague` under **Input for this run**. Check the preview and click **Choose folder and run**.

Next time, type `Plan a trip: Vienna` in chat, or pick the Bonfire in the library and change the city. Even without a model you can run up to five steps in order. With a model loaded, **Ask the Keeper** can suggest a search, a folder name or one of your 20 most recently saved file Bonfires. It sees the request and saved names. Review the suggestion before running it.

Open **Ask before each step** to choose access for each action. **Ask** shows a native prompt each time. **Block** prevents that action. **Allow** asks once for the selected folder and then skips prompts for that action during this Bonfire. Click **Disconnect**, go back to the library or close Bonfires to revoke access. A refusal or failure stops the sequence. Earlier steps stay in place.

- **Find files** searches names only, up to 10,000 entries, six levels down and 60 matches. It skips dotfiles, symbolic links and `node_modules`. You decide whether to add the results to a chat draft.
- **Create folder** makes one new folder directly inside the selected one. It won't replace anything.
- **Append to note** adds up to 500 characters to an existing UTF-8 `.txt` or `.md` file directly inside the selected folder. The result must fit within 1 MiB. Ashkeeper checks the text locally and rejects linked files. Commands cannot run shell scripts or delete files.

## Talk to the Keeper

Click the microphone, speak, then click **Done**. Whisper adds the words at your cursor. Edit the draft and press Enter when you're ready. Escape discards the recording. The microphone stops after two minutes.

The preview includes [whisper.cpp](https://github.com/ggml-org/whisper.cpp). For source development, put `whisper-cli` on PATH. Under **Voice**, download the multilingual [Whisper Base model](https://huggingface.co/ggerganov/whisper.cpp) once, or put `ggml-base.bin` in the app's `models/` folder. Choose a language if automatic detection struggles with short phrases.

Click the speaker below a reply to hear it. Escape stops playback. **Voice** lets you change speed and turn on automatic reading. The app uses macOS `say`, Windows PowerShell with System.Speech, or `espeak-ng` on Linux. Reading works without Whisper.

Ashkeeper passes audio to Whisper in memory. It saves the text as part of your conversation when you send it.

## Data on your computer

Ashkeeper uses the system application data directory under `io.github.vuka951.ashkeeper`.

| OS | Directory |
| --- | --- |
| macOS | `~/Library/Application Support/io.github.vuka951.ashkeeper/` |
| Windows | `%APPDATA%\io.github.vuka951.ashkeeper\` |
| Linux | `$XDG_DATA_HOME/io.github.vuka951.ashkeeper/` or `~/.local/share/io.github.vuka951.ashkeeper/` |

The unencrypted `ashkeeper.sqlite` stores chats, custom Cinders, Bonfires, file command templates, attachment names and registered model paths. Replies may quote private file content. Downloaded weights go in `models/`. To back up, close Ashkeeper and copy this directory. Back up model files added from other folders separately. Moving them requires adding them again.

The engine listens on a random loopback port with a per-process token. The app starts one model at a time with a 4,096-token context. It sends recent turns that fit a character estimate. Long prompts may still exceed the model's context. The app only needs external network access for optional model downloads after installation.

## Development

See [Contributing](CONTRIBUTING.md) for the architecture, tests and checks.

[MIT license](LICENSE). Model weights have their own licenses and stay outside this repository.
