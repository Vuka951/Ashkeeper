import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Sheet from "../shared/Sheet";
import { ACTION } from "../../lib/constants/styles";
import type { Chat } from "../../lib/types/chat";
export default function ExportChat({
  id,
  close,
}: {
  id: string;
  close: () => void;
}) {
  const [error, fail] = useState("");
  const chat = useQuery({
    queryKey: ["export", id],
    queryFn: () => invoke<Chat>("load_chat", { id }),
    gcTime: 0,
  });
  return (
    <Sheet
      title="Export chat"
      description="Save a local transcript. JSON keeps message details and thumbnails. Full-size media is available in backups."
      close={close}
    >
      <div className="flex flex-wrap gap-2">
        {["md", "json"].map((format) => (
          <button
            key={format}
            className={ACTION}
            onClick={async () => {
              try {
                if (await invoke("export_chat", { format, id })) close();
              } catch (e) {
                fail(String(e));
              }
            }}
          >
            {format === "md" ? "Markdown" : "JSON"}
          </button>
        ))}
        <button
          className={ACTION}
          disabled={!chat.data}
          onClick={() => window.print()}
        >
          Print / PDF
        </button>
      </div>
      {(error || chat.error) && (
        <p role="alert">{error || String(chat.error)}</p>
      )}
      {chat.data && (
        <section className="print-transcript hidden">
          <h1>{chat.data.title}</h1>
          {chat.data.messages.map((m, i) => (
            <div key={i}>
              <h2>{m.role === "user" ? "You" : "Ashkeeper"}</h2>
              <p>{m.content}</p>
            </div>
          ))}
        </section>
      )}
    </Sheet>
  );
}
