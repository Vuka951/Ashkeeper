# Check a visual change and reuse recognized information

## 0.211.0 · Magnify selected pixels

Attach a screenshot in chat, choose **Crop or redact**, then select a region with a drag or the arrow keys. **Magnify selection** displays those pixels at 100%, 200% or 400%. Focus the scroll area to move through a large selection with the keyboard. Zoom leaves the source unchanged.

## 0.212.0 · Verify and undo

**Black out** checks every selected pixel for opaque black before applying the edit. Review the edges yourself. A missed detail outside the box remains visible. **Undo last edit** reverses one crop or blackout. After multiple edits, **Reset edits** restores the original. Check the image again before attaching it.

## 0.213.0 · Recognize a table

Use **Read selection** and select at least two lines with consistent tabs, vertical bars or repeated spaces. **Review as table** appears for 2–12 columns with no missing cells. The preview accepts up to 120 rows, 400 cells and 300 characters per cell. OCR can lose spacing or misread columns, so always compare with the screenshot.

## 0.214.0 · Correct a cell

Choose **Cell to correct** and edit **Cell text**. The table marks changes. **Restore cell** or **Reset table** reverts corrections. Changing selected lines clears table edits. The original reading and its text-only attachment controls stay separate.

## 0.215.0 · Save a reviewed table

**Preview corrected TSV** shows exactly what will be saved or attached. The preview limits the table to 8,000 characters, rejects ambiguous double quotes and control characters, and prefixes leading punctuation such as = or + with an apostrophe to reduce formula risks. This may also affect negative numbers. Import the file as tab-separated text. **Save new TSV** creates a new unencrypted file without opening it. **Attach table as text** puts the reviewed values into the draft without the images.

## 0.216.0 · Navigate areas of change

Attach two equally sized screenshots in order. **Find screen changes** groups neighboring changed tiles into up to 24 areas. Dense groups may include unchanged pixels. **Next change**, **Previous change** and **All changes** update the selection and clear stale readings.

## 0.217.0 · Compare crops

**Compare same area** displays corresponding crops side by side, using the image bytes from the original comparison. Check alignment yourself. Identical coordinates can represent different content after a window moves or scrolls.

## 0.218.0 · Compare text locally

**Compare recognized lines** reads both crops locally and aligns up to 120 lines per crop. The results show the differing lines with source numbers. Repeated text, moved lines and OCR errors can lead to ambiguous matches. Changing the selection closes the comparison.

## 0.219.0 · Check an expected line

**Check expected text** looks for a whole, case-sensitive line in the current reading or in both crops. It trims surrounding spaces and lists matching line numbers. An OCR match alone cannot verify a remote event, file save or window action.

## 0.220.0 · Recheck after a change

Select an area of one unedited screenshot and choose **Check another screenshot**. Supply a later PNG, JPEG or WebP of the same layout. After the usual attachment resizing, dimensions must match. Identical pixels in the selection produce a warning instead of another OCR run. Verify the source and time yourself. The follow-up image stays out of the draft and is discarded when you change the selected area or close the review.
