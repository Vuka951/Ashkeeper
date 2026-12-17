import { PenLine, Square } from "lucide-react";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import type { CanvasState } from "../../lib/queries/useCanvas";
import type { Model } from "../../lib/types/chat";
import { label } from "../../lib/utils/models";

export default function PromptEditor({
  canvas,
  writer,
  openLibrary,
}: {
  canvas: CanvasState;
  writer?: Model;
  openLibrary: () => void;
}) {
  const { improve, description, setDescription } = canvas;
  const name = writer && label(writer.name);
  const suggestion = improve.data;
  const action = BUTTON + " min-h-control text-ember";
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="canvas-prompt">Prompt</label>
        {improve.isPending ? (
          <button
            className={action}
            type="button"
            disabled={canvas.stopping}
            onClick={() => void canvas.cancel()}
          >
            <Square size={14} />
            Stop improving
          </button>
        ) : !writer ? (
          <button
            className={action}
            type="button"
            onClick={openLibrary}
            title="Install a local chat model to improve prompts"
          >
            Get a chat model
          </button>
        ) : (
          !suggestion && (
            <button
              className={action}
              type="button"
              title={"Rewrite locally with " + name}
              disabled={!description.trim()}
              onClick={() => improve.mutate(writer)}
            >
              <PenLine size={15} />
              Improve prompt
            </button>
          )
        )}
      </div>
      <textarea
        id="canvas-prompt"
        className={LABELED_FIELD}
        maxLength={900}
        placeholder={canvas.preset.example ?? "A lantern in the pines at dusk…"}
        value={description}
        readOnly={improve.isPending}
        onChange={(e) => setDescription(e.target.value)}
      />
      {improve.isPending && (
        <p role="status" className="mt-2 text-caption text-muted">
          Rewriting locally with {name}…
        </p>
      )}
      {improve.error && (
        <p role="alert" className="mt-2 text-danger">
          {String(improve.error)}
        </p>
      )}
      {suggestion && (
        <div className="mt-3 border-l-2 border-lilac pl-3">
          <p className="text-caption text-lilac">
            Suggestion from {label(improve.variables?.name ?? "local model")}
          </p>
          <p role="status" className="mt-1 wrap-anywhere">
            {suggestion}
          </p>
          <div className="flex flex-wrap gap-x-4">
            <button
              type="button"
              className={action}
              onClick={() => setDescription(suggestion)}
            >
              Use suggestion
            </button>
            <button
              type="button"
              className={BUTTON + " min-h-control text-muted hover:text-ink"}
              onClick={() => improve.reset()}
            >
              Keep original
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
