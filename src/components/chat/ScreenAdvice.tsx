import { useMutation } from "@tanstack/react-query";
import { BUTTON } from "../../lib/constants/styles";
import { explainScreen } from "../../lib/queries/screenAdvice";
import { stop } from "../../lib/queries/desktop";

export default function ScreenAdvice({
  model,
  text,
}: {
  model: string;
  text: string;
}) {
  const advice = useMutation({
    gcTime: 0,
    mutationFn: () => explainScreen(model, text),
  });
  const cancel = useMutation({ gcTime: 0, mutationFn: stop });
  const answer = advice.data;
  return (
    <div>
      <button
        type="button"
        className={BUTTON + " min-h-control text-ember"}
        disabled={cancel.isPending}
        onClick={() => (advice.isPending ? cancel.mutate() : advice.mutate())}
      >
        {advice.isPending ? "Stop explanation" : "Explain this line locally"}
      </button>
      {answer && (
        <section
          aria-label="Screen explanation"
          className="space-y-1 wrap-anywhere"
        >
          <blockquote className="border-l-2 border-ember pl-2">
            {answer.evidence}
          </blockquote>
          <p>{answer.meaning}</p>
          <p>{answer.check}</p>
          <p className="text-muted">
            The model can misread this line. Check your screen before acting. No
            action was taken.
          </p>
        </section>
      )}
      {(advice.error || cancel.error) && (
        <p role="alert">{String(advice.error || cancel.error)}</p>
      )}
      {advice.data === null && <span role="status">Stopped.</span>}
    </div>
  );
}
