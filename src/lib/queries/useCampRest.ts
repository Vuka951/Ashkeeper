import { useEffect, useState } from "react";

// One timer per visible, quiet camp. Input extends its deadline without
// scheduling a React update or recreating a timer on every pointer event.
export function useCampRest(enabled: boolean) {
  const [resting, setResting] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setResting(false);
      return;
    }
    const delay = 45000;
    let deadline = Date.now() + delay;
    let timer: number | undefined;
    function sleep() {
      const remaining = deadline - Date.now();
      if (remaining > 0)
        timer = window.setTimeout(sleep, Math.min(remaining, delay));
      else {
        timer = undefined;
        setResting(true);
      }
    }
    function wake() {
      deadline = Date.now() + delay;
      if (timer !== undefined) return;
      setResting(false);
      timer = window.setTimeout(sleep, delay);
    }
    const events = [
      "focus",
      "pointerdown",
      "pointermove",
      "keydown",
      "wheel",
      "input",
    ];
    wake();
    for (const event of events)
      window.addEventListener(event, wake, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, wake, true);
    };
  }, [enabled]);
  return enabled && resting;
}
