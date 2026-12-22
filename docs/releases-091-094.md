# Ashkeeper 0.91–0.94

### 0.91 · Pull up a seat
Start in Fireside. The Keeper sits across the fire and replies beside you. Choose Classic chat in the top bar for the familiar transcript. Switch back at any time without moving chats. Open the sidebar for the full set of tools.

### 0.92 · A living campsite
Open the trees icon. Choose daylight, night or your local clock. Toggle rain and optional ambient sound independently. Sound starts off. It pauses for voice chat and when the window is hidden. In Appearance, choose Reduced motion for a still campsite.

### 0.93 · A conversation
Open Voice chat. Start a conversation, interrupt a reply or press Escape to end it. Talk over replies is optional. The Keeper uses recent result descriptions to understand follow-ups and relevant notebook excerpts when project memory is allowed. Check sources in chat. Smaller context windows reserve space for your latest question. On low-memory machines the default idle period is shorter and automatic model loading can retry on CPU.

### 0.94 · A journal by the fire
Choose the book or type “Open my journal”. Return to a saved chat, open a project, or pick a recent map, image or sound in Creations. Search goes to Explore. Press Escape to return to the same draft.

Try “Make a cave map with two T-junctions leading to a large room.” Follow up with “Place a chest in the chamber.” Open map and export includes local checks for tabletop packages. In a project with memory enabled, follow a portrait with “Draw the same character at night” to reuse character details. Results still vary with the model and seed.

Drag notebook pages, chats, documents and prompts onto the board. Undo history is local to the current session and bounded. Detached notes have separate history. Keep snapshots for lasting checkpoints.

![Fireside with a connected house map](fireside-map.png)

### Distribution
Normal builds do not publish installers. Maintainers can opt into a draft from Desktop on main with the signing configuration described in the workflow. The release step checks versions, file names and signatures before creating the draft. Complete platform signing and notarization as appropriate before packaging. A maintainer still needs to test the installers and review and publish the draft. Local development installs do not provide a trusted update channel.
