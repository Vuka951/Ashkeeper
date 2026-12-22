const key = "studio.playlist";
export function playlist(raw = localStorage.getItem(key)) {
  try {
    const ids: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(ids))
      return [
        ...new Set(
          ids.filter((id): id is number => Number.isSafeInteger(id) && id > 0),
        ),
      ];
  } catch {
    /* Ignore invalid device preferences. */
  }
  return [];
}
export function writePlaylist(ids: number[]) {
  localStorage.setItem(key, JSON.stringify(ids));
}
