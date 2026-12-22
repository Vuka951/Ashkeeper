import { useLayoutEffect, useRef, useState, type RefObject } from "react";

// Keep a full screen of overlap even for one-line replies. Anchor to a real
// message so image heights, wrapping and expanded code need no estimates.
const size = 60;
const stride = 30;
export function useTranscriptWindow(
  region: RefObject<HTMLDivElement | null>,
  count: number,
  jump: { index: number } | undefined,
  editing: boolean,
  speaking?: number,
) {
  const limit = Math.max(0, count - size);
  const target = jump
    ? Math.max(0, Math.min(limit, jump.index - stride))
    : limit;
  const [page, setPage] = useState<{
    jump?: { index: number };
    start?: number;
  }>({});
  const start =
    page.jump !== jump ? target : Math.min(limit, page.start ?? limit);
  const end = Math.min(start + size, count);
  const anchor = useRef<{ index: string; top: number } | null>(null);
  const pinned = useRef(!jump);
  useLayoutEffect(() => {
    if (page.jump !== jump) {
      anchor.current = null;
      pinned.current = !jump;
      setPage({ jump, start: target === limit ? undefined : target });
    }
  }, [jump, page.jump, target, limit]);
  useLayoutEffect(() => {
    const saved = anchor.current;
    anchor.current = null;
    const el = region.current;
    if (!saved || !el) return;
    const node = el.querySelector('[data-message="' + saved.index + '"]');
    if (node) el.scrollTop += node.getBoundingClientRect().top - saved.top;
  }, [start, region]);
  function move(direction: number, automatic = false) {
    const el = region.current;
    if (!el || editing || anchor.current) return;
    const next = Math.max(0, Math.min(limit, start + direction * stride));
    if (next === start) return;
    const top = el.getBoundingClientRect().top;
    const nodes = Array.from(
      el.querySelectorAll<HTMLElement>("[data-message]"),
    );
    const first = nodes.find((n) => n.getBoundingClientRect().bottom >= top);
    if (automatic) {
      if (!first || !document.getSelection()?.isCollapsed) return;
      const keep = (n: HTMLElement) =>
        Number(n.dataset.message) >= next &&
        Number(n.dataset.message) < next + size;
      if (
        !keep(first) ||
        nodes.some(
          (n) =>
            !keep(n) &&
            (Number(n.dataset.message) === speaking ||
              n.contains(document.activeElement) ||
              n.querySelector(
                "[data-scene-playing=true],[data-creation-editing=true]",
              ) ||
              Array.from(n.querySelectorAll("audio,video")).some(
                (m) => m instanceof HTMLMediaElement && !m.paused,
              )),
        )
      )
        return;
    }
    const edge = direction < 0 ? nodes[0] : nodes.at(-1);
    const ref = automatic ? first : edge;
    if (ref?.dataset.message)
      anchor.current = {
        index: ref.dataset.message,
        top: automatic
          ? ref.getBoundingClientRect().top
          : top +
            (direction < 0 ? el.clientHeight * 0.68 : el.clientHeight * 0.15),
      };
    pinned.current = false;
    setPage({ jump, start: next === limit ? undefined : next });
  }
  function latest() {
    pinned.current = true;
    anchor.current = null;
    setPage({ jump });
    const el = region.current;
    if (el) el.scrollTop = el.scrollHeight;
  }
  function scroll() {
    const el = region.current;
    if (!el) return;
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    pinned.current = end === count && remaining < 80;
    if (el.scrollHeight <= el.clientHeight + 250 || el.clientHeight === 0)
      return;
    if (el.scrollTop < 100 && start) move(-1, true);
    else if (remaining < 100 && end < count) move(1, true);
  }
  return { start, end, pinned, scroll, move, latest };
}
