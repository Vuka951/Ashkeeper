import { useRef, useState, type ReactNode } from "react";
import { Copy, Check } from "lucide-react";
import { BUTTON } from "../../lib/constants/styles";

export default function CodeBlock({
  children,
  node,
}: {
  children?: ReactNode;
  node?: { children: unknown[] };
}) {
  const block = useRef<HTMLPreElement>(null);
  const [status, set] = useState("Copy code");
  const code = node?.children[0] as
    { properties?: { className?: string[] } } | undefined;
  const language = code?.properties?.className
    ?.find((c) => c.startsWith("language-"))
    ?.slice(9);
  return (
    <div className="overflow-hidden rounded-xl bg-sidebar">
      <div className="flex items-center justify-between border-b border-line px-4 text-caption text-muted">
        <span>{language ?? "Code"}</span>
        <button
          className={BUTTON + " min-h-control"}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                block.current?.textContent ?? "",
              );
              set("Copied");
            } catch {
              set("Copy failed");
            }
            setTimeout(() => set("Copy code"), 1500);
          }}
        >
          {status === "Copied" ? <Check size={14} /> : <Copy size={14} />}
          {status}
        </button>
      </div>
      <pre ref={block}>{children}</pre>
    </div>
  );
}
