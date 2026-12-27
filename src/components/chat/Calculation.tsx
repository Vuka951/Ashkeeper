import { calculate } from "../../lib/utils/calculation";
import Sheet from "../shared/Sheet";
export default function Calculation({
  request,
  close,
}: {
  request: string;
  close: () => void;
}) {
  function solve() {
    try {
      return calculate(request);
    } catch (error) {
      return { error: String(error) };
    }
  }
  const result = solve();
  return (
    <Sheet
      title="Local calculation"
      description="Only this request is used. Calculations work offline without a model."
      close={close}
    >
      <p className="break-all text-muted">{request.slice(0, 240)}</p>
      {"error" in result ? (
        <p role="alert">{result.error}</p>
      ) : (
        <output className="block my-3 break-all text-xl">{result.value}</output>
      )}
      {"steps" in result && result.steps.length > 0 && (
        <details>
          <summary className="cursor-pointer">Show calculation steps</summary>
          <ol className="list-decimal pl-5 text-sm break-all">
            {result.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </details>
      )}
    </Sheet>
  );
}
