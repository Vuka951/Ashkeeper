# Dictation and voice conversations

Choose **Settings → Voice** to set up local speech. Dictation puts words into a draft. Voice chat sends a turn through the normal conversation and tool routing. The two review options are independent.

## 0.271.0 · Undo dictation

Choose **Undo dictation** beside the microphone to restore the previous text and selection. Undo lasts until your next edit, chat switch or screen lock. If you edit a draft before a late transcription arrives, the draft wins.

## 0.272.0 · Review dictation

Turn on **Review dictation before inserting** in Voice settings. Dictate as usual. After recording stops, correct the transcript, restore the original or discard it. **Insert in draft** uses your selection in the composer. You still decide when to send.

## 0.273.0 · Punctuation

Say “hello comma Pat full stop new paragraph how are you question mark”. In the reviewer, choose **Format spoken punctuation**. It recognises English words for commas, full stops, colons, semicolons, question marks, exclamation marks, new lines and new paragraphs. Check the result because those words may be literal text.

## 0.274.0 · Corrections

Open **Saved corrections** in the reviewer. Enter the phrase you heard and the spelling you prefer, then save. **Apply corrections** replaces whole phrases, matching longer ones first. Up to 32 pairs of 80 characters per side stay in the local workspace database. Each project has its own list. Outside projects the list is shared. Pairs saved explicitly remain after a transcript is discarded. Remove them individually.

## 0.275.0 · Review voice turns

Open **Voice chat**, select **Review each turn** and start. Recording stops before review. Edit the text and choose **Use this turn** to let Ashkeeper respond or route it to a tool. Discarding ends the session. A standalone “stop listening” still ends it immediately.

## 0.276.0 · One turn at a time

Choose **One spoken reply** or **One text reply** to keep the microphone off after the turn. Start again for the next question. The text option works without a playback engine. Continuous sessions can still use **Talk over replies** and the optional Fireside follow-up after creations.

## 0.277.0 · Replay speed

In a continuous session say “repeat that slower” or “repeat that faster”. The Keeper replays the previous completed answer in this session. The next answer uses your usual speed. Replaying a reply does not rerun its tools.

## 0.278.0 · Voice samples

Under **Try your own words**, enter up to 400 characters and choose **Preview voice**. The spoken version shows how links and Markdown sound. The preview text stays in the panel for this visit. Choose **Use default sample** to clear it.

## 0.279.0 · Project voice settings

Within a project, choose a dictation language, speaker or one of seven reading speeds. Fields without a project choice continue to follow the app defaults. **Use default voice settings for this project** clears the three overrides. Automatic reading and dictation review remain app-wide.

## 0.280.0 · Streamed speech

The first sentence can play as soon as it arrives. When many short sentences arrive together, Ashkeeper combines later ones into small batches for the local speech engine. This reduces calls to the desktop app during long replays. The displayed reply stays intact.

## Limits

Local speech needs the relevant installed tools and microphone permission. Voice chat also needs a working chat model. Review supports up to 16,000 characters. Correction rules are literal substitutions in the reviewer and do not retrain the recogniser. Voice commands use specific English phrases. Microphone and speaker behaviour varies by device and installed voice.
