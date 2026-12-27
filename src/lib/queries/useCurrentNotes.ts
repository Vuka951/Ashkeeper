import { useEffect, useMemo, useState } from "react";
import { memoryAudience, type Memory } from "./memory";

// A view may stay open past the expiry of a short-lived note. Wake only at
// the next expiry (or when returning to the app), without periodic polling.
export function useCurrentNotes(notes: Memory[] | undefined) {
  const [stamp, refresh] = useState(Date.now);
  const current = useMemo(() => {
    const now = Math.max(stamp, Date.now()) / 1000;
    return (notes ?? []).filter((n) => n.expires == null || n.expires > now);
  }, [notes, stamp]);
  useEffect(() => {
    const next = current.reduce(
      (time, n) => Math.min(time, n.expires ?? Infinity),
      Infinity,
    );
    if (!Number.isFinite(next)) return;
    const wake = () => refresh(Date.now());
    const timer = setTimeout(
      wake,
      Math.min(2147483647, Math.max(1, next * 1000 - Date.now() + 1)),
    );
    window.addEventListener("focus", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", wake);
    };
  }, [current]);
  return current;
}
export function findNotes(
  rows: Memory[],
  query: string,
  filter: string,
  now = Date.now() / 1000,
) {
  const words = query
    .normalize("NFC")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return rows.filter((n) => {
    if (n.expires != null && n.expires <= now) return false;
    if (filter === "priority" && !n.tag?.startsWith("High · ")) return false;
    if (filter === "restricted" && memoryAudience(n) === undefined)
      return false;
    if (filter === "expiring" && !(n.expires && n.expires <= now + 7 * 86400))
      return false;
    const body = (n.text + " " + (n.tag ?? "")).normalize("NFC").toLowerCase();
    return words.every((word) => body.includes(word));
  });
}
