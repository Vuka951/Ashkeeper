import { useEffect, useState } from "react";
import { appearance, keeperCommand } from "../utils/appearance";

export function useKeeperCommand(
  text: string,
  temporary: boolean,
  enabled: boolean,
) {
  const request = enabled ? keeperCommand(text) : undefined;
  const [notice, show] = useState<{ message: string }>();
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => show(undefined), 5000);
    return () => window.clearTimeout(id);
  }, [notice]);
  function submit(clear: () => void) {
    if (!request) return;
    if (temporary) {
      show({ message: "Change Keeper settings outside temporary chat." });
      return;
    }
    if (request.key) {
      try {
        localStorage.setItem("appearance." + request.key, request.value);
        appearance();
      } catch {
        show({ message: "Couldn’t save the Keeper setting on this device." });
        return;
      }
      clear();
    }
    show({ message: request.hint });
  }
  return { matched: !!request, submit, notice: notice?.message };
}
