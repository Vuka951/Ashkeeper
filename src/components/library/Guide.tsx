import guide from "../../../docs/guide.txt?raw";
import { useState } from "react";
import Sheet from "../shared/Sheet";
import { FIELD } from "../../lib/constants/styles";
export default function Guide({ close }: { close: () => void }) {
  const [query, set] = useState("");
  const chapters = guide
    .trim()
    .split(/\r?\n\r?\n/)
    .filter((c) => c.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Sheet
      wide
      title="Ashkeeper guide"
      description="Read offline, or select the guide in Library to ask questions about it."
      close={close}
    >
      <input
        type="search"
        className={FIELD}
        value={query}
        onChange={(e) => set(e.target.value)}
        aria-label="Find in guide"
        placeholder="Search the guide…"
      />
      <div className="mt-4 max-h-[50dvh] overflow-auto divide-y divide-line">
        {!chapters.length && <p>No matching sections.</p>}
        {chapters.map((c) => {
          const [title, body] = c.split(/\r?\n/);
          return (
            <details key={title} open={!!query.trim()} className="py-3">
              <summary className="cursor-pointer font-medium text-ember">
                {title}
              </summary>
              <p className="mt-2 text-sm leading-6">{body}</p>
            </details>
          );
        })}
      </div>
    </Sheet>
  );
}
