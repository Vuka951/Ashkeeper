import { useState, useLayoutEffect, useRef } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { FIELD, ROW } from "../../lib/constants/styles";

type Option = {
  value: string;
  name: string;
  detail?: string;
  language?: string;
};
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
export function voiceChoices(
  speakers: string[],
  locales: Record<string, string>,
): Option[] {
  return [
    { value: "", name: "System default" },
    {
      value: "kokoro:Emma",
      name: "Emma",
      language: "English",
      detail: "British English · Kokoro",
    },
    {
      value: "kokoro:Michael",
      name: "Michael",
      language: "English",
      detail: "American English · Kokoro",
    },
    ...["01", "02", "03", "04"].map((n) => ({
      value: "kokoro:Voice" + n,
      name: "Voice " + n,
      language: "English",
      detail: "Kokoro",
    })),
    ...speakers.map((name) => {
      const code = locales[name]?.replaceAll("_", "-");
      try {
        if (code)
          return {
            value: name,
            name,
            language: languageNames.of(code.split("-")[0]),
            detail: languageNames.of(code),
          };
      } catch {
        /* Keep voices with nonstandard locale codes searchable by name. */
      }
      return { value: name, name };
    }),
  ];
}

export default function ChoiceSearch({
  label,
  choices,
  value,
  select,
  disabled,
  voices = false,
}: {
  label: string;
  choices: Option[];
  value: string;
  select: (v: string) => void;
  disabled?: boolean;
  voices?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (open) picker.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const [query, search] = useState("");
  const [language, filter] = useState("");
  const selected = choices.find((o) => o.value === value);
  const languages = [
    ...new Set(choices.map((o) => o.language).filter(Boolean)),
  ].sort();
  const results = choices.filter(
    (o) =>
      (!language || o.language === language) &&
      [o.name, o.detail, o.value, o.language]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function pick(v: string) {
    select(v);
    setOpen(false);
    search("");
    filter("");
  }
  return (
    <div ref={picker} className="space-y-1.5">
      <div>{label}</div>
      <button
        type="button"
        className={FIELD + " flex items-center justify-between text-left"}
        aria-label={label}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <span className="truncate">
          {selected?.name ?? "System default"}
          {selected?.detail && (
            <span className="text-muted"> · {selected.detail}</span>
          )}
        </span>
        <ChevronDown size={16} className="shrink-0 text-muted" />
      </button>
      {open && (
        <div className="space-y-2 rounded-xl border border-edge p-2">
          <div className="flex flex-wrap gap-2">
            <input
              autoFocus
              type="search"
              className={FIELD + " min-w-0 flex-1 basis-40"}
              aria-label={voices ? "Search voices" : "Search languages"}
              placeholder={voices ? "Search voices…" : "Search languages…"}
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && results.length === 1)
                  pick(results[0].value);
              }}
            />
            {voices && (
              <select
                aria-label="Filter by language"
                className={FIELD + " min-w-0 flex-1 basis-32"}
                value={language}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All languages</option>
                {languages.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            )}
          </div>
          <div className="max-h-44 overflow-y-auto" key={query + language}>
            {results.map((o) => (
              <button
                type="button"
                key={o.value}
                className={ROW}
                aria-pressed={value === o.value}
                onClick={() => pick(o.value)}
              >
                <span className="flex-1 text-left">
                  {o.name}
                  {o.detail && (
                    <span className="block text-caption text-muted">
                      {o.detail}
                    </span>
                  )}
                </span>
                {value === o.value && (
                  <Check size={16} className="text-ember" />
                )}
              </button>
            ))}
            {!results.length && (
              <p
                role="status"
                className="flex items-center gap-2 p-2 text-muted"
              >
                <Search size={16} />
                No matches. Try another name or language.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
