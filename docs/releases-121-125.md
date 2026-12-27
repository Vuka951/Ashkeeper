# Keep visual references consistent and refine edits

## 0.121.0 · Choose a canvas

Chat and Canvas share frame dimensions with the renderer. When only custom models are installed, automatic selection prefers the smaller SD 1.5 family. An explicit model choice still takes priority.

## 0.122.0 · Match a previous picture

Ask “Edit the first image at dusk, same layout and original seed”. Edits can reuse available checkpoints and compatible dimensions. Changing the framing or engine may change the result. A seed alone cannot lock a character's identity.

## 0.123.0 · Refine a mask

In the image editor, expand the mask two pixels or feather its edge inward before rendering. Inspect the mask before you commit to the edit.

## 0.124.0 · Arrange references

Try “Combine the first and second images side by side” or “in a single column”. Up to four references share one frame in request order. The model can still reinterpret the layout.

## 0.125.0 · Check the composition

Prompt refinement drops additions that could move a subject or change the specified time of day. With Reasoning and a matching vision adapter, contradictory or uncertain matches invite review. The changes use existing local model families.
