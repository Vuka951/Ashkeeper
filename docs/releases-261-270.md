# Edit a picture and animate selected details

## 0.261.0 · Set exact coordinates

Open **Edit image → Precise selection**. Set the left and top offsets in pixels, starting at zero, then choose the width and height. **Select rectangle** and **Select ellipse** make editable masks. **Crop to coordinates** needs at least four pixels on each side. The entire area must fit inside the current image.

## 0.262.0 · Select connected colors

**Select connected color** samples the top-left pixel of your coordinate box and follows horizontal or vertical neighbors inside the box. Tolerance 0 requires a matching color and opacity. Levels 12 and 32 allow progressively larger differences from the original sample. The tool compares colors with transparency taken into account. A disconnected area needs a separate selection.

## 0.263.0 · Combine masks

When an area is marked, use **Add mask**, **Subtract mask** or **Intersect mask** to combine the next precise shape or color region with the current selection. **Replace mask** starts over. Coordinate cropping always uses the entered box.

## 0.264.0 · Refine and recover

**Shrink 2 px** moves the selection inward along exposed edges. It can remove a thin selection completely. **Store mask** keeps one selection in memory, including soft edges. **Recall mask** restores it while you experiment with shapes or feathering. Changing the underlying image clears the stored mask.

## 0.265.0 · Reuse an edit seed

**Repeat an AI edit** accepts an integer from 0 through 2147483647. Leave the field empty to randomize each generated edit. Reuse the last successful seed or a compatible source seed. Matching results also depend on the prompt, selection, source pixels, model and engine. This control does not affect manual edits.

## 0.266.0 · Place another image

With an active selection, open **Place an image in the selection** and choose a local PNG, JPEG or WebP. **Preview cover** fills the mask bounds. **Preview fit** centers the whole source inside those bounds. Both preserve proportions and clip to the mask. Changing the selection invalidates the preview. Choose **Apply placement** to commit an undoable edit. This uses the regular attachment decoder, with a 20 MB file limit and a 1,400-pixel maximum imported side.

## 0.267.0 · Limit weather to an area

Mark an area before choosing **Animate image**. Choose **Inside selection** or **Outside selection** to clip particles to a snapshot of the mask. **Everywhere** covers the whole image. The underlying picture remains still. To change the mask, close the animation panel, edit the selection and reopen the panel.

## 0.268.0 · Tune motion

**Wind and density** adjusts horizontal drift and the number of particles in snow, rain and ember loops. Calm keeps natural drift from the particle motion itself. The same deterministic particle paths drive preview and export.

## 0.269.0 · Inspect and save a frame

Pause the preview and open **Inspect and save a frame**. Step through the 80 positions of the four-second preview or return to its first frame. **Save frame PNG** exports the current preview at up to 768 pixels per side. Movie export starts at the beginning of the loop.

## 0.270.0 · Save an animated PNG

**Save animated PNG** makes a four-second silent loop at eight frames per second, with a maximum side of 288 pixels. It works locally without a video encoder. The .png file includes a static first frame for viewers that do not support animation. **Stop export** cancels encoding before the save dialog opens. WebM or MP4 remain available where supported.
