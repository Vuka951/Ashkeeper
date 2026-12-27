# Read a screenshot and review one window action

## 0.171.0 · Read a region

Attach a screenshot and choose **Crop or redact**, or use screenshot capture where the system provides it. Select a region with a drag or the arrow keys. **Read selection** recognizes those pixels locally. **Read screen text** reads the entire current image. Changing the region or editing the image clears the reading. Review up to 120 lines and 8,000 characters at once. Recognition depends on the local OCR engine and can misread small text.

## 0.172.0 · Choose what to share

Select lines individually or choose **Select unmarked**. **Check privacy** flags some account names, codes and secrets. Review every line because the hints can miss private information. **Attach text only** replaces the image attachment with the chosen lines in the draft. Sending still needs a separate step. **Copy recognized text** puts chosen lines on the system clipboard, which may sync.

## 0.173.0 · Ask for an explanation

**Explain this line locally** uses the selected local chat model. Only the selected text and a short analysis prompt are needed. The output shows a source quote, a possible meaning and a visual check. **Stop explanation** interrupts generation. Malformed or truncated answers can fail. The model cannot issue window actions.

## 0.174.0 · Compare two images

Attach two equal-size images in order and choose **Find screen changes**. The second image opens with the bounding box of changed pixels selected. Differences smaller than 24 in every RGBA channel are ignored. Both images must fit within 2,048 pixels per side. Resizing, cursor movement and compression can affect results. A pixel difference alone cannot establish that an operation succeeded.

## 0.175.0 · Save selected text

**Export selected lines** shows the exact text before opening the system save dialog. Choose a new .txt file. The file is unencrypted and existing files stay untouched. On Mac, **Save and open in TextEdit** can also open the saved copy in the system editor. Choose a local folder if you want to avoid sync.

## 0.176.0 · Check permission and evidence

**Window tools** checks support separately from screenshot review. On macOS, **Request Accessibility access** is optional. This broad permission can be revoked in System Settings → Privacy & Security → Accessibility. Other platforms keep the screenshot, recognition and file workflows. Local explanations now require exactly one line of up to 900 characters because smaller models can confuse sources. Check the cited line before relying on an answer.

## 0.177.0 · Inspect one window

Choose **Inspect Preview** or **Inspect TextEdit**. Ashkeeper checks the running system app and its focused document window. Inspecting reads the title and checks accessible layout controls. Hidden apps, dialogs, ambiguous targets and unavailable permissions can prevent access. **Forget window**, closing the panel or a 45-second timeout clears the selection. The title stays out of chat.

## 0.178.0 · Raise one window

**Raise window** opens a native confirmation with the selected title and proposed action. Cancel if the title or action is unexpected. After approval, Ashkeeper rechecks permission, the app, the window identity and title. It requests a single raise. Check window order yourself, as macOS accepting the request does not guarantee foreground focus.

## 0.179.0 · Scroll once

**Scroll up** and **Scroll down** appear only when inspection identifies a single adjustable vertical scrollbar in a supported layout. Each request requires confirmation, rechecks the bar and its position, and moves at most 20% of the vertical range. The result uses immediate readback. A slow change may be unconfirmed. Always check the displayed document.

## 0.180.0 · Restore position

After verified movement, **Restore position** offers one return to the previous offset for up to 45 seconds. Restoration needs fresh approval and fails if the tracked window, bar or position changed. It restores an offset only. The document may have changed independently. No arbitrary clicks, keystrokes, script execution or background control are available through this workflow.
