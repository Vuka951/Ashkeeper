import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  Check,
  ChevronRight,
  Paintbrush,
  Music,
  Waves,
  Speech,
  type LucideIcon,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON, ROW } from "../../lib/constants/styles";
import { toolCatalogue } from "../../lib/queries/creative";
import type { Voice } from "../../lib/queries/useVoice";
import { voiceChoices } from "../voice/ChoiceSearch";
import { useSyncExternalStore } from "react";
import {
  imageChoices,
  readChoices,
  setChoice,
  type ImageInventory,
  type ImageEngine,
  type MusicEngine,
} from "../../lib/utils/toolPreferences";

const row =
  ROW +
  " data-highlighted:bg-hover data-highlighted:outline-none data-[state=open]:bg-hover";
type Option = { id: string; name: string };

function availableImages(status: ImageInventory & { ready: boolean }) {
  return status.ready ? imageChoices(status) : [];
}
function useImageChoices() {
  return useQuery({
    queryKey: ["canvas"],
    queryFn: () => invoke<ImageInventory & { ready: boolean }>("canvas_status"),
    staleTime: 15000,
    select: availableImages,
  });
}
function useAudioChoices() {
  return useQuery({
    queryKey: ["audio-choices"],
    queryFn: () => toolCatalogue(true),
    staleTime: 15000,
  });
}
function Choices({
  title,
  icon: Icon,
  selected,
  options,
  select,
  manage,
  children,
}: {
  title: string;
  icon: LucideIcon;
  selected?: string;
  options: Option[];
  select: (id: string) => void;
  manage: () => void;
  children?: React.ReactNode;
}) {
  const value =
    options.find((o) => o.id === selected)?.name ??
    (selected ? "Missing" : "Automatic");
  return (
    <Menu.Sub>
      <Menu.SubTrigger aria-label={title} className={row}>
        <Icon size={16} className="shrink-0 text-ember" />
        {title === "Sound effects" ? "Sounds" : title}
        <span
          title={value}
          className="ml-auto min-w-0 truncate text-caption text-muted"
        >
          {value}
        </span>
        <ChevronRight className="shrink-0" size={15} />
      </Menu.SubTrigger>
      <Menu.Portal>
        <Menu.SubContent
          collisionPadding={6}
          sideOffset={4}
          className="z-30 max-h-80 w-52 sm:w-60 overflow-auto rounded-xl border border-edge bg-raised p-1.5 shadow-xl"
        >
          <Menu.Label className="px-3 py-1 text-caption text-muted">
            {title}
          </Menu.Label>
          <Menu.RadioGroup value={selected ?? ""} onValueChange={select}>
            {[{ id: "", name: "Automatic" }, ...options].map(({ id, name }) => (
              <Menu.RadioItem key={id} value={id} className={row} title={name}>
                <span className="min-w-0 truncate">{name}</span>
                <Menu.ItemIndicator className="ml-auto shrink-0 text-ember">
                  <Check size={16} />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
          {children}
          <Menu.Separator className="my-1 border-b border-line" />
          <Menu.Item onSelect={manage} className={row + " text-muted!"}>
            {title === "Voice" ? "Voice settings" : "Manage models"}
          </Menu.Item>
        </Menu.SubContent>
      </Menu.Portal>
    </Menu.Sub>
  );
}
function subscribe(refresh: () => void) {
  window.addEventListener("creation-engine-change", refresh);
  return () => window.removeEventListener("creation-engine-change", refresh);
}

export function TryImage({
  current,
  seed,
  run,
}: {
  current: string;
  seed?: number;
  run?: (id: ImageEngine) => void;
}) {
  const preferred = useSyncExternalStore(subscribe, () => readChoices().image);
  const { data } = useImageChoices();
  const alternative =
    data?.find((m) => m.id !== current && m.id === preferred) ??
    data?.find((m) => m.id !== current);
  if (!alternative) return null;
  return (
    <button
      className={BUTTON + " min-h-control max-w-full"}
      disabled={!run}
      onClick={() => run?.(alternative.id)}
      title={
        "Use the same prompt" +
        (seed !== undefined ? " and seed" : "") +
        " with " +
        alternative.name
      }
    >
      <span className="truncate">Try {alternative.name}</span>
    </button>
  );
}

export function TryMusic({
  current,
  run,
}: {
  current?: MusicEngine;
  run?: (id: MusicEngine) => void;
}) {
  const { data } = useAudioChoices();
  const alternative =
    current === "ace"
      ? data?.music
        ? "stable"
        : undefined
      : data?.song
        ? "ace"
        : undefined;
  return alternative ? (
    <button
      className={BUTTON + " min-h-control"}
      disabled={!run}
      onClick={() => run?.(alternative)}
      title="New instrumental with the same prompt"
    >
      Try {alternative === "ace" ? "ACE-Step" : "Stable Audio"}
    </button>
  ) : null;
}
export default function MediaModelMenu({
  voice,
  manage,
  settings,
}: {
  voice: Voice;
  manage: () => void;
  settings: () => void;
}) {
  const images = useImageChoices();
  const audio = useAudioChoices();
  const pref = readChoices();
  const voices = voiceChoices(
    voice.status.data?.speakers ?? [],
    voice.status.data?.locales ?? {},
  )
    .filter(
      (v) =>
        v.value &&
        (!v.value.startsWith("kokoro:") || voice.status.data?.kokoro),
    )
    .map((v) => ({
      id: v.value,
      name: v.value.startsWith("kokoro:") ? v.name + " · Kokoro" : v.name,
    }));
  const stable = { id: "stable", name: "Stable Audio" };
  return (
    <>
      <Choices
        title="Images"
        icon={Paintbrush}
        selected={pref.image}
        options={images.data ?? []}
        select={(id) =>
          setChoice("image", images.data?.find((m) => m.id === id)?.id)
        }
        manage={manage}
      >
        <Menu.CheckboxItem
          className={row}
          checked={localStorage.getItem("creation.refineImages") !== "Off"}
          title="Let the local model add visual details to short prompts. Reasoning adds a review."
          onCheckedChange={(on) =>
            localStorage.setItem(
              "creation.refineImages",
              on ? "Automatic" : "Off",
            )
          }
        >
          Refine prompts
          <Menu.ItemIndicator className="ml-auto shrink-0 text-ember">
            <Check size={16} />
          </Menu.ItemIndicator>
        </Menu.CheckboxItem>
      </Choices>
      <Choices
        title="Music"
        icon={Music}
        selected={pref.music}
        options={[
          ...(audio.data?.music ? [stable] : []),
          ...(audio.data?.song ? [{ id: "ace", name: "ACE-Step · 10s+" }] : []),
        ]}
        select={(id) =>
          setChoice("music", id === "ace" || id === "stable" ? id : undefined)
        }
        manage={manage}
      />
      <Choices
        title="Sound effects"
        icon={Waves}
        selected={pref.sfx}
        options={audio.data?.sfx ? [stable] : []}
        select={(id) => setChoice("sfx", id === "stable" ? id : undefined)}
        manage={manage}
      />
      <Choices
        title="Voice"
        icon={Speech}
        selected={voice.speaker}
        options={voices}
        select={voice.setSpeaker}
        manage={settings}
      />
      <Menu.Separator className="my-1 border-b border-line" />
    </>
  );
}
