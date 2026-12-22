# Ashkeeper 0.79–0.82

## 0.79 · Start in chat

Use **Image**, **Map** or **Music** in a blank chat, or just type. If a detail is missing, answer inline, choose **You choose** or edit the request. To skip tool selection, type a message and use **+ → Send as text only**.

In Automatic and Guided, common settings open beside chat on wide screens and take the main area in smaller windows. **More settings** contains setup, offline readiness, model controls and assistants. Hover over compact buttons for help. Manual keeps the full review dialogs.

## 0.80 · Follow up and recover

- Ask “Make it darker” after a picture or “Add a lake” after a map. The model uses recent results to pick tools. Use the curved arrow to undo a single creation. This opens a branch or new chat and keeps the original in history.
- During a single image, instrumental or sound effect render, ask an independent question in Automatic. Simultaneous replies require at least 16 GB of RAM, a small local model and available memory. **Send next** queues a follow-up on smaller machines, in temporary chats and when using connected collections, attachments or multi-step plans.
- Automatic can retry an interrupted standalone render once. **Review finished plan** places recovered work in its chat. A crash can repeat a step. Explicitly paused work, edits and changes to records require review.
- In **Memories**, review possible duplicates and conflicts, including inherited global preferences. Suggestions use local text comparisons. Confirm changes yourself. Model preferences in **More settings → Model controls** override automatic planner and writer choices.

## 0.81 · Edit pictures, maps and music

- Open **Edit image → Character reference**. Paint over a subject and choose **Keep subject** to preserve its pixels. Zoom in and use **Restore selection** for small repairs. Unprotected areas can change. One named project character with linked art can guide a new picture when project memory is on. Identity across generations is approximate.
- Try “Make a three floor house map”. **Manage floors** previews levels, copies the top floor with linked stairs and exports PNG and Universal VTT files. Check stairs and routes before play. **Draw on map** includes pond and meadow brushes.
- Ask “Extend this song” to add a 15-second ending to saved music up to two minutes long. **Song tools → Next lyrics** lets you write the next verse. Turbo continues from the source recording. Voice and rhythm can vary. Whisper timing is approximate and can be marked manually.
- “Isolate the vocals” needs local ACE-Step Base weights in the Studio ace folder. Drums, bass and guitar are also supported. No weights are downloaded automatically. Stereo centre and sides are channel effects.
- Ask “Make an adaptive score for a cavern”. Start **Play scene**, then choose **Explore** or **Danger** for a two-second crossfade. The tracks play independently of the models. Use **Mix** to adjust levels. Adventure ZIP packages the current slot, journal, inventory, rules and quests. Scene ZIP includes available media and map floors. Exports can contain private text and GM secrets.

## 0.82 · Workspace, branches and backups

- In a project, ask “Open my workspace”. In Automatic or Guided at 1024 px and wider, choose **Float workspace**. Drag or use the arrow keys to move or resize it. Dock it again with one click. Drag media from the workspace or search shelf into chat or onto Canvas or Studio. Drag a generated image back into the composer to reuse it.
- Ask “Show my campaign branches”. **Save branch** snapshots world records and calendar together. Preview and confirm a restore to switch. A copy of the previous state is kept. Branches share media links. Deleting source files can break those links. Use a full backup to preserve everything.
- Ask “Open backups”, then expand **Incremental backups**. Choose **Create history** or **Open history**, then **Add snapshot**. Unchanged data is reused in the same file. Leave the passphrase blank for unencrypted history. Restore replaces saved work after confirmation and makes a recovery copy. Only open trusted files. Snapshots still need temporary room for a full copy.
- Locked startup and the audience screen load less code. History menus avoid repeated work while text streams. Revision lists load dates first and fetch full contents on demand. Privacy, encryption, automatic backups and online checks remain optional.

## Remaining work

- Chat uses one follow-up slot on constrained hardware. Simultaneous inference for multi-step work, universal undo, semantic reconciliation and full GPU scheduling are unfinished.
- Character guidance uses linked images. Dedicated identity models, terrain and building simulation, native tabletop importer validation, fully bundled adventures and automatic scene changes driven by gameplay remain open.
- Floating workspaces stay inside Ashkeeper. Separate OS windows, every drag-and-drop combination and deduplication of the live library remain open.
- Cross-platform CI includes Windows Chromium and macOS WebKit smoke checks. Native Windows and Linux verification, trusted publisher signing, notarization and signed automatic updates remain open.
