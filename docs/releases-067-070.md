# Ashkeeper 0.67–0.70

## 0.67.0 · Ask in chat

Select a downloaded chat model and try “Generate a cave map with ambient music and dripping water sounds”. Check the proposed steps, prompts and durations before generating. Follow up with “Move the second junction north” or “Make the song slower and keep its lyrics”.

The local model chooses tools for ordinary typed requests. It sees excerpts from up to six recent messages. Ashkeeper checks the proposed actions against supported tools. Small models can miss details or choose the wrong tool. Use **Send as text only** for discussion, or **/help** for the guide. Attachments use regular chat. Without a ready chat model, simple commands still use rules. Map geometry and some parameter extraction also use rules.

## 0.68.0 · Maps and reference painting

Try “Generate a cave corridor with two T junctions and a big room”. Open **Rooms, floors and checks** to adjust connections, check reachability and inspect stairs. Save the editable layout to a project or export JSON. In 0.70 you can import a connected layout from that file.

For a painted cave, start with black rock and draw the walkable area as a filled light path. Leave the branch open at the junction. Use the exact cave floor option to preserve the outline. Image generation can change geometry. Reference images are composited, and edits can change a character's appearance.

## 0.69.0 · Audio in chat

Try “Generate a 30 second song with vocals about an abandoned mine”. Check the lyrics, language, tempo and key. Singing requires the optional ACE-Step engines and weights. Listen in chat, trim or loop a section, or take it into Studio to layer other sounds. Variations generate new audio and can change the voice and melody. Lyric timing is estimated. Local transcription needs Whisper and audio conversion needs FFmpeg.

## 0.70.0 · Project continuity and recovery

In a project, ask “Save Borin as a character in my campaign. He is a dwarven blacksmith.” Review the proposed entry. With project memory enabled ask “Who was Borin in our campaign?” Check sources when relying on a detail. World entries support dates, status and family links.

**Queue for later** keeps up to 16 plans per project or in General. Use **Review paused plan** to return to the original chat. An interrupted step can run again. Power and memory limits and desktop attention are optional. Temporary chats have no saved queue. Their option to skip image and audio history is off by default. Explicit exports and project saves persist.

For a single project, go to **Settings → Data and storage → Recover one project**. Enter the original name and any required backup passphrase, then choose a trusted backup. The recovered project is a separate copy. Folder indexing is opt-in and runs while Library is open.

## Remaining work

- Specialist answers and reviewed plans still need user direction. There is no autonomous team of assistants or general background scheduler.
- Map and image editing lack dedicated virtual tabletop and print packages, independent wall and terrain layers, AI object removal and identity locking.
- Studio lacks stem separation, section-preserving vocal edits and random sound triggers. Long single-clip loop exports do not extend the six-minute multitrack timeline.
- World tracking is manual. Automated contradiction checks, campaign simulation, full media indexing and storage deduplication remain open. The 64 MiB record limit remains.
- The local Mac build uses ad hoc signing. Notarization, a signed updater and wider native hardware testing remain open.
