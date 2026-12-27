<p align="center"><img src="public/keeper.png" width="104" alt="Keeper holding a small flame"></p>

# Ashkeeper

The storm has taken the last tower on the ridge. Your laptop has three hours of battery left, the bug is still there, and the little figure in the purple hood has just put another log on the fire.

Pull up a chair. The Keeper can still read your code.

Ashkeeper runs a language model on your computer. Download it before the storm, then ask questions, talk through a draft, or bring a stubborn piece of code to the fire. Your chats stay on this machine. You don't need an account.

![Ashkeeper's new chat screen with the Keeper and the model picker](docs/home.png)

This is an early desktop build. The macOS version has run on Apple silicon with Qwen 3.5 2B and DreamShaper 8 LCM. Windows and Linux share the codebase and still need native testing.

## Ask Ashkeeper

[Offline workflows and release checks in 0.291–0.300](docs/releases-291-300.md).

| Try this in chat | What you can do offline |
| --- | --- |
| `/calc 15% of 80` | Check the steps without a model. |
| Attach a CSV, TSV or unified diff | Inspect all matching records or review a patch against an original you choose. |
| Attach a source and type `/code Fix line 12` | Edit a copy, check syntax and save the diff. A local model can suggest a plan and proposed replacements. |
| `/task Return books tomorrow` | Review a task in a saved project chat, then ask `/tasks next`. |
| `/help dictation review` | Look up a feature in the offline handbook. |

<details>
<summary>Browse earlier version guides</summary>

[Check everyday calculations from chat in 0.281–0.290](docs/releases-281-290.md).

[Dictation and voice conversations in 0.271–0.280](docs/releases-271-280.md).

[Edit a picture and animate selected details in 0.261–0.270](docs/releases-261-270.md).

[Control which personal details the Keeper remembers in 0.251–0.260](docs/releases-251-260.md).

[Explore local records in 0.241–0.250](docs/releases-241-250.md).

[Review a patch from chat in 0.231–0.240](docs/releases-231-240.md).

[Planning a project from chat in 0.221–0.230](docs/releases-221-230.md).

[Check a visual change and reuse recognized information in 0.211–0.220](docs/releases-211-220.md).

[Check and correct source edits offline in 0.201–0.210](docs/releases-201-210.md).

[Choose source files and review the Keeper’s work in 0.191–0.200](docs/releases-191-200.md).

[From a conversation to a project checklist in 0.181–0.190](docs/releases-181-190.md).

[Read a screenshot and review one window action in 0.171–0.180](docs/releases-171-180.md).

[Make and review code changes beside chat in 0.161–0.170](docs/releases-161-170.md).

[Review private work, verify updates and search the refreshed guide in 0.156–0.160](docs/releases-156-160.md).

[Review a screen and animate artwork locally in 0.151–0.155](docs/releases-151-155.md).

[Choose a personality, outfit and campsite in 0.146–0.150](docs/releases-146-150.md).

[Compare documents, inspect code and save excerpts in 0.141–0.145](docs/releases-141-145.md).

[Plan, draft and review a task in chat in 0.136–0.140](docs/releases-136-140.md).

[Branch a story and explore connected places in 0.131–0.135](docs/releases-131-135.md).

[Replay speech and balance local recordings in 0.126–0.130](docs/releases-126-130.md).

[Keep visual references consistent and refine edits in 0.121–0.125](docs/releases-121-125.md).

[Talk beside a more expressive fire in 0.116–0.120](docs/releases-116-120.md).

[Check an answer and recall earlier decisions in 0.111–0.115](docs/releases-111-115.md).

[Fix a picture, view maps fullscreen and resume creative work in 0.107–0.110](docs/releases-107-110.md).

[Choose creative models in chat, make city maps and compare results in 0.103–0.106](docs/releases-103-106.md).

[Explore the living campsite, voice follow-ups and power saving in 0.99–0.102](docs/releases-099-102.md).

[Explore snow, voice creation, live drafts and Journal search in 0.95–0.98](docs/releases-095-098.md).

[Sit by the fire and explore the Journal in 0.91–0.94](docs/releases-091-094.md).

[Read the 0.87–0.90 guide](docs/releases-087-090.md). Try “Make music for that map”, “Extend this song by 30 seconds” or “Undo the last turn”. Open your project workspace and choose **Detach workspace** for notes, prompts and the board in a separate window.

[Read the 0.79–0.82 guide](docs/releases-079-082.md). Try “Show my campaign branches”, “Open backups” or “Open my workspace”.

**0.81** · Try “Make a three floor house map”, “Extend this song” or “Make an adaptive score for a cavern”. In Edit image, try Character reference or Restore image. Extraction requires optional local ACE-Step Base weights.

**0.80** · Ask a question during a single image, instrumental or sound effect render. On smaller devices it waits for the result. Automatically recover an interrupted independent render once. Use the curved arrow to undo a single creation while keeping the original conversation.

**0.79** · Choose Image, Map or Music in an empty chat. Answer a question inline or select **You choose**. Settings opens beside chat on wide screens. Find setup and model controls under **More settings**.

[Read the 0.75–0.78 guide and remaining work](docs/releases-075-078.md). Start in chat. Ask for an image, song or map and watch the result appear in the conversation. **Settings → Creating in chat** switches between Automatic, Guided and Manual. Use **+** beside the message field for creative shortcuts.

[Read the 0.71–0.74 guide and remaining work](docs/releases-071-074.md). **Before using Paint**, keep a backup if you need to return to an earlier release. Saving shared Paint layers upgrades the local library to require Ashkeeper 0.74 or newer.

[Read the 0.67–0.70 feature guide and known limits](docs/releases-067-070.md).

</details>

With a local chat model selected, describe your goal in one message. The model uses your request and short excerpts from recent messages to choose tools. **Send as text only** skips this step.

[Read the 0.63–0.66 feature guide and known limits](docs/releases-063-066.md).

Ask for “Generate an image of a forest”, “Compose 20 seconds of cave music”, “Generate a sound effect of thunder” or “Generate a 30 second song with vocals. Lyrics: …”. You can draft lyrics with the local chat model. Use Guided to review the steps before generating. Try “Generate a cave map with ambient music and dripping water sounds”. Results play or display in chat. **Save and open locally** exports to a chosen file. Standard chats keep media copies. In a temporary chat, select **Keep generated images and audio out of history** to skip Studio and Canvas history. Export anything you want to keep before leaving.

The optional Apple Silicon singing build uses [acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp/tree/dea01b490beb0a58dfd6d4b8d37bfb8392236176) and [ACE-Step GGUF weights](https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF). With the standard engines ready, Git and CMake installed, run `bash scripts/ace-macos.sh`, `bash scripts/ace-weights.sh` (3.28 GB), then `npm run tauri -- build --config src-tauri/ace.json --bundles app`. The 0.6B song planner runs before the Q4 Turbo synthesizer to limit memory use. Lyrics and singing quality vary by seed and duration. Weights stay in the application support directory under studio/ace.


Try “Generate a cave corridor with a T-junction that leads to another T junction and then to a big room”. Review the connected layout, choose a point and click the map to move it. **Done** records an editable version in the chat. Ask “Add a lake”, “Add glowing mushrooms” or “Make the corridors narrower”. Open an earlier map to revise or export a player view, GM view, floor mask or transparent floor. Canvas favourites store rendered images. The chat retains the layout.

Start in chat. For an unfamiliar request, type `/do` followed by your goal. The selected local model can suggest one supported action. Review it and choose **Use in chat** to edit it before sending. Suggestions and document contents cannot trigger actions on their own.

- “Show my workspace beside chat” keeps project notes, prompts, pages, artwork and audio available. On narrow windows a compact shelf opens above your messages. You can also choose **Beside chat** in the project workspace.
- “Find my previous forest maps and show me the favourites” searches local Canvas metadata and collections. “Show my favourite music” searches Studio. Add “in this project” to restrict results to linked work. Select a thumbnail to view, export, attach or reuse its prompt. Search uses words in the saved metadata and does not inspect image pixels.

Try “Generate a cave corridor with a T-junction” or “Draw a winding forest path with a grid”. The local map renderer makes a 768 × 768 image without downloading an image model. Choose the theme, paths, width and grid. **Vary textures** keeps the layout. Export a PNG or choose **Keep in favourites** to save in Canvas.

Type “Create a project for my D&D campaign” or “Start a project called Coast” in chat. Check the name, add optional instructions and choose **Create project** to start a chat there. Cancel keeps your draft. Direct actions work without a chat model and only run from an unattached composer message.

Try “Where are the assistants?” or “How do I make a cave map in Ashkeeper?” in chat. Use `/help` before any other guide question. The local chat model gets matching handbook sections, with no Library download. Expand the citations to check an answer. Clear attachments before using `/help`.

Type “Open my workspace”, “Open Canvas” or “Show me the assistants” to go there directly. These shortcuts open screens. They never run instructions from model output. Each workspace belongs to a project. In Projects, choose **Open workspace** beside a project or create one first.

Try “Create an assistant that helps me write fantasy adventures”. Edit the profile or use **Draft instructions locally** and review the suggestion. Choose **Save and use**. Later, type “Use assistant Bard” with the saved name.

Choose **Assistants** under a new chat or **Settings → More settings → Cinders** to select a reusable chat profile. The built-ins review code, draft replies and explain topics. Use **New Cinder → Assistant settings** to customise a profile.

## Download a preview

Grab the installer for your computer from [GitHub Releases](https://github.com/Vuka951/Ashkeeper/releases). Choose the tagged preview for your platform and check the release notes for known limits. The chat and dictation engines travel with the Keeper. Builds from 0.10.0 also include the Canvas image engine. You choose the model after you open the app.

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

For a standalone installer, install CMake, curl and tar, then run `npm run package -- --bundles dmg` on macOS, `npm run package -- --bundles nsis` on Windows or `npm run package -- --bundles deb` on Ubuntu. The first build downloads and verifies the engine sources and compiles them for your host. Look in `src-tauri/target/release/bundle/`. The plain Tauri development build uses tools on PATH or in Homebrew instead. Canvas needs the `sd-cli` executable from [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp). For a development setup with all three bundled engines, run `npm run engines` once and then `npm run tauri dev -- --config src-tauri/standalone.json`.

## Gather your tools

On first launch, choose what you want to do offline. **Skip setup** opens the app without downloading anything. Return through **Settings → More settings → Setup**. Check the proposed files and sizes before clicking Download. Ashkeeper checks installed models, RAM, processor, platform and available storage locally.

The default is Qwen 3.5 2B on smaller machines. Setup favours 4B from 12 GB of RAM, or from 8 GB for coding without voice or vision. A matching installed Qwen takes priority. Library adds its search model, Vision adds the matching adapter, and voice adds Whisper and, where supported, Kokoro. Canvas and Studio can run without chat. Studio requires Apple silicon.

Models download one at a time. Stop after the current item or retry a failed setup to reuse completed downloads. Audio tools can add packages beyond the displayed model totals. Setup installs a verified private [Python 3.12 runtime](https://github.com/astral-sh/python-build-standalone/releases/tag/20261215) for audio, using the system tar utility. Linux also needs PortAudio for Kokoro.

## First conversation

1. If you skipped setup, open **Choose model** at the top of the window and pick a model under **Quick downloads**. Start with [Qwen 3.5 2B](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) (1.28 GB) on an 8 GB laptop. [Qwen 3.5 4B](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF) (2.74 GB) takes more memory. Ashkeeper checks each download against its SHA-256 digest. You can close the library and keep chatting while the download finishes. If you quit, the transfer resumes next time you open Ashkeeper.
2. Already have a trusted chat model with a chat template? Open **Settings → Model library** to see both Qwen models, switch between installed models or choose **Add a GGUF file**. Ashkeeper remembers its location.
3. Send a message with Enter. Shift+Enter inserts a line break. Use the stop button or Escape to interrupt a reply. Switch models from the top left. The next message loads your selection.
4. Open **Settings → More settings → Offline readiness** before you leave. Here and in **Model library**, a green check means installed and an amber arrow marks a missing download. Expand an installed feature to see what it uses. Tick the features you need to narrow the file list and download them together. Shared downloads count once. **Check again** scans local files and engines without contacting a server. Online catalog searches and new downloads still need internet.

### Test before you leave

Choose **Settings → More settings → Offline readiness → Test all**. Ashkeeper tries one installed model per feature. It solves a sum, compares two passages, identifies a shape, reads a sample invoice, transcribes a short synthetic question generated with Kokoro’s Emma voice, draws an image and generates two short audio clips. Missing tools are skipped. A failed example can mean a model gave an unexpected answer. The tests use no chat history and leave the gallery and Library alone.

Open **Tests & results** to review previous checks without running anything. A green check means the test passed. Select the row for details and the full timestamp. Use the play or retry icon on the right to run one test. Ashkeeper saves the latest completed result and local date and time for each feature separately. A skipped or interrupted check leaves the previous result intact. If you change the selected chat model or voice, the affected checks prompt you to retest.

On macOS you can see microphone permission before recording. Test **Microphone** to check input alone. To test **Hands-free chat**, say “What is two plus two?” in English. Listening ends after a pause or six seconds. Whisper checks your words, the local model answers and your selected voice reads the answer aloud. **Voice playback** also works separately. Confirm you heard the voice, or choose **No sound**. Recordings stay in memory and are discarded after the test.

### Explore the shelves

Open **Settings → Model library** to see how much space your models use. The total includes linked files and counts shared Studio files once. It excludes runtimes, system voices and saved work. Missing models show their download size. A voice pack can take more space after unpacking.

Choose **Select models** to download or remove several models together. **Select all shown** applies to the current results. Selections stay checked when you change filters. Review the full list and storage estimate before confirming. Linked files stay on disk. Setup space includes an allowance for temporary files and runtimes. Ashkeeper processes one model at a time and keeps completed changes if you stop or a step fails.

Choose **Run in background** to keep chatting during a batch. Open **Downloads** from the chat header to see progress, transfer speed and estimated time left. Pause a file to let the next available download start. Resume puts it back in line. If the server ignores the request to continue, Ashkeeper restarts that file and verifies the finished download. Cancelling discards the partial file.

Quit whenever you need to. Ashkeeper saves unfinished downloads on this device. When you reopen it, the queue continues in order and anything you paused stays paused. If your connection drops, the Downloads panel shows a countdown. Ashkeeper retries after two seconds, then waits longer between attempts, up to a minute. You can pause or cancel during that wait.

Only transfers already in the queue carry over. If you quit during first-time setup, reopen Setup to check for any remaining steps. Runtime installation and unpacking can still need a fresh attempt. Completed and cancelled items disappear when you quit.

Search the list by model name, feature or voice. Combine status and type filters to find, for example, missing vision adapters. On smaller screens, open **Filters** to see the menus. Sort by name or size across the whole list. Installed models use disk size and missing models use download size. **Reset** restores the grouped view.

- Install a compatible chat model to see its vision adapter. If you remove the chat model, you can still remove its adapter separately.
- Whisper handles dictation. Emma and Michael share one Kokoro download. Removing it switches playback to the system voice where available.
- Studio keeps its shared files until you remove the last audio model. Removing a model leaves saved takes, images, documents and chats in place.
- Use **Browse image models** or **Browse LoRAs** to search Civitai. Installed add-ons appear alongside your Canvas models.

Open **Model library → Search Hugging Face** and enter a chat model name. Choose a repository, then a single GGUF file that fits your hardware. The engine needs room for your conversation too. Some community models require newer engines or a different chat template.

For image generation, open **Canvas → Models**. Start with SD-Turbo for speed or DreamShaper for illustration. Both quick downloads ran on our 8 GB test laptop. For more options, choose SD 1.5 (512 × 512) or SDXL (1024 × 1024) and search Civitai. SDXL generally requires more memory. Canvas lists single-file SafeTensors checkpoints that passed the catalog’s scans and have a SHA-256 digest. Download size alone cannot predict runtime memory. Some checkpoints need extra components or custom settings. Check the creator’s license before sharing your work.

Our M1 MacBook Air with 8 GB of RAM rendered five 512 × 512 maps per starter model. Median times were 10 seconds for SD-Turbo and 17 seconds for DreamShaper. Stoked Illustration FP16 took 36 seconds for one lantern and 38 seconds for a shrine with a map LoRA. Your last render time appears next to the model after you draw with it.

Use the trash icon beside an installed item to remove it. Confirming deletes Ashkeeper’s download. Imported files and symlink targets stay in place. Removing DreamShaper leaves your add-ons available for later.

## Choose what the Keeper remembers

Open **Settings → Memories → New memory** or click the bookmark beside one of your messages. Review the note and choose **Global** for every chat or a project for just its conversations. Nothing is saved as a memory until you click **Save memory**.

Try “Use metric units” globally and “The crew travels by sailing ship” in a campaign. The current request takes priority. Each set has room for 800 characters to keep prompts short. Memories live in the same local database as chats. Keep passwords and other secrets out of them.

In **Memories**, select a scope to review, edit or delete notes. Changes apply on the next chat request. Earlier messages can still mention a deleted note. Start a new chat to leave that history behind. Deleting a project removes its memories. Deleting a chat leaves saved memories intact.

## Gather a project

Open **Projects → New project**. Give a campaign, a course or an app its own conversations and instructions. Link Library collections to search their documents in every new chat. New files in those collections join the search automatically. To use different sources for one conversation, click the Library label above the message box. Attaching media pauses the default search while the attachment is present.

Choose a Canvas or Studio collection to filter that history when it opens. Clear the filters to see everything. To add a new image or recording to a linked collection, star it and use the folder button in History. Projects share instructions and selected documents across chats. Other conversations and media stay out of the model prompt unless you share them.

Use **Move chat** in the project picker to bring an existing conversation over. Open **General chats** to leave a project. Deleting a project returns its chats to General chats and leaves its documents and media in place.

## Keep a Library

Give the Keeper a rulebook, a handful of notes or the source files for a project. Ask “How do we get into the tomb?” and a passage about opening a crypt can turn up even if the word *tomb* never appears.

1. Open **Library** in the sidebar. Download [Qwen3 Embedding 0.6B Q8](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF) once (639 MB). You also need a chat model for answers.
2. Name a collection and choose one or more files. Ashkeeper splits the text into short passages and saves an embedding for each one. An embedding is a list of numbers that lets the app compare the meaning of your question with the meaning of a passage.
3. Filter by collection or tick individual documents. With no boxes checked, search covers every document in view. **Search** returns up to eight passages and gives an extra boost to exact phrases.
4. Choose **Use in chat** to attach the selection. Each question retrieves up to four excerpts from those documents. Click a numbered source under the answer to read the saved passage and see the PDF page or text passage number. Check the quotes yourself. A model can miss an answer or cite the wrong number.
5. The chat remembers its selection when you reopen it. Click the **×** beside Library to disconnect it before attaching other files. Start a new chat for a clean slate.

Choose a folder to review changes and index new or modified files. Enable Remember this folder for background checks while Ashkeeper runs. The connection is local to this device. Review changes manually before indexing. Without this option, closing Library disconnects the folder. Missing originals leave their saved copies intact. Open a cited passage to see nearby indexed text.

Library and chat attachments accept PDF, DOCX, PPTX, XLSX, ODT, EPUB, HTML and UTF-8 files including CSV, Markdown and code. Chat accepts up to four documents at once. Each file can contain up to 20 MB and 4,000 passages. Split PDFs longer than 100 pages or with more than ten pages requiring OCR. For long questions, the first 400 bytes guide semantic search. On a small machine the app unloads the chat model before search, so the first word of the answer can take a few seconds.

Imports are snapshots. Use **Replace** beside a document to select a newer file with the same name. The old index stays available until the new passages are ready. Linked chats keep the document ID. Removing a document deletes its indexed text and embeddings. The original file stays where it was. Saved chats keep their excerpts until you delete those chats. Database encryption is optional and off by default. After setup, searches and answers work offline.

## Paint by the fire

Open **Canvas** in the sidebar. For your first picture, try **Use this prompt** under the lantern, then **Generate image**. You can draw without installing a chat model.

![Canvas with a river map generated locally using DreamShaper and the Rousk LoRA](docs/canvas.png)

In **Model library**, all four models appear under **Quick downloads**. A speech bubble marks chat models and a paintbrush marks Canvas models. You can also download an image model directly in Canvas.

| Image model | Download | Try it for |
| --- | --- | --- |
| [DreamShaper 8 LCM Q5_1](https://huggingface.co/acojaco/dreamshaper-lcm-gguf) | 1.69 GB | Illustrated scenes, props and game items |
| [SD-Turbo Q4_0](https://huggingface.co/samoudi/sd-turbo-gguf) | 1.85 GB | Fast studies of a composition |

Each model comes from a community conversion on Hugging Face. Ashkeeper checks the SHA-256 digest before installing the file. See the [DreamShaper model card](https://huggingface.co/Lykon/dreamshaper-8-lcm) and [SD-Turbo license](https://huggingface.co/stabilityai/sd-turbo/blob/main/LICENSE.md) for usage terms.

### When to use a LoRA

A LoRA (low-rank adaptation) is a small, optional download that nudges an image model toward a style or subject. If your prompt for a tavern floor plan keeps giving you a street view, a top-down map LoRA may help.

Open **Canvas → LoRAs** to search Civitai for an add-on matching your image model. Choose **Use** beside an installed LoRA, then describe your scene. Try any trigger words suggested by its creator. Generation settings lets you combine two compatible community LoRAs with separate strengths from 0.1 to 2.0. Click **×** beside its name to turn it off without deleting it.

DreamShaper and the SD 1.5 checkpoints in Canvas share the same LoRA family. SDXL models use SDXL LoRAs. Switching families clears the active add-on. With SD-Turbo selected, choosing an SD 1.5 LoRA switches to DreamShaper. Previously downloaded map LoRAs stay under **Installed**. Presets work without any LoRAs.

### Pick a look and refine the prompt

Try **Tabletop tokens** for a red-bearded healer, **Creature concepts** for the beast under the bridge or **Isometric rooms** for a wizard's attic. These use DreamShaper, along with **Fantasy illustration**, **Inventory items**, **Character portraits** and **Landscape**. **Pixel art**, **Material textures** and **Photo study** use SD-Turbo. Selecting a different image model returns to **No preset** and keeps your prompt.

After you type a description, **Improve prompt** asks the chat model selected in the main window for a short rewrite. Only the prompt and drawing instructions go to the local model. It has no chat history or file attachments, and the suggestion stays out of your chats. Compare the descriptions, check any counts or directions and choose **Use suggestion** or **Keep original**. You can edit the text again before generating. Drawing still works without a chat model.

Presets add drawing instructions when you generate. Your typed text stays editable.

DreamShaper uses six steps by default. With LoRAs off, **Quick draft** uses four steps and lowers guidance from 1.5 to 1.0. Open **Generation settings** to choose portrait, landscape or square, add a negative prompt and queue up to four variations with consecutive seeds. With Quick draft off, choose 1–50 steps and guidance from 1 to 20. Higher guidance increases the effect of negative prompts. Details can change even with the same seed. Leave the seed blank for a different take each time, or click the seed under a result to reuse it. **Save PNG** exports the full-size image without the prompt metadata. **Canvas → History** keeps completed images on this device. Select a thumbnail to view the full PNG, inspect the prompt or export it. **Reuse settings** restores your editable text, preset, actual seed, image model, LoRA and draft setting without rendering again. If a model or LoRA is missing, you can still reuse the text and seed with your current model. Deleting a history entry leaves exported files alone.

**Send to Canvas** appears under replies about Canvas images. Choose the source thumbnail, check the suggested prompt and click **Generate comparison**. Canvas keeps the model, LoRA, seed and draft setting fixed. Compare the original on the left with the new render on the right. Choose **Edit prompt** to try again. Every completed render goes into Canvas history. If the reply has no clear prompt, edit the reply text before generating.

New chat attachments store the generation settings with the image. Chats from 0.22 need the matching original in Canvas history. Reinstall missing models or LoRAs to generate with the same settings.

**Send to chat** opens an editable draft with the image and its Canvas prompt, model, preset, seed and any LoRA. Open one image or select the circles on several thumbnails in the order you want to compare them. Chat holds up to four images including existing attachments. Your draft text stays in place. Review **Canvas prompts and settings** before sending. Long prompts are shortened for the model. Once you send, the chat keeps its own copy even if Canvas history expires. The last preview stays available when you step back into chat. Stop interrupts a render and keeps the previous picture.

Canvas unloads the chat model before it draws. Your next message loads it again. On an M1 MacBook Air with 8 GB of memory, the first DreamShaper image took 28 seconds. Two more took about 18 seconds each, and a quick draft took 11 seconds. The Mac build uses Metal. The Windows and Linux builds use the CPU.

## Hear the tavern come alive

A mug lands on the bar. Someone tunes a lute. The rain gets louder every time the door swings open.

Open **Studio** on an Apple silicon Mac and choose **Tavern ambience**. Press **Install Small-SFX** if prompted, then **Generate audio**. Use **Small-Music** for a score, or try **Inventory chime** with Small-SFX for a short game sound. The examples set a seed. Keep it while you change one detail, or clear it for a fresh take.

Choose 1–120 seconds. Listen, scrub through the waveform or loop the clip. **Stop generating** keeps your last take. **Save WAV** writes a stereo 44.1 kHz file. **History** keeps completed takes in the local database. Open a take to replay it or restore its settings. The trash button asks for confirmation. Deleting a take leaves exported WAVs alone.

Choose from nine **Presets** across ambience, game effects and background music. Try **Rain at the window** with Small-SFX. If you have local chat models installed, pick a writer such as Qwen 3.5 2B or 4B and click **Improve prompt**. Compare the suggestion with your own words, then accept or keep the original. Choosing a writer here leaves your chat model unchanged.

### Listen and revise with chat

Choose **Send to chat** in the Studio player or use the chat icon beside a take in History. Add a second take the same way to compare them. Open **Local audio analysis** to check what Ashkeeper found. On macOS 12 or later, [Apple Sound Analysis](https://developer.apple.com/documentation/soundanalysis/snclassifysoundrequest) looks for sounds in the recording. Its guesses can be wrong. Ashkeeper also measures the signal level, timing of the peak, changes between thirds and quiet passages. If recognition is unavailable, you still get measurements.

Your chat model reads a summary of these observations and the original prompt. It does not process the WAV directly. A prompt like “The last note cuts off. Can we give it a longer decay?” helps it focus on what you hear. After sending, expand a take in the conversation to play it. Chat keeps a local copy of each recording even when Studio history expires. Deleting the chat removes its copies.

Click **Send to Studio** below the reply. Choose a take, check the suggested prompt and press **Generate comparison**. Studio keeps the model, duration and seed fixed. Select **Listen to A** or **Listen to B** during playback to switch at the same timestamp. The new recording goes into Studio history. Star it to keep it.

Studio first appears in 0.15.0. This experimental [Stable Audio 3 MLX](https://huggingface.co/stabilityai/stable-audio-3-optimized) backend requires Python 3.11 or newer (tested with 3.12 from python.org). The first install fetches the engine from GitHub, packages from PyPI and about 1.7 GB of weights from Hugging Face. The second model shares the encoder and decoder and adds about 919 MB. Review the model terms on the linked page. After setup you can generate offline without a chat model. Windows, Linux and Intel Macs can still use the rest of Ashkeeper.

## Find a generation

Open **History** in Canvas or Studio. Type words from a prompt, model, collection or seed together, in any order. Canvas also searches the full preset prompt and LoRA name. Open **Filters** to narrow results by model and collection, choose a Canvas preset or LoRA, filter Studio takes by duration or change the sort order. The search runs on this device.

## Keep your favourites

Click the star on a Canvas image or Studio take to keep it. Open **History → Favourites** to find it again. Stars and limits are saved separately for Canvas and Studio.

To organise a starred image, open it in Canvas history and click the folder beside the star. In Studio, use the folder on the history row. Enter a new collection name or tick existing ones, then choose **Save collections**. An item can belong to several collections. Untick a name to remove the item and keep its star. Removing the star clears all memberships. Empty collections disappear.

Each history keeps 20 recent unstarred items by default, plus all your favourites. Change **Keep** in either history to 5, 10, 20, 50, 100, 200 or **Unlimited**. A lower limit takes effect after your next successful generation in that workspace. Removing a star puts the item back in its original place by date, so older items may disappear then. You can still delete a favourite manually.

Unlimited history and favourites use disk space. Export important PNGs and WAVs for a separate backup.

## Teach the Keeper a trick

A Cinder is a set of instructions you can reuse. Choose **Settings → More settings → Cinders → New Cinder**, give it a name, and tell the Keeper how to help. Here's one called "Rubber duck" for the next time a bug survives three cups of coffee.

> Ask me what I expected the code to do, then what happened. Ask one question at a time. Let me find the bug before you suggest a fix.

Choose **Save and use** to apply it to this chat. The pencil lets you edit or delete your own Cinders. The built-in three are always available. To switch off a Cinder, click its name in the composer.

## Chat tips

**Settings → More settings → Model controls** stores a profile for the selected chat model on this device. Choose a context from 2,048 to 32,768 tokens and leave room for both the question and reply. Check your model’s supported context and available memory. **Sampling and performance** includes temperature, top P, top K, repeat penalty, seed, CPU threads, GPU layers and sleep time. Blank GPU layers uses the engine default. Library and vision requests still use zero temperature. Changes to context, threads, GPU or sleep time reload the engine on the next request.

Expand the timing below an answer for context usage, omitted turns and time to first output. Figures describe the last generation and exclude model startup. Some engines omit speed or token counts.

**Edit message** and **Regenerate response** use the selected model and start a separate branch, preserving the original and its draft. **Branch from here** copies everything through that answer including its saved media. **Continue generating** appends to the last answer. For text files, reattach the document before retrying. The chat only stores the filename. Fenced code blocks have individual copy buttons and syntax highlighting for supported language labels.

Use **…** beside a conversation to rename, pin, archive or delete it. The archive icon switches between recent and archived chats. Search matches titles and messages in the current project and view. Choose a message preview to jump to the match. After deleting a chat, choose **Undo** within ten seconds. Closing Ashkeeper ends the undo period. Saved media follows the chat. Unsent drafts are cleared when you delete the chat.

Unsent text is kept locally per conversation, with a separate new-chat draft for each project. Unsent attachments stay in memory until you quit. When an answer is interrupted, the partial reply stays visible and your next draft stays in the composer. If saving fails, Ashkeeper retries once. Use **Retry save** to recover the conversation. Text drafts and failed saves use webview storage by default. Enabling database protection moves them to the database. If recovery storage is full, keep the app open until the save succeeds.

**Reasoning** appears when a GGUF chat template exposes `enable_thinking`, regardless of the model name. Models with fixed reasoning or a different switch may have no toggle.

### Bring an image or a document

Paste a screenshot into chat or use the paperclip to attach a PNG, JPEG or WebP. Try asking “What does this error mean?” or “Which month had the biggest increase?” Choose up to four images or one document, up to 20 MB each.

- **Ask about the image** with either quick-download Qwen 3.5 model. On first use, choose **Download vision** to add the matching image adapter from Hugging Face (668 MB for 2B, 672 MB for 4B). After that you can work offline. Ashkeeper scales images to fit within 1,400 pixels on the longest side. For comparisons the model sees up to 896 pixels per side with two images or 672 with three or four. Crop tiny details before sending.
- **Compare images** by selecting several together or pasting them one at a time. Ask “What changed between images 1 and 2?” The numbered thumbnails show what goes into your next question, even when you reopen the chat. Remove a thumbnail to leave that picture out. Use **Use again** on an earlier message to restore its set.
- **Extract text** to copy words from a screenshot or check a receipt before sending it to any chat model. Review the numbers and reading order in the editable text box. Ashkeeper uses local Tesseract if available and can fall back to Apple Vision on macOS. On Windows and Linux this option needs Tesseract and its English language data installed.
- **PDF, Markdown, code and other UTF-8 text** work with any chat model. Ashkeeper checks the first 100 PDF pages and tries OCR on up to ten pages without selectable text. It sends up to four excerpts chosen using words from your question. Reattach the file to ask about another passage.

For example, attach `package.json` with the paperclip and ask “Which scripts can I run, and what do they do?” The Keeper can explain the file you share. It can’t search folders, run scripts or change files on your computer.

## A mystery at the Hearthside Tavern

Open **Projects → Hearthside Tavern (example)**. A key has gone missing. Continue the sample chat or ask a fresh chat in that project who runs the tavern. Look in **Settings → Memories** to see how the Keeper knows.

Open **Settings → Ashkeeper guide** to read the guide offline. In **Library**, try searching the **Getting started** shelf for “How do I talk to the Keeper?” once you’ve downloaded the search model. The same guide doubles as a source you can cite.

Look in **Canvas → History** for the tavern map and **Studio → History** for an eight-second piano melody. Both are favourites in **Hearthside Tavern (example)**. Open either to reuse its original prompt and seed.

Try **Canvas → Fantasy illustration** for a clue in the snow, or **Studio → Presets → Tavern ambience** for the sound of the inn.

Ashkeeper adds the Library guide, project and media once, including on upgrade. Delete them like your own work. Removing the project leaves its chat in General chats. To update the guide during development, edit `docs/guide.txt` and rebuild its search vectors with `python3 scripts/embed-guide.py /path/to/llama-server /path/to/Qwen3-Embedding-0.6B-Q8_0.gguf`.

## Talk to the Keeper

For offline English speech, choose **Settings → Voice → Offline voice**. Emma (British) and Michael (American) share a full-precision Kokoro 1.0 download from [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models). Click **Get Emma and Michael** once, then **Preview voice**. The 350 MB figure covers the verified model archive. The first setup also downloads a separate Python environment with Sherpa ONNX, NumPy and sounddevice from PyPI. Use Python 3.12 and, on Linux, PortAudio. The voices work offline afterwards. Ashkeeper sends text through a local pipe and generates the next sentence during playback. Stop preview or interrupt a reply to stop generation.

Search **Offline voice** by name or language, or filter by language to compare accents. **Dictation language** has its own search. Voice chat and automatic reading start at the first sentence boundary while the chat model writes the rest. Voice chat keeps Kokoro in memory between turns. Interrupting playback discards queued audio and reloads the worker for the next turn. Ending the session frees it.

For a conversation, open **Settings → Voice** and set up Whisper. On macOS you can preview installed voices, including enhanced voices if available. System default remains available alongside Kokoro.

With an empty draft, choose **Voice chat → Start conversation**. Pause for about a second to send each turn. With headphones, enable **Talk over replies** before starting. The microphone stays on during playback. A short burst of sustained sound cuts off the reply and becomes the start of your next turn. Speaker echo or background noise can trigger this, so leave it off on loudspeakers and choose **Interrupt** instead. Say “stop listening” on your turn or press Escape to end. After 30 seconds without speech, listening stops.

Click the microphone, speak, then click **Done**. Whisper adds the words at your cursor. Edit the draft and press Enter when you're ready. Escape discards the recording. The microphone stops after two minutes.

The preview includes [whisper.cpp](https://github.com/ggml-org/whisper.cpp). For source development, put `whisper-cli` on PATH. Under **Voice**, download the multilingual [Whisper Base model](https://huggingface.co/ggerganov/whisper.cpp) once, or put `ggml-base.bin` in the app's `models/` folder. Choose a language if automatic detection struggles with short phrases.

Click the speaker below a reply to hear it. Escape stops playback. **Voice** lets you change speed and turn on automatic reading. The app uses macOS `say`, Windows PowerShell with System.Speech, or `espeak-ng` on Linux. Reading works without Whisper.

Ashkeeper passes audio to Whisper in memory. It saves the text as part of your conversation when you send it.

## Data and storage

Choose **Temporary chat** beside New chat for a conversation that skips saved history, drafts and saved memories. It ends when you leave it. Project and model instructions still apply. Explicitly generated images and audio keep their own history. To export a saved transcript, open its **… → Export chat** menu for Markdown, JSON or Print / PDF using the system print dialog.

Open **Settings → Data and storage** to back up your saved work. Choose a passphrase for an age-encrypted backup and keep it somewhere safe. Leaving it blank saves a plain SQLite snapshot. Restore replaces saved work, clears drafts and reloads the app. It first saves a recovery copy using the database protection setting in the app directory. Backups exclude device preferences, original documents, linked model paths and downloaded engines and weights.

Automatic backups are opt-in. When due at startup, they go into the app’s backups folder. You can limit how many to keep. Chat expiry is also off by default. When enabled it moves older unpinned, unarchived chats into Trash. Restore them under Data and storage before the deadline. Trash defaults to 30 days. The chat model folder controls new GGUF downloads only. Existing files stay in place. Choose the same external drive again to rediscover its managed files. Keep the Ashkeeper-GGUF subfolder exclusively for Ashkeeper.

## Data on your computer

Ashkeeper uses the system application data directory under `io.github.vuka951.ashkeeper`.

| OS | Directory |
| --- | --- |
| macOS | `~/Library/Application Support/io.github.vuka951.ashkeeper/` |
| Windows | `%APPDATA%\io.github.vuka951.ashkeeper\` |
| Linux | `$XDG_DATA_HOME/io.github.vuka951.ashkeeper/` or `~/.local/share/io.github.vuka951.ashkeeper/` |

The local `ashkeeper.sqlite` stores chats, custom Cinders, attachment names, registered model paths and Canvas images and Studio recordings, including prompts and settings. Replies may quote private file content. Upgrading from an earlier build leaves old automation records in the database. Ashkeeper no longer loads them. Old file results stay visible in chat history and are omitted from new prompts. The Library search model lives in `library/`. Chat and speech weights go in `models/`. Vision adapters go in `vision/`. Chat history saves local PNG copies of images sent to vision and small previews. Deleting the chat removes its image records. Sending only extracted text leaves the image out of storage. Images from before 0.21 need to be attached again once. Canvas keeps its base models in `images/` and community checkpoints in `images/checkpoints/` and add-ons in `images/loras/`. It uses a temporary folder for the prompt and render, then removes that folder after the engine finishes. Exported images live wherever you saved them. To back up, close Ashkeeper and copy this directory. Back up model files added from other folders separately. Moving them requires adding them again.

The chat engine listens on a random loopback port with a per-process token. The app starts one chat model at a time with a default 4,096-token context. It estimates the space for recent turns and checks text requests with the model’s tokenizer when available. Image requests and older servers rely on estimates, so long prompts can still exceed the available context. Only catalog searches and downloads need internet access after installation. Submitting a search shares your query with Hugging Face or Civitai. Studio keeps its Python environment, engine and weights in `studio/`. Reinstall the environment on a new computer. Chats, attachments, Canvas prompts and Studio prompts stay local.

## Development

See [Contributing](CONTRIBUTING.md) for the architecture, tests and checks.

[MIT license](LICENSE). Model weights have their own licenses and stay outside this repository.

### Project workspace

Click the active project name above chat to browse its conversations, linked Library documents, memories and linked Canvas and Studio favourites. **Edit workspace** sets the default chat model, instructions, collections, private notes and reusable prompts. Insert notes or prompts to append them to your draft. Switching models temporarily overrides a project default until you switch projects.

### Optional protection

Everything starts unlocked. Under Data and storage, set a password to encrypt the SQLite database with SQLCipher. This also protects future automatic backups and recovery copies with that password. Manual backups have their own passphrase field. Older backups keep their original protection. There is no password recovery. Back up before converting and keep only one instance of Ashkeeper open. The conversion needs space for a second copy.

The optional inactivity lock blocks the interface while tasks continue. Quit to end the unlocked session. Browser preferences, model files and exported files live outside the encrypted database. Backup operations can temporarily stage plaintext in the application folder. Use device encryption for whole-device protection.

For a separate local data directory, launch with ASHKEEPER_DATA_DIR set to an existing absolute directory. This selects a separate store and leaves the original in place. Browser preferences and drafts are shared between launches.

### Explore

The magnifying glass in chat opens conversation search, bookmarks, branch comparisons and source search. Ask everything searches the selected categories across projects. Review the matching text before inserting it into a draft. Model comparison runs two independent text requests in sequence. Branch links apply to newly created branches. When many older exchanges exceed the context budget, the prompt can include a short extractive recap. The live token estimate excludes extra sources.

Library combines matching terms and embedding similarity and favours different sources in close results. Set the passage count per conversation in Explore. To view an original PDF page, choose the source file from its citation. Highlighting needs an exact selectable text match.

### Painting a reference

In Canvas choose the aspect ratio or custom dimensions first, then **Paint reference**. Block in the scene with a brush, straight lines and rectangles. For a path, paint a dark background and a light trail widening toward the viewer. For a corridor, draw converging walls, a floor and a distant doorway. Choose **Use reference**, describe the scene and generate. Lower redraw strength preserves more of the sketch. Increase it to let the model change the composition. Results vary by model.

Import a PNG or JPEG, use the latest result or extend its edges. Paint a red mask over areas to regenerate. The engine receives a temporary PNG and optional mask. References stay in the current Canvas session. Reusing an older result requires reattaching the guide. Additional prompts and consecutive seeds run in order, up to 12 images. Exports include a contact sheet, a resampled 2× PNG and a separate JSON settings file. Settings presets stay in browser storage.

### Studio editing

Open a take to trim by dragging on the waveform or entering seconds. Set fades, layer another recording, normalise and crossfade the loop boundary. Preview or export WAV or AIFF. The original stays unchanged. Playlists link to history, so star takes you want to keep. Project creative boards also use links. Pick a Kokoro voice to export replies as WAV, or hold Alt or Option + Space to dictate into chat.

### Home and projects

Choose the Ashkeeper logo to open Home. Use Command K on Mac or Control K elsewhere to find commands, documents, chats, projects, models and Cinders. Settings → Appearance and shortcuts lets you change the keys, theme, spacing, text size, reading width, motion and startup view. Chat stays the default. Drag the sidebar edge to resize it. Escape exits focus mode.

Inside a project, search titles and notebook text, write Markdown notes, pick a cover or view recent creations. Project files are unencrypted SQLite snapshots. They include chats outside Trash, attachments, project memories, linked collections (including shared collections) with indexed text and vectors, and project or linked group media. Original documents, global memories, models and folder watches stay separate. Only import files you trust. Copies get fresh IDs, new collection names and starred media. Choose an unused filename when exporting.

Settings → About checks GitHub Releases only when requested. A release can be older than the main branch. Installers are still manual. Back up your data before switching versions.

### Recovery and performance (0.51)

Canvas and Studio save drafts per project in the local database. Paint restores your last sketch for each size. Use Command or Control Z to undo, Shift Z with the same modifier to redo. Mixer changes are saved per clip. Allow a moment for edits to save before quitting. Run in background keeps rendering while the app is open. Active generations stop on quit. Home requests six images and three recordings. Select a thumbnail to open that creation. Under About, you can export a device report without conversation text.

### Canvas editing (0.52)

Use **Canvas → Paint** for layers, zoom, panning, composition guides and selections. Guides stay out of exported pixels. Add a layer before importing an extra reference. Crop to frame stretches a selection to the drawing size. Layer changes can be undone. Save named editable sketches under Sketchbook and export. Canvas → Custom presets and exports can also store a reference with its mask, prompt and settings. These records stay in your local database. Use a full backup to transfer them.

For masked edits the replacement description is appended to the prompt. Optional ControlNet requires a compatible local safetensors model and prepared guide (edges, depth, scribble or tile). Choose compatible ESRGAN weights when exporting an AI upscale. Neither model is downloaded automatically. The regular reference method works without these extras.

### Conversation and knowledge tools (0.53)

In a saved chat open Explore → Context to review the last assembled request, summarise with a local model, edit the summary, pick a response style, exclude notes or create an edited branch. Automatic refresh is off by default. Memory suggestions require review. The source list tells you which memories were supplied, not what the model relied on. Semantic search scores selected sources on demand and caches local embeddings. Library keeps up to five prior indexed text versions of replaced documents. The reader offers sampled summaries, quizzes, tags and flashcards. Choose a watched folder to review changes before indexing them. Use Knowledge graph in a project to link entities and review suggested relationships.

### Scenes and multitrack audio (0.54)

Open a project and expand **Scene Builder and world**. Add scenes, characters, locations, factions, items, events, templates and maps. Connect entries to other entries, notes, documents or project media. To create a pin, select its destination and click the artwork. Public descriptions and dialogue appear during presentation. The display control moves the app to a connected display. Imported artwork is resampled to JPEG up to 1800 pixels. Keep your originals. Portable projects include linked media, scenes, graphs, editable sketches and saved mixes. Missing audio sources are muted and can be relinked in Timeline. Use a full backup to transfer every source take.

Studio → Timeline saves named arrangements per project. Up to 16 tracks can play at different times with volume, pan, pitch, speed, fades and repeats. Split single clips, move clips in their own rows and export stems or a WAV up to six minutes. Save a mix up to two minutes back to Studio. Star important source recordings before using history limits. Record microphone uses the existing local capture path and saves a stereo copy of a mono recording. It only starts when you select Record microphone. Pitch and time changes use short overlapping samples and may introduce artifacts.

### Make a cave map

Open Canvas → Paint reference → Top-down map. Use T junction and Basalt cave, then Create map layer. Export a PNG from Sketchbook and export for exact geometry. For custom layouts choose Edit floor layout and paint the connected walkable floor white on black, then create the map layer. For an AI variation select Set map prompt, Use reference and Generate. Redraw strength controls how far the model can depart from the map.

![Basalt cave junction made with the local map tool](docs/cave-junction.png)

### Working across releases 0.55–0.58

- Canvas saves the remaining image queue and offers to restart interrupted renders. Pausing takes effect between images. Earlier versions are available for world entries, mixes and Paint drafts. The database keeps the last five saves of each of these records.
- Paint supports 16 layers, brush presets, pressure from compatible pens, regional mask passes and textured top-down maps. When working inside a project, copy the visible map into Scene Builder, then add pins or hide squares with fog of war. The project copy is a flattened JPEG. Keep a named editable sketch to retain layers.
- Explore → Ask everything → Search by meaning indexes selected sources locally on demand. Search processes the full selected histories in chunks. The first run can take time. In Cinders, use Assistant settings for preferred models, temperature and memory exclusion.
- Project → Local workflows runs editable text steps through a local model. Review the output and send selected material to a chat draft. Keep the workspace open while running. Workflow results and story journals are included in portable project files.
- In Scene Builder choose Play a story to record turns and save checkpoints. Branching copies the current inventory, quests and rules with earlier turns. Check these values when returning to an earlier point. Audience window sends a public snapshot on demand. Presenter notes are saved in project files. Use Black out or Close audience before you leave.
- Timeline offers clip waveforms, undo, redo, timeline zoom, solo preview, crossfades and master effects. Solo affects previews only. Stems bypass master processing.
- Pin a command in the palette to move it to the front of Home. Settings → About offers an optional startup release check. It contacts GitHub only if enabled or checked manually.
