# Ashkeeper 0.71–0.74

## Before using Paint

Once Paint saves a shared layer, the local library requires 0.74 or newer. Keep a backup from before the upgrade if you need to run an older build. Backups and portable projects contain expanded pixels. Older versions can still reject large records. The workspace limit is 192 MiB for Paint drafts and Sketchbook and 64 MiB for other records.

## 0.71.0 · Planning in chat

Try “Change the first image to night” or “Move the second junction north”. The planner sees recent excerpts, up to three recent bookmarks and numbered recent assets of each type. It may ask a question in the draft. Answer at the end and send again. Check the proposed target before running. Invalid plans get one correction attempt. Some settings, geometry and offline commands still use rules.

Open Model controls → Tool selection and creative writing to test the selected model with five local requests or assign it as planner or writer. Changing roles takes effect immediately. Multiple roles can share one model to avoid reloading. A selected assistant takes precedence over suggested specialists.

## 0.72.0 · Create and share maps

Try “Design a three-floor castle with an altar, secret passages and a western gate”. Review the model's geometry. For an invalid direct layout, Ashkeeper offers a basic draft. Use Rooms, floors and checks to inspect routes or separate overlapping rooms. Verify stairs, dimensions, entrances and doors before play. The spacing tool can leave overlaps in crowded layouts.

Map layers and paths changes visibility and corridor curves. Print and tabletop exports A3, A4, four A4 tiles, GM legends and an experimental Universal VTT player map with grid, approximate walls, door and torch data. Check importer support and adjust doors manually. The [Universal VTT guide](https://dungeondraft-encyclopaedia.gitbook.io/guide/final-steps/exporting-your-map/universal-vtt) describes the format. A GM export includes secrets.

In Paint reference → Layers and selection on macOS 14+, isolate the foreground with Apple Vision. Hide the original to inspect the new layer. The first request may take longer.

## 0.73.0 · Background plans and Studio

Try “Create a complete encounter with a map and soundtrack”. Review the specialist steps. Each specialist uses the local model in sequence. Reviews use generated descriptions and text. They cannot judge rendered pixels or listen to the actual mix.

Use Queue for later, then Run queue in background. Keep Ashkeeper open. The active queue runs one step at a time. Other tasks may need the same engine and have to wait. Review finished plan adds the results to the original conversation. Project changes, world updates and reference edits need individual review. Interruption during a step can require restarting that step.

In Studio → Timeline, add takes, choose continuous playback or random gaps on each track, then open Export long soundscape. Streaming WAV exports support 10, 30 and 60 minutes and up to 16 tracks. They bypass master effects and regular repeat counts. Allow 636 MB for an hour. The normal editable mix still has a six-minute limit. Singing variations can change voice and melody. Lyric timing is estimated.

## 0.74.0 · Campaigns, references and recovery

In a project with memory on, ask “Advance the world by seven days and tell me what changed”. Edit the proposed event. Confirm to update the calendar and event together. Other character and faction records remain unchanged. The proposal uses recent world entries and excludes presenter notes.

Settings → Data and storage → Project recall and storage checks offers optional semantic recall across project records, pages, chats and generated media descriptions. This requires the Library embedding model. Temporary chats and chats with memory disabled skip it. The same section checks the database, lists generated media sizes by project and can remove unused shared Paint layers. Freed database pages are available for reuse.

To recover an individual conversation, enter any required passphrase, browse a trusted backup and click Copy beside the title. The new copy and its attachments appear in General chats. Project references are disconnected. For the complete project use Recover one project.

Click the sidebar version for changes. Choose Simplify sidebar to hide Canvas and Studio shortcuts. Attach a picture or document and use the explicit creative plan button to use the first image or selected text excerpts as reference. Normal sends still discuss the attachment. Image references are fitted to a square for chat editing and are excluded from background queues.

## Work still open

- More reliable selection on smaller models, arbitrary multi-result combinations, universal undo, inline plan editing and a full model quality benchmark.
- Editable wall and terrain geometry independent of the floor mask, freeform room polygons, comprehensive path correction, richer environment artwork, native Foundry testing, complete adventure bundles, object removal, restoration and independent style and identity conditioning.
- Cross-project scheduling, automatic recovery of in-flight jobs, dedicated GPU scheduling, voice-preserving continuation, true vocal separation, section replacement, beat and automation editing, adaptive live playback and long editable mixes.
- Automatic world reconciliation, direct links from every citation, general asset deduplication, incremental backup chains, standalone media recovery, detachable editors and complete cross-tool drag and drop.
- Signed updates, notarization and native testing on Windows and Linux.
