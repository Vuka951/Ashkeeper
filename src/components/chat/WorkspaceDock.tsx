import { useEffect, useState, type ReactNode } from "react";
import { InlineSheet } from "../shared/Sheet";

export default function WorkspaceDock({ children }: { children: ReactNode }) {
  const [wide, resize] = useState(innerWidth >= 1320);
  useEffect(() => {
    const update = () => resize(innerWidth >= 1320);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const docked = wide && localStorage.getItem("creation.mode") !== "Manual";
  return (
    <div
      className={
        docked
          ? "w-[47vw] shrink-0 max-w-3xl overflow-auto border-l border-line bg-raised p-5"
          : "contents"
      }
    >
      <InlineSheet.Provider value={docked}>{children}</InlineSheet.Provider>
    </div>
  );
}
