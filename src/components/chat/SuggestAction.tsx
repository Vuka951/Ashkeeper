import { readProfile } from "../../lib/utils/inference";
import { useQuery } from "@tanstack/react-query";
import { reply, stop } from "../../lib/queries/desktop";
import { chatAction } from "../../lib/utils/actions";
import { openRequest } from "../../lib/utils/guide";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";

export const instructions =
  "Rewrite the user's goal as one or more short imperative sentences separated by semicolons in English for the Ashkeeper app. Return only that sentence. Follow the closest example below, changing the details to match the user. If none applies, return NONE.\nMusic for an adventure → Compose adventure music\nSinging → Generate a song with vocals\nRain foley → Generate a sound effect of rain\nA painting of a tower → Generate an image of a tower\nNew campaign named Coast → Create a project called Coast\nHelp writing dialogue → Create an assistant that helps me write dialogue\nSwitch to Bard → Use assistant Bard\nAn overhead rocky path branching in a T → Generate a cave corridor with a T-junction\nA curving trail in the woods → Draw a winding forest path\nMy starred desert maps → Find my favourite desert maps\nMy saved songs → Show my favourite music\nKeep project materials visible → Show my workspace beside chat\nAccess image tools → Open Canvas\nAccess audio tools → Open Studio\nAccess books → Open Library\nGo to preferences → Open Settings";
export default function SuggestAction({
  request,
  model,
  close,
  choose,
}: {
  request: string;
  model: string;
  close: () => void;
  choose: (s: string) => void;
}) {
  const result = useQuery({
    queryKey: ["propose-action", model, request],
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    queryFn: async () => {
      let value = "";
      const { instructions: _, ...settings } = readProfile(model);
      const complete = await reply({
        settings: { ...settings, max_tokens: 256, temperature: 0 },
        model,
        thinking: false,
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: request },
        ],
        emit: (chunk) => {
          value += chunk;
        },
      });
      const line = value.trim().replace(/^["“`]|["”`]$/g, "");
      if (
        !complete ||
        complete.truncated ||
        line.length > 500 ||
        /[|\r\n]/.test(line) ||
        /^\//.test(line) ||
        !(chatAction(line) || openRequest(line))
      )
        throw Error(
          "No supported action found. Try /help or describe a project, assistant, map or history search.",
        );
      return line;
    },
  });
  function cancel() {
    if (result.isPending) void stop();
    close();
  }
  return (
    <Sheet
      title="Suggested action"
      description="Review the local model’s suggestion. Use in chat puts it in your draft for you to edit and send."
      close={cancel}
    >
      {result.isPending && <p role="status">Preparing suggestion…</p>}
      {result.error && <p role="alert">{String(result.error)}</p>}
      {result.data && <p className="wrap-anywhere">{result.data}</p>}
      <div className="mt-4 flex gap-4">
        <button
          className={ACTION}
          disabled={!result.data}
          onClick={() => result.data && choose(result.data)}
        >
          Use in chat
        </button>
        <button className={BUTTON} onClick={cancel}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}
