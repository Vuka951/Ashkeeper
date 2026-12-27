import { useMemo } from "react";
import { parsePatch } from "../../lib/utils/patchReview";
import Sheet from "../shared/Sheet";

export default function PatchReview({
  source,
  close,
}: {
  source: string;
  close: () => void;
}) {
  const result = useMemo(() => {
    try {
      return { files: parsePatch(source) };
    } catch (error) {
      return { error: String(error) };
    }
  }, [source]);
  return (
    <Sheet
      title="Review patch"
      description="Inspect unified text changes to existing files. Nothing is run or written."
      close={close}
      wide
    >
      {result.error && <p role="alert">{result.error}</p>}
      {result.files?.map((file) => (
        <details key={file.name} className="my-2 text-sm">
          <summary className="cursor-pointer break-all">
            {file.name} · +{file.ins} −{file.del}
          </summary>
          {file.hunks.map((part, index) => (
            <pre key={index} className="overflow-auto max-h-56 text-caption">
              {part.rows.join("\n")}
            </pre>
          ))}
        </details>
      ))}
    </Sheet>
  );
}
