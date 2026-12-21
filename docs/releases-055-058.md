# Ashkeeper 0.55–0.58

## Make the three-exit cave

1. Open Canvas and choose Paint reference. If asked whether to restore a layered draft, restore it if you want to keep editing it. Save an editable copy in Sketchbook before switching layouts.
2. Open **Top-down map**. Choose **T junction**, **Basalt cave**, 18% passage width, both positions at 50% and zero grid columns.
3. Choose **Create map layer**. Each click creates another layer with different surface details. Use Undo to discard a variation.
4. Save the finished image with **Sketchbook and export → PNG**. Inside a project you can also copy the visible map to Scene Builder. The project copy is a flattened JPEG. Keep an editable sketch for later changes.
5. For a different route, choose **Edit floor layout**. Draw white floor over black rock. Make sure passages physically touch. Choose **Painted floor** and create the map layer again.

![Three connected passages](cave-junction.png)

To experiment with either local diffusion model, choose **Set map prompt** and **Use reference**. Generate a variation with the same seed first. Try 55% redraw on a textured map, or 75% for a looser variation. Redraw strength affects image-to-image generation. It does not enforce wall positions. Keep the PNG if your game depends on particular entrances.

To change only selected areas, paint a mask and add a description under **Regional prompts**. Add the masked region before painting the next. Apply the reference and generate. Each region uses another generation in sequence, so the order matters. Check History for intermediate results.

## What shipped and what remains

### 0.55.0

- Closing the desktop app requests a flush of pending workspace and protected draft writes. Workspace records retain five previous versions for world entries, mixes, named sketches and per-size Paint drafts. Existing backup verification still applies.
- Paint can choose between a recovered draft and a selected reference. Layer operations support undo. Unchanged layers can reuse their encoded pixels, though the database still writes a complete record.
- Image batches support pausing between jobs, moving a queued seed earlier, skipping jobs, retrying failures and restarting interrupted work. An interrupted image starts from its seed. A project import retains missing mix clips as muted placeholders for relinking.
- Resource reporting includes known engine processes. The Linux build uses Ubuntu repositories for the desktop dependencies.
- Still open are a unified cross-engine job history, notifications, GPU telemetry, hard memory and battery policies, selective backup restore, orphan cleanup and separate large-asset storage. The 64 MiB limit per workspace record still applies.

### 0.56.0

- Top-down maps include connected layouts and freehand floor masks. Themes cover caves, stone dungeons, forest trails and research facilities. Layers support blend modes. Drawing tools include pressure-sensitive strokes on compatible pens, brush presets, gradients, blur, smudge, colour-based masks and lasso masks.
- Regional prompts use sequential masked passes. Image layers are composited before generation. Independent character and style conditioning, automatic segmentation, restoration model packs, persistent editable text, layer groups and non-destructive adjustment stacks remain open.

### 0.57.0

- Explore searches selected local sources by meaning, including older passages and world descriptions. The first search builds a cache of embeddings in the local database. No additional background indexing service starts automatically.
- Cinders support an assistant icon, preferred model, temperature and memory exclusion. Project workflows run editable local text steps, retain results and support Markdown export. A workflow can draft image and audio prompts. It does not launch those engines automatically.
- Still open are character-specific long-term memory, continuous indexing, automatic organisation, expanded document import and export, and a general workflow engine spanning multiple media types.

### 0.58.0

- Scene Builder includes structured fields, parent locations, interactive map pins, distance measurement relative to image width, fog of war, story journals, dice, checkpoints, branches and a separate audience window. Send an updated snapshot after each reveal. Presenter notes remain part of the project file. They are excluded from the audience snapshot.
- Studio includes waveform previews, zoom, undo and redo, solo preview, crossfades, tone controls, compression, gate, echo, room reflections and normalization. Saved mixes are still limited to two minutes and WAV exports to six minutes.
- The command palette can pin common tools. Appearance includes additional themes and accents. Checking GitHub at startup is optional and disabled by default.
- Still open are independent map layers and routing, custom calendars, family trees, automatic world-state changes, streaming long audio, additional codecs, subtitle generation, workspace tabs, full cross-tool drag and drop and signed automatic updates.

## Privacy and portability

Password protection and startup release checks are optional. Portable project exports are unencrypted. They include world data, journals and workflow results, so review the project before sharing it. A backup can include media that a portable project does not include. Restoring a backup replaces the current library. Keep an independent backup before restoring.
