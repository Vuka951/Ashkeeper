import { ShieldCheck } from "lucide-react";
import {
  actions,
  kinds,
  type Permissions,
  type Mode,
} from "../../lib/utils/plan";
import { BUTTON, FIELD } from "../../lib/constants/styles";
export default function FolderAccess({
  path,
  permissions,
  change,
  disconnect,
}: {
  path?: string;
  permissions: Permissions;
  change: (p: Permissions) => void;
  disconnect: () => void;
}) {
  return (
    <div className="my-3 space-y-2 text-sm">
      {path && (
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 wrap-anywhere">{path}</span>
          <button className={BUTTON + " text-ember"} onClick={disconnect}>
            Disconnect
          </button>
        </div>
      )}
      <details>
        <summary className="cursor-pointer text-muted">
          <ShieldCheck size={15} className="mr-1 inline" />
          {kinds.every((k) => permissions[k] === "ask")
            ? "Ask before each step"
            : "Folder permissions"}
        </summary>
        <p className="my-2 text-caption text-muted">
          {path
            ? "Disconnect to change access. Leaving this Bonfire also clears access."
            : "Allow skips prompts for that action in one folder until you disconnect or leave this Bonfire."}
        </p>
        {kinds.map((k) => (
          <label key={k} className="mt-1 flex items-center justify-between">
            {actions[k]}
            <select
              className={FIELD + " max-w-36"}
              value={permissions[k]}
              disabled={!!path}
              onChange={(e) =>
                change({ ...permissions, [k]: e.target.value as Mode })
              }
            >
              <option value="ask">Ask</option>
              <option value="allow">Allow</option>
              <option value="block">Block</option>
            </select>
          </label>
        ))}
      </details>
      {kinds.some((k) => permissions[k] !== "ask") && (
        <p className="text-caption text-ember">
          {kinds
            .filter((k) => permissions[k] !== "ask")
            .map(
              (k) =>
                actions[k] +
                " · " +
                (permissions[k] === "allow" ? "automatic" : "blocked"),
            )
            .join(" / ")}
        </p>
      )}
    </div>
  );
}
