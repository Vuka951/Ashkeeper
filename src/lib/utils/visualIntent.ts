// The planner selects the tool. A layout can only represent a local path,
// a room network or a building. Never silently substitute the cave preset
// for an arbitrary subject the layout renderer doesn't know about.
export const mapGuidance =
  "Use image with image.style overhead for illustrated maps, settlements, regions and aerial views. Reserve map and designMap for playable interiors, paths and connected rooms. Preserve the subject and perspective.";

export function overheadView(q: string) {
  return (
    /\b(top[- ]down|overhead|bird'?s?[- ]eye|aerial|from (?:directly )?above|orthographic|maps?)\b/i.test(
      q,
    ) &&
    !/\b(isometric|street[- ]level|side[- ]view|eye[- ]level|first[- ]person)\b/i.test(
      q,
    )
  );
}

export function wantsArtwork(q: string) {
  return /\b(illustrat(?:ed|ion)|artwork|photo(?:realistic|graph)?|paint(?:ed|ing)|panorama|aerial view|image of|picture of)\b/i.test(
    q,
  );
}

export function canDrawLayout(q: string) {
  if (wantsArtwork(q) && !/\b(playable|editable|floor ?plan)\b/i.test(q))
    return false;
  const local =
    /\b(floor ?plans?|rooms?|chambers?|corr?idors?|t[- ]junctions?|three[- ]way|passages?|tunnels?|paths?|trails?|crossroads?|hallways?|floors?|storeys?|levels?|interior)\b/i;
  // A city with a castle is not the floor plan of that castle.
  if (
    /\b(cit(?:y|ies)|towns?|villages?|settlements?|regions?|kingdoms?|continents?|world|islands?|archipelago|wilderness|districts?)\b/i.test(
      q,
    ) &&
    !/\b(floor ?plans?|interior|corr?idors?|t[- ]junctions?)\b/i.test(q)
  )
    return false;
  return (
    local.test(q) ||
    /\b(caves?|caverns?|mines?|dungeons?|sewers?|catacombs?|crypts?|taverns?|inn|office|mansions?|house|home|buildings?|castle|facility|spaceship|pirate ship|temple)\b/i.test(
      q,
    )
  );
}

export function requiresLayout(q: string) {
  return /\b(playable|editable|battle ?map|tactical|encounter grid|movement grid)\b/i.test(
    q,
  );
}
