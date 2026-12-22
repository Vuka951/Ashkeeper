# Ashkeeper 0.75–0.78

Start with the message box. Try “Draw a wide overhead illustration of a cottage surrounded by an orchard.” For a playable map, ask “Make a cave corridor with two T junctions, leading into a large chamber.” The first uses a local image model. The second uses editable geometry.

## 0.75.0 · Create in chat

- **Automatic** is the default for new and existing installations. Ordinary local creations start directly. The image placeholder shows elapsed time and a stop button. Use **Details** for the prompt, **Send next** to queue one follow-up, or leave it as a draft. Stopping lets you adjust the prompt and retry the remaining steps.
- Choose **Settings → Creating in chat → Guided** to edit the steps before starting. **Manual** keeps the separate review dialog. Project and world changes still require review. Temporary chats offer a choice about keeping generated images and audio in local history.
- Use **+** beside the message field to find creative shortcuts. **Show creative tools** expands the sidebar. Hover over controls for tips. The version in the sidebar opens recent changes.
- A running plan recognizes its own checkpoint. A separate paused queue in the same project still needs attention.

## 0.76.0 · Local model choices

The planner receives a list of installed creative tools. It can select an image preset, shape, model, number of steps and reference strength, or propose musical settings. Try “Compose a 30 second French song at 92 BPM.” ACE-Step supports sung lyrics on configured Apple silicon installations. Instrumental tempo and key are prompt suggestions. Model controls includes local planner checks.

Try “Combine the first and third images into one landscape.” Up to four pictures guide the model as one reference sheet. Identity and style can drift. Automatic can route a normal message with a picture to an edit. For document-based creation use **Use document excerpt in creative plan**.

**Settings → System monitor** shows CPU, RAM and local engines. Refresh or pause it there. The shield in the header toggles a compact view. Model downloads remain separate actions.

## 0.77.0 · Edit the result

- **Edit image** below a result opens a brush and crop tools. Paint the area to replace or remove, then compare the copy with the original. You can expand edges, sharpen, enlarge, save or reuse the edit. The 2× tool interpolates pixels. Subject isolation requires macOS 14 or newer.
- **Draw on map** adds freeform floors, walls, rivers, props and lights. Inspect routes and stairs before exporting. Universal VTT walls and doors can need adjustment in the importer.
- Try “Create a complete tavern encounter with a map and soundtrack.” **Play scene** loops the generated tracks with separate volume controls. **Export scene ZIP** saves available media, mix levels, descriptions and map files. The archive is unencrypted and may include GM secrets. Keep the whole bundle private. The size limit is 73 MB before packaging.
- In Studio's timeline, drag clips, automate a level, estimate a beat, split a clip or replace a section. Longer timelines can stream up to one hour to WAV. Streaming bypasses master effects. A fix preserves the source position across one-second blocks. Singing variations can change voice and melody. Lyric timing is approximate.

## 0.78.0 · Projects and recovery

Ask “Show my workspace beside chat” in a project. Switch to **Notes**, edit a page and choose **Save note**. Drag project text, images or recordings into the composer. The full workspace docks at 1320 pixels or wider in Automatic and Guided. On smaller screens the shelf stays in chat and the full editor has its own view.

With project memory enabled, named world entries can inform an image prompt. **Open entry** follows linked project sources. Ask “Advance the campaign by a week.” Select the record changes to include before saving the event. You can undo the most recent advance in chat until the calendar or world changes again.

From a paused queue, open **Project queues** and select the queues to run. Keep Ashkeeper open. Jobs run sequentially. Review finished work in each project. A stopped step can repeat. Temporary chats and attached image edits do not create resumable jobs.

**Settings → Data and storage** can copy a single Canvas or Studio item from a trusted backup to favourites. Recover chat-only attachments by copying their chat. The duplicate and detached media check is read-only. Repeated recovery skips identical copies.

## Remaining work

- Foreground generation queues a follow-up. It does not run concurrent chat inference. Automatic restart of interrupted steps, dedicated GPU scheduling and universal undo remain open.
- Reference sheets do not provide independent identity conditioning. Model-based restoration, full building and terrain simulation, complete adventure packaging and native Foundry verification remain open.
- Vocal separation, voice-preserving continuation, precise lyric alignment and adaptive music generation remain open. No new music weights are installed.
- Campaign changes use reviewed proposals. Arbitrary campaign branches, automatic reconciliation of every record, detachable editors, universal drag and drop, library-wide deduplication and incremental backups remain open.
- Apple Developer signing, notarized updates and native Windows and Linux verification remain open.
