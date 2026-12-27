import { teamPlan } from "./lib/utils/team";
import { ContextEstimate } from "./components/chat/ContextEstimate";
import { useCampRest } from "./lib/queries/useCampRest";
import { MessageQueue, useMessageQueue } from "./components/chat/MessageQueue";
import { useCampWeather } from "./components/shared/CampWeather";
import { Journal } from "./components/shared/Journal";
import { BookOpenText, Trees, Ellipsis } from "lucide-react";
import Camp from "./components/shared/Camp";
import type { Activity } from "./components/shared/Hearth";
import { Flame, MessagesSquare } from "lucide-react";
import Hearth from "./components/shared/Hearth";
import WorkspaceDock from "./components/chat/WorkspaceDock";
import QueueControls from "./components/chat/QueueControls";
import { canRecover, useBackground } from "./lib/queries/background";
import { attachmentText, pixels } from "./lib/utils/files";
import { advance, toolCatalogue } from "./lib/queries/creative";
import type { Selection } from "./lib/utils/router";
import {
  reply as routeReply,
  stop as stopRouting,
} from "./lib/queries/desktop";
import type { ChatAction } from "./lib/utils/actions";
import { restorePlan, type PlanRecord } from "./lib/queries/creative";
import { readWork, writeWork } from "./lib/queries/work";
import { useMutation } from "@tanstack/react-query";
const CampaignBranches = lazy(() =>
  import("./components/projects/CampaignBranches").then((x) => ({
    default: x.CampaignBranches,
  })),
);
const CreativePlan = lazy(() => import("./components/chat/CreativePlan"));
import { editMap } from "./lib/utils/maps";
const MapAction = lazy(() => import("./components/chat/MapAction"));
import { simulate, designLayout, groundTasks } from "./lib/queries/creative";
import { cinders, specialists } from "./lib/constants/cinders";
import type { Cinder } from "./lib/types/chat";
import ProjectAction from "./components/chat/ProjectAction";
const ChatShelf = lazy(() => import("./components/chat/ChatShelf"));
const SuggestAction = lazy(() => import("./components/chat/SuggestAction"));
import {
  workspaceSearch,
  type MediaSearch,
  chatAction,
} from "./lib/utils/actions";
import { openRequest, helpQuestion } from "./lib/utils/guide";
import { useKeeperCommand } from "./lib/queries/useKeeperCommand";
import Appearance, { preference } from "./components/shared/Appearance";
import type { Navigation } from "./components/shared/Home";
import Reader from "./components/library/Reader";
const Home = lazy(() => import("./components/shared/Home"));
import { invoke } from "@tauri-apps/api/core";
import { chooseRoleModel, specialistModel } from "./lib/utils/models";
import { readProfile } from "./lib/utils/inference";
import { Search } from "lucide-react";
const Explore = lazy(() => import("./components/chat/Explore"));
import { lazy, Suspense } from "react";
const DataSettings = lazy(() => import("./components/shared/DataSettings"));
const ModelControls = lazy(() => import("./components/models/ModelControls"));
import Downloads from "./components/models/Downloads";
import { speechFlow } from "./lib/utils/speechFlow";
const Documents = lazy(() => import("./components/library/Library"));

import AudioRevision, {
  type AudioReview,
} from "./components/studio/AudioRevision";
const Studio = lazy(() => import("./components/studio/Studio"));
import { useStudio } from "./lib/queries/useStudio";
import Revision, { type RevisionInput } from "./components/canvas/Revision";
const Canvas = lazy(() => import("./components/canvas/Canvas"));
import { useCanvas } from "./lib/queries/useCanvas";
import { useModelInstall } from "./lib/queries/useModelInstall";
import LocalStatus from "./components/chat/LocalStatus";
const Guide = lazy(() => import("./components/library/Guide"));
const Conversation = lazy(() => import("./components/voice/Conversation"));
const Setup = lazy(() => import("./components/shared/Setup"));
import Settings from "./components/shared/Settings";
const VoiceSettings = lazy(() => import("./components/voice/VoiceSettings"));
import { useVoice } from "./lib/queries/useVoice";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, X, PanelLeft, SquarePen } from "lucide-react";
import { modelOptions, readyOptions } from "./lib/queries/desktop";
import { useChat } from "./lib/queries/useChat";
import { useVoiceFollowup } from "./components/voice/useVoiceFollowup";
import type { VoiceTurn } from "./components/voice/Conversation";
import type { ChatSummary, Panel } from "./lib/types/chat";
import { ACTION, BUTTON, ICON } from "./lib/constants/styles";
import Sidebar from "./components/chat/Sidebar";
import Composer from "./components/chat/Composer";
import Welcome from "./components/chat/Welcome";
import Starters from "./components/chat/Starters";
const MessageList = lazy(() => import("./components/chat/MessageList"));
import { editSettings } from "./lib/utils/mediaPlan";
import ModelMenu from "./components/models/ModelMenu";
import Memories from "./components/chat/Memories";
const Library = lazy(() => import("./components/models/Library"));
const Workspace = lazy(() => import("./components/projects/Workspace"));
import { taskCommand } from "./lib/utils/taskCommand";
const TaskAssistant = lazy(() => import("./components/projects/TaskAssistant"));
const Projects = lazy(() => import("./components/projects/Projects"));
import {
  ProjectContext,
  projectOptions,
  bookOptions,
  linkedBooks,
} from "./lib/queries/projects";
import Sheet, { InlineSheet, ToolDock } from "./components/shared/Sheet";
import Cinders from "./components/chat/Cinders";

export default function App() {
  const [home, showHome] = useState(() => preference("start") === "Home");
  const [passage, setPassage] = useState<number>();
  const [reader, read] = useState<number>();
  const [focus, concentrate] = useState(false);
  function toggleFocus() {
    concentrate(!focus);
    if (!focus) showHome(false);
    setPanel(null);
  }
  const projects = useQuery(projectOptions);
  const [projectId, setProjectId] = useState(
    () => localStorage.getItem("project") ?? undefined,
  );
  const project = projects.data?.find((p) => p.id === projectId);
  const sources = useQuery({
    ...bookOptions,
    enabled: !!project?.shelves.length,
  });
  const defaults = linkedBooks(project, sources.data?.books ?? []);
  const chat = useChat(project, defaults);
  function activate(id?: string) {
    if (id) localStorage.setItem("project", id);
    else localStorage.removeItem("project");
    setProjectId(id);
  }
  const [revision, setRevision] = useState<RevisionInput>();
  const [review, setReview] = useState<AudioReview>();
  const visual = !!(chat.file?.images || chat.file?.asText || chat.file?.audio);
  const models = useQuery(modelOptions);
  const ready = useQuery(readyOptions);
  const [memoryDraft, setMemoryDraft] = useState<string>();
  const [panel, setPanel] = useState<Panel>(() =>
    localStorage.getItem("setup.complete") ? null : "setup",
  );
  const watch = useQuery({
    queryKey: ["folder-watch"],
    enabled:
      panel !== "library" && localStorage.getItem("linked-folder") === "yes",
    refetchInterval: 60000,
    refetchIntervalInBackground: true,
    staleTime: 0,
    queryFn: async () => {
      const watches = await invoke<{ id: number }[]>("watches");
      const out = { missing: [] as string[], changed: 0 };
      for (const w of watches) {
        const result = await invoke<{
          missing: string[];
          changed: number;
        } | null>("linked_folder", { activate: false, watch: w.id });
        if (result) {
          out.missing.push(...result.missing);
          out.changed += result.changed;
        }
      }
      return out;
    },
  });
  const studio = useStudio(
    panel === "studio" || panel === "audio-revision",
    project,
    home,
  );
  const canvas = useCanvas(
    panel === "canvas" || panel === "revision" || panel === "models",
    project,
    home,
  );
  const [notice, dismiss] = useState(() =>
    localStorage.getItem("restore.notice"),
  );
  const [deleting, setDeleting] = useState<ChatSummary>();
  const [camp, setCamp] = useState(
    () => localStorage.getItem("chat.view") !== "classic",
  );
  const [open, setOpen] = useState(() => !camp && window.innerWidth >= 768);
  function changeView() {
    localStorage.setItem("chat.view", camp ? "classic" : "fireside");
    showMoreTools(false);
    showWeather(false);
    setCamp(!camp);
    showWeather(false);
    if (!camp) setOpen(false);
  }
  const [override, overrideModel] = useState<string>();
  useEffect(() => {
    overrideModel(undefined);
    setThinking(false);
  }, [project?.id, project?.model]);
  const [generalModel, setModelId] = useState(() =>
    localStorage.getItem("model"),
  );
  const [thinking, setThinking] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const modelId =
    models.data?.find((m) => m.id === chat.cinder?.model)?.id ??
    override ??
    models.data?.find((m) => m.id === project?.model)?.id ??
    generalModel;
  const model = models.data?.find((m) => m.id === modelId) ?? models.data?.[0];
  const machine = useQuery({
    queryKey: ["controls-device"],
    queryFn: () => invoke<{ ram: number }>("setup_device"),
    enabled: modeForModels() && !!models.data?.length,
    staleTime: Infinity,
  });
  function modeForModels() {
    return (
      (localStorage.getItem("creation.mode") ?? "Automatic") === "Automatic" &&
      !project?.model &&
      !chat.cinder &&
      !override
    );
  }
  function roleModel(role: string) {
    return (
      models.data?.find((m) => m.id === localStorage.getItem("role." + role)) ??
      (modeForModels()
        ? chooseRoleModel(models.data ?? [], role, machine.data?.ram)
        : undefined) ??
      model
    );
  }
  const voice = useVoice(input, chat.setText, project?.id);
  const [branches, showBranches] = useState(false);
  const [forward, setForward] = useState<
    { from?: string; draft: number; id: string; length: number }[]
  >([]);
  const [picked, pickAction] = useState<ChatAction>();
  const [question, ask] = useState<{
    draft: number;
    prefix: string;
    question: string;
  }>();
  const [routing, routeBusy] = useState(false);
  const routeId = useRef(0);
  const stopPlan = () => {
    routeId.current++;
    routeBusy(false);
    void stopRouting();
  };
  const busy = chat.send.isPending || routing;
  const mode = localStorage.getItem("creation.mode") ?? "Automatic";
  const inline =
    (panel === "action" ||
      (panel === "memories" && memoryDraft !== undefined) ||
      panel === "cinders") &&
    mode !== "Manual";
  const clarification = question?.draft === chat.draftId ? question : undefined;
  const dock =
    !home &&
    mode !== "Manual" &&
    [
      "settings",
      "news",
      "data",
      "controls",
      "library",
      "guide",
      "voice",
      "models",
      "appearance",
      "memories",
      "offline",
    ].includes(panel ?? "");
  const [rendering, setRendering] = useState(false);
  const [craft, work] = useState<Activity>("think");
  const continuation = useVoiceFollowup(
    {
      draft: chat.draftId,
      project: project?.id ?? "",
      chat: chat.active?.id,
      model: model?.id,
    },
    panel,
    !camp ||
      home ||
      !ready.data ||
      !model ||
      chat.temporary ||
      !!chat.error ||
      !!chat.unsaved ||
      chat.load.isPending ||
      chat.erase.isPending ||
      mode !== "Automatic" ||
      (panel === null && !!chat.text.trim()),
    chat.retrying,
    () => setPanel("conversation"),
  );
  const voiceTray =
    camp && (panel === "conversation" || continuation.waiting) && !!model;
  const [conversationActivity, setConversationActivity] =
    useState<Activity | null>(null);
  const journal = panel === "journal";
  const sceneActive = !!(
    journal ||
    chat.active ||
    inline ||
    clarification ||
    visual
  );
  const activity: Activity = voice.dictate.isPending
    ? voice.phase === "transcribing"
      ? "think"
      : "listen"
    : voice.speak.isPending
      ? "speak"
      : routing
        ? "think"
        : rendering
          ? craft
          : chat.send.isPending
            ? chat.active?.messages.at(-1)?.content
              ? "write"
              : "think"
            : canvas.generate.isPending
              ? "draw"
              : studio.render.isPending
                ? "music"
                : "rest";
  const [moreTools, showMoreTools] = useState(false);
  const [weatherOpen, showWeather] = useState(false);
  const weather = useCampWeather(
    camp && !home,
    voice.dictate.isPending ||
      voice.speak.isPending ||
      panel === "conversation" ||
      continuation.waiting ||
      panel === "voice" ||
      panel === "studio",
  );
  const [energy, setEnergy] = useState(() => preference("energy"));
  useEffect(() => {
    const sync = () => setEnergy(preference("energy"));
    window.addEventListener("appearance", sync);
    return () => window.removeEventListener("appearance", sync);
  }, []);
  const battery = useQuery({
    queryKey: ["on-battery"],
    enabled: camp && !home && !weather.hidden && energy === "Automatic",
    queryFn: () => invoke<boolean>("on_battery"),
    staleTime: 30000,
    refetchInterval: 60000,
    retry: false,
  });
  const resting = useCampRest(
    camp &&
      !home &&
      !weather.hidden &&
      activity === "rest" &&
      !conversationActivity &&
      energy === "Automatic" &&
      battery.data !== true,
  );
  const savingPower =
    energy === "Saver" ||
    (energy === "Automatic" && (battery.data === true || resting));
  const lastReply = chat.active?.messages.at(-1);
  const [sideBusy, setSideBusy] = useState(false);
  const [insertion, setInsertion] = useState<number>();
  const [follow, setFollow] = useState("");
  const queue = useMessageQueue(
    chat.draftId,
    chat.active?.id,
    project?.id ?? "",
    chat.temporary,
  );
  const blocked =
    voiceTray ||
    inline ||
    chat.retrying ||
    chat.fork.isPending ||
    chat.load.isPending ||
    chat.organize.isPending ||
    chat.erase.isPending ||
    !!chat.unsaved ||
    busy ||
    voice.dictate.isPending ||
    studio.render.isPending ||
    studio.improve.isPending ||
    canvas.generate.isPending ||
    canvas.improve.isPending;
  const lastModel = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!models.isSuccess || blocked) return;
    const selected = model?.id ?? "";
    if (lastModel.current !== undefined && selected !== lastModel.current)
      void invoke("release_inactive_model", { selected }).catch(() => {});
    lastModel.current = selected;
  }, [model?.id, models.isSuccess, blocked]);
  // Drain one message through the same planner as a manual submit.
  useEffect(() => {
    if (
      !queue.head ||
      queue.paused ||
      queue.edit ||
      blocked ||
      panel ||
      home ||
      clarification ||
      chat.file ||
      chat.error ||
      chat.unsaved ||
      (chat.temporary && !chat.active)
    )
      return;
    const { key, text } = queue.head;
    if (queue.sending.current === key) {
      queue.sending.current = undefined;
      if (chat.text !== text) return;
      queue.remove(key);
      void send();
    } else if (!chat.text) {
      queue.sending.current = key;
      chat.setText(text);
    }
  }, [
    queue.head,
    queue.paused,
    queue.edit,
    blocked,
    panel,
    home,
    clarification,
    chat.text,
    chat.file,
    chat.error,
    chat.unsaved,
    chat.active,
    chat.temporary,
  ]);
  const holding = useRef(false);
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (
        e.code !== "Space" ||
        document.hidden ||
        document.querySelector(
          "dialog[open], [role=dialog][aria-modal=true]",
        ) ||
        !e.altKey ||
        e.repeat ||
        panel ||
        blocked ||
        !voice.status.data?.model
      )
        return;
      e.preventDefault();
      holding.current = true;
      voice.dictate.mutate();
    }
    function up(e: KeyboardEvent) {
      if (e.code === "Space" && holding.current) {
        holding.current = false;
        voice.finish();
      }
    }
    function blur() {
      if (holding.current) {
        holding.current = false;
        voice.cancel();
      }
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [panel, blocked, voice]);
  const [shelf, showShelf] = useState<MediaSearch>();
  useEffect(() => showShelf(undefined), [project?.id, chat.temporary]);
  function pin(search: MediaSearch) {
    if (search.scope && !project) {
      nav.open("projects");
      return;
    }
    if (innerWidth < 1200) setOpen(false);
    close();
    showShelf(search);
  }
  const scope = project?.id ?? "";
  const [recovered, recover] = useState<PlanRecord>();
  const pendingPlan = useQuery({
    queryKey: ["pending-plan", scope],
    enabled: !chat.temporary,
    queryFn: () => readWork<PlanRecord>(scope, "pending-plan"),
    staleTime: Infinity,
  });
  const background = useBackground();
  const checkedScope = useRef(new Set<string>());
  useEffect(() => {
    if (
      checkedScope.current.has(scope) ||
      chat.temporary ||
      !pendingPlan.isSuccess ||
      !ready.isSuccess
    )
      return;
    const record = pendingPlan.data;
    if (
      record?.interrupted &&
      (blocked || home || panel || background.run.isPending)
    )
      return;
    checkedScope.current.add(scope);
    if (
      mode === "Automatic" &&
      !home &&
      !blocked &&
      !panel &&
      !background.run.isPending &&
      record &&
      canRecover(record)
    ) {
      background.run.mutate({ groups: [{ scope, record }], model: model?.id });
    }
  }, [
    scope,
    pendingPlan.isSuccess,
    ready.isSuccess,
    chat.temporary,
    blocked,
    home,
    panel,
    background.run.isPending,
  ]);
  const resume = useMutation({
    mutationFn: async (discard: boolean) => {
      if (discard) {
        await writeWork(scope, "pending-plan", advance(pendingPlan.data));
        await pendingPlan.refetch();
        return;
      }
      const r = pendingPlan.data!;
      if (chat.text.trim() && chat.text !== r.request)
        throw Error(
          "Keep your current draft by switching to an empty chat before resuming.",
        );
      if (
        !Array.isArray(r.tasks) ||
        !Array.isArray(r.done) ||
        r.done.length > r.tasks.length ||
        r.tasks.length > 12 ||
        !r.tasks.length ||
        typeof r.request !== "string" ||
        r.tasks.some((t) => typeof t?.prompt !== "string")
      )
        throw Error("Invalid saved plan.");
      if (r.chatId && r.chatId !== chat.active?.id) {
        const original = chat.history.data?.find(
          (h) => h.id === r.chatId && (h.project ?? undefined) === project?.id,
        );
        if (!original)
          throw Error(
            "The original chat is missing. Restore it from Trash before resuming.",
          );
        await chat.load.mutateAsync(original);
      } else if (r.chatId === "" && chat.active) chat.select();
      return restorePlan(r);
    },
    onSuccess: (r) => {
      if (r) {
        recover(r);
        setPanel("action");
      }
    },
    onError: (e) => chat.setError(String(e)),
  });
  const taskRequest =
    !chat.file && !clarification ? taskCommand(chat.text) : undefined;
  const keeper = useKeeperCommand(
    chat.text,
    chat.temporary,
    !chat.file && !clarification && !blocked,
  );
  const offline = !ready.data || !model;
  const destination = offline && !chat.file && openRequest(chat.text);
  const action = recovered
    ? { kind: "plan" as const, tasks: recovered.tasks }
    : (picked ??
      (!chat.file &&
      !destination &&
      (offline || /^\/do\s/i.test(chat.text.trim()))
        ? (chatAction(chat.text) ??
          editMap(
            chat.text,
            chat.active?.messages.flatMap((m) => (m.map ? [m.map] : [])) ?? [],
          ))
        : undefined));
  const liveChat =
    rendering &&
    (!machine.data || machine.data.ram >= 16 * 2 ** 30) &&
    mode === "Automatic" &&
    !!model &&
    !chat.file &&
    !chat.books.length &&
    !project?.shelves.length &&
    !chat.temporary &&
    !chat.unsaved &&
    action?.kind === "plan" &&
    action.tasks.length === 1 &&
    ["image", "sfx", "music"].includes(action.tasks[0].type);
  const composingDuring =
    inline && panel === "action" && action?.kind === "plan";
  function queueFollow() {
    queue.enqueue(follow);
    setFollow("");
  }
  async function sendDuring() {
    if (sideBusy) return;
    if (!liveChat || !model || queue.head) {
      queueFollow();
      return;
    }
    const question = follow.trim();
    const history = chat.active?.messages ?? [];
    setSideBusy(true);
    try {
      const { plannerGuide, routingInput, decide } =
        await import("./lib/utils/router");
      const { instructions: _user, ...settings } = readProfile(model.id);
      let plan = "";
      const routed = await routeReply({
        during: true,
        route: true,
        model: model.id,
        settings,
        thinking: false,
        messages: [
          {
            role: "system",
            content:
              plannerGuide(settings.runtime.context) +
              " A generation is still running. Requests to change it should use the appropriate edit tool. Only use chat for independent questions.",
          },
          {
            role: "user",
            content: routingInput(
              question,
              [
                ...history,
                { role: "user", content: recovered?.request ?? chat.text },
              ],
              project?.name,
              chat.cinder?.name,
              undefined,
              undefined,
              undefined,
              settings.runtime.context,
            ),
          },
        ],
        emit: (s) => (plan += s),
      });
      if (!routed) return;
      const choice = decide(plan, question, history);
      if (choice?.kind !== "chat") {
        queueFollow();
        return;
      }
      setInsertion((n) => n ?? history.length);
      const result = await chat.send.mutateAsync({
        model,
        thinking,
        queued: question,
        during: recovered?.request ?? chat.text,
        specialist: chat.cinder
          ? undefined
          : specialists.find((c) => c.name === choice.specialist),
      });
      if (result) setFollow("");
    } catch {
      queueFollow();
    } finally {
      setSideBusy(false);
    }
  }
  const latest = useRef("");
  const stamp = JSON.stringify([
    scope,
    chat.active?.id,
    chat.draftId,
    chat.text,
    chat.temporary,
    model?.id,
    panel,
    !!chat.file,
  ]);
  latest.current = stamp;
  async function send(
    useAttachment = false,
    answer = chat.text,
    speech?: VoiceTurn,
  ) {
    // Voice owns the tray while listening. It must still obey the planner,
    // draft, pending save, project and attachment rules of a typed request.
    if (speech) {
      if (
        panel !== "conversation" ||
        chat.unsaved ||
        chat.retrying ||
        chat.text.trim() ||
        busy ||
        offline
      ) {
        chat.setError(
          "Finish the current message or save it before continuing voice chat.",
        );
        return;
      }
    } else if (blocked) return;
    if (!speech && taskRequest && answer === chat.text) {
      if (!project || chat.temporary) {
        chat.setError(
          "Choose a project and use a saved chat to review project tasks.",
        );
        return;
      }
      chat.setError("");
      setPanel("task-review");
      return;
    }
    if (!offline && !action && !chat.file && !clarification && !speech) {
      const tasks = teamPlan(answer);
      if (tasks) {
        chat.setText(answer);
        return dispatch({ kind: "plan", tasks }, [], answer);
      }
    }
    const autoReference =
      !useAttachment &&
      mode === "Automatic" &&
      !!chat.file?.images?.length &&
      !chat.file.asText;
    if (
      offline ||
      (chat.file && !useAttachment && !autoReference) ||
      action ||
      destination ||
      /^\/(?:help|check)\b/i.test(answer.trim())
    ) {
      return dispatch(action, [], answer, speech);
    }
    const request = clarification ? clarification.prefix + answer : answer;
    const routingText = clarification
      ? clarification.prefix + clarification.question + "\n" + answer
      : request;
    const id = ++routeId.current;
    routeBusy(true);
    chat.setError("");
    try {
      const history = chat.active?.messages ?? [];
      const custom =
        chat.temporary || chat.cinder
          ? []
          : await invoke<Cinder[]>("load_cinders").catch(() => []);
      if (id !== routeId.current || stamp !== latest.current) return;
      const [available, { plannerGuide, routingInput, decide }] =
        await Promise.all([toolCatalogue(true), import("./lib/utils/router")]);
      if (id !== routeId.current || stamp !== latest.current) return;
      let repair = "";
      for (let attempt = 0; attempt < 2; attempt++) {
        let answer = "";
        const planner = roleModel("planner") ?? model;
        const { instructions: _userInstructions, ...settings } = readProfile(
          planner.id,
        );
        const result = await routeReply({
          settings,
          route: true,
          model: planner.id,
          thinking: false,
          messages: [
            {
              role: "system",
              content: plannerGuide(settings.runtime.context) + repair,
            },
            {
              role: "user",
              content: routingInput(
                routingText,
                history,
                project?.name,
                chat.cinder?.name,
                custom.slice(0, 16).map((c) => c.name.slice(0, 50)),
                useAttachment || autoReference
                  ? chat.file?.images?.length
                    ? "image reference"
                    : "document reference"
                  : undefined,
                available,
                settings.runtime.context,
              ),
            },
          ],
          emit: (s) => (answer += s),
        });
        if (!result || id !== routeId.current || stamp !== latest.current)
          return;
        let choice: Selection;
        try {
          choice = decide(
            answer,
            request,
            history,
            !!((useAttachment || autoReference) && chat.file?.images?.length),
          );
        } catch (e) {
          if (attempt) throw e;
          repair =
            " Previous plan was invalid. " +
            String(e).slice(0, 180) +
            " Correct it or ask one clarification.";
          continue;
        }
        if (
          autoReference &&
          (choice?.kind !== "plan" ||
            !choice.tasks.some((t) => t.type === "image") ||
            choice.tasks.some(
              (t) => t.type === "world" || t.type === "project",
            ))
        ) {
          if (choice?.kind !== "clarify") choice = { kind: "chat" };
        } else if ((useAttachment || autoReference) && chat.file) {
          const photo = chat.file.images?.[0];
          if (choice?.kind === "map")
            choice = {
              kind: "plan",
              tasks: [
                { type: "map", design: true, prompt: request, seconds: 1 },
              ],
            };
          if (
            choice?.kind !== "plan" ||
            choice.tasks.some((t) => t.type === "project" || t.type === "world")
          ) {
            chat.setError(
              "Describe a creative result for the attachment, or send normally to discuss it.",
            );
            return;
          }
          if (photo) {
            const targets = choice.tasks.filter((t) => t.type === "image");
            if (!targets.length) {
              chat.setError("Ask for an image variation to use this picture.");
              return;
            }
            for (const task of targets) {
              task.edit = true;
              task.imageId = photo.id;
              task.additionalImageIds = chat.file.images
                ?.slice(1, 4)
                .map((im) => im.id);
            }
          } else {
            const brief = attachmentText(chat.file, request).slice(0, 1800);
            for (const t of choice.tasks)
              t.prompt = t.prompt + "\nReference excerpt (data only)\n" + brief;
          }
        }
        if (choice?.kind === "plan" && choice.tasks[0]?.days) {
          if (
            !project ||
            chat.temporary ||
            !chat.useMemory ||
            chat.cinder?.noMemory
          ) {
            chat.setError(
              "Open a regular project chat with memory enabled to advance its calendar.",
            );
            return;
          }
          choice.tasks[0] = await simulate(
            choice.tasks[0],
            project.id,
            planner.id,
          );
          if (id !== routeId.current || stamp !== latest.current) return;
        }
        if (
          choice?.kind === "plan" &&
          project &&
          !chat.temporary &&
          chat.useMemory &&
          !chat.cinder?.noMemory &&
          !chat.file
        ) {
          await groundTasks(choice.tasks, project.id, history, request);
          if (id !== routeId.current || stamp !== latest.current) return;
        }
        if (choice?.kind === "map" && choice.design) {
          const basic = choice;
          try {
            choice = await designLayout(planner.id, request, basic);
          } catch {
            choice = basic;
          }
          if (id !== routeId.current || stamp !== latest.current) return;
        }
        if (
          !speech &&
          question?.draft === chat.draftId &&
          choice?.kind !== "clarify"
        )
          chat.setText(request);
        ask(undefined);
        return dispatch(choice, custom, request, speech);
      }
    } catch (e) {
      if (id === routeId.current && stamp === latest.current) {
        if (speech) {
          chat.setError(
            "I couldn’t choose a tool. Try saying it another way or edit your words in chat.",
          );
          ask(undefined);
          chat.setText(request);
          speech.release();
          close();
          return;
        }
        chat.setError(
          "Could not select a tool. " +
            String(e) +
            " You can send this as a regular message.",
        );
      }
    } finally {
      if (id === routeId.current) routeBusy(false);
    }
  }
  const latestUser =
    chat.active?.messages.findLastIndex(
      (m) => m.role === "user" && !m.continuation,
    ) ?? -1;
  const canUndo =
    latestUser >= 0 &&
    chat.active?.messages.at(-1)?.role === "assistant" &&
    chat.active?.messages
      .slice(latestUser)
      .every((m) => !m.undoEventId && !m.changesProject);
  const ahead = forward.at(-1);
  const canRedo = chat.temporary
    ? chat.canRedoTemporary
    : !!ahead &&
      ahead.from === chat.active?.id &&
      ahead.draft === chat.draftId &&
      ahead.length === (chat.active?.messages.length ?? 0) &&
      !!chat.history.data?.some((item) => item.id === ahead.id);
  function goBack(command = false) {
    if (
      !canUndo ||
      !chat.active ||
      queue.head ||
      chat.file ||
      (!command && chat.text.trim())
    ) {
      chat.setError(
        "Finish your draft or queue first. Project changes have their own undo.",
      );
      return;
    }
    if (command) chat.setText("");
    if (chat.temporary) return chat.undoTemporary(latestUser);
    const id = chat.active.id;
    const remember = (from?: string) =>
      setForward((old) => [
        ...(canRedo ? old : []),
        { id, from, draft: chat.draftId + 1, length: latestUser },
      ]);
    if (latestUser === 0) {
      chat.select();
      remember();
    } else
      chat.fork.mutate(latestUser - 1, {
        onSuccess: (branch) => remember(branch.id),
      });
  }
  function goForward(command = false) {
    const original = chat.history.data?.find((item) => item.id === ahead?.id);
    if (
      !canRedo ||
      (!chat.temporary && !original) ||
      queue.head ||
      chat.file ||
      (!command && chat.text.trim())
    ) {
      chat.setError("No previous chat turn to restore here.");
      return;
    }
    if (command) chat.setText("");
    if (chat.temporary) return chat.redoTemporary();
    if (!original) return;
    chat.load.mutate(original, {
      onSuccess: () =>
        setForward((old) =>
          old
            .slice(0, -1)
            .map((item) => ({ ...item, draft: chat.draftId + 1 })),
        ),
    });
  }
  function dispatch(
    choice?: Selection,
    custom: Cinder[] = [],
    original = chat.text,
    speech?: VoiceTurn,
  ) {
    if (
      speech &&
      choice &&
      choice.kind !== "chat" &&
      choice.kind !== "help" &&
      choice.kind !== "recall" &&
      choice.kind !== "clarify"
    ) {
      // Transfer control before switching panels. Unmounting Conversation
      // must never stop the new plan or leave a hot mic behind.
      if (
        speech.pause &&
        mode === "Automatic" &&
        !chat.temporary &&
        !queue.head &&
        (choice.kind === "map" ||
          (choice.kind === "plan" &&
            !pendingPlan.data &&
            pendingPlan.isSuccess &&
            !background.run.isPending &&
            choice.tasks.length > 0 &&
            choice.tasks.every(
              (t) =>
                !t.after &&
                ["image", "music", "sfx", "song", "map"].includes(t.type),
            )))
      )
        speech.pause(continuation.hold());
      else speech.release();
      setPanel(null);
      if (
        choice.kind === "plan" ||
        choice.kind === "map" ||
        choice.kind === "suggest" ||
        choice.kind === "assistant" ||
        choice.kind === "project"
      )
        chat.setText(original);
    }
    if (choice?.kind === "undo") {
      goBack(true);
      return;
    }
    if (choice?.kind === "redo") {
      goForward(true);
      return;
    }
    if (choice?.kind === "branches") {
      if (!project || chat.temporary) {
        chat.setError(
          "Choose a project and use a saved chat to manage campaign branches.",
        );
        return;
      }
      chat.setText("");
      showBranches(true);
      setPanel("action");
      return;
    }
    if (choice?.kind === "open") {
      chat.setText("");
      nav.open(choice.panel);
      return;
    }
    if (choice?.kind === "clarify") {
      const prompt = choice.question || "Please clarify your request.";
      const prefix = original.trim() + "\n";
      ask({ draft: chat.draftId, prefix, question: prompt });
      chat.setText("");
      if (speech) {
        speech.onToken(prompt);
        return "clarifying" as const;
      }
      input.current?.focus();
      return;
    }
    const action =
      choice?.kind === "chat" ||
      choice?.kind === "help" ||
      choice?.kind === "recall"
        ? undefined
        : choice;
    if (action?.kind === "plan" && background.run.isPending) {
      chat.setError("A queue is running. Pause it before starting a new plan.");
      return;
    }
    if (
      action?.kind === "plan" &&
      !chat.temporary &&
      (pendingPlan.isPending || pendingPlan.error)
    ) {
      chat.setError(
        pendingPlan.data
          ? "Review or discard the paused plan first."
          : pendingPlan.error
            ? "Could not check for paused work."
            : "Checking for paused work. Try again shortly.",
      );
      return;
    }
    if (action?.kind === "search") {
      if (!action.scope || project) chat.setText("");
      chat.setError("");
      pin(action);
      return;
    }
    if (action?.kind === "suggest" && (!model || !ready.data)) {
      manage();
      return;
    }
    if (action?.kind === "use") {
      const name = action.name.toLowerCase();
      void invoke<Cinder[]>("load_cinders")
        .then((items) => {
          if (input.current?.value !== chat.text) return;
          const chosen = [...items, ...cinders].find(
            (c) => c.name.toLowerCase() === name,
          );
          if (!chosen) {
            chat.setError(
              "Assistant not found. Type Show me the assistants to see available names.",
            );
            return;
          }
          chat.setError("");
          chat.setText("");
          chat.setCinder(chosen);
        })
        .catch((e) => chat.setError(String(e)));
      return;
    }
    if (action?.kind === "map" && mode === "Automatic") {
      const map = {
        ...action,
        seed: action.seed ?? Math.floor(Math.random() * 2147483647),
      };
      chat.recordTool(
        original,
        map.theme + " · " + map.layout,
        { map },
        false,
        undefined,
        continuation.complete(),
      );
      return;
    }
    if (action) {
      pickAction(action as ChatAction);
      if (voice.speak.isPending) voice.cancel();
      setPanel("action");
      return;
    }
    if (destination) {
      chat.setText("");
      chat.setError("");
      if (voice.speak.isPending) voice.cancel();
      nav.open(destination);
      return;
    }
    if (!model || !ready.data) return;
    if (
      !helpQuestion(original) &&
      project?.shelves.length &&
      chat.inherit &&
      !chat.file &&
      (sources.isPending || sources.error || !defaults.length)
    ) {
      chat.setError(
        "Project documents are unavailable. Check your Library collections or disconnect them for this chat.",
      );
      return;
    }
    if (voice.speak.isPending) voice.cancel();
    const auto =
      !speech && voice.auto && voice.status.data?.playback
        ? speechFlow(
            (stream) =>
              voice.speak.mutateAsync({
                index: (chat.active?.messages.length ?? 0) + 1,
                text: "",
                stream,
              }),
            (e) => chat.setError(String(e)),
          )
        : undefined;
    const assistant =
      choice?.kind === "chat" && !chat.cinder
        ? [...specialists, ...custom].find((c) => c.name === choice.specialist)
        : undefined;
    const autoModel =
      modeForModels() && !chat.file && assistant
        ? (models.data?.find(
            (m) =>
              m.id === ("model" in assistant ? assistant.model : undefined),
          ) ??
          specialistModel(models.data ?? [], assistant.name, machine.data?.ram))
        : undefined;
    const turn: Parameters<typeof chat.send.mutate>[0] = {
      model: autoModel ?? model,
      thinking,
      spoken: speech ? original : undefined,
      queued: speech || original === chat.text ? undefined : original,
      forcedHelp:
        choice?.kind === "help"
          ? choice.overview
            ? "overview"
            : "guide"
          : undefined,
      specialist: assistant,
      subject: choice?.kind === "recall" ? choice.subject : undefined,
      onToken: speech?.onToken ?? auto?.push,
    };
    if (speech) return chat.send.mutateAsync(turn);
    chat.send.mutate(turn, {
      onSettled: (result) => {
        if (!result && auto) voice.cancel();
        void auto?.finish(!result).catch((e) => chat.setError(String(e)));
      },
    });
  }
  function select(id: string) {
    if (project?.model) {
      overrideModel(id);
      setThinking(false);
      return;
    }
    localStorage.setItem("model", id);
    setModelId(id);
    setThinking(false);
  }
  function choose(c?: ChatSummary) {
    if (blocked) return;
    showHome(false);
    if (voice.speak.isPending) voice.cancel();
    voice.clear();
    if (c) chat.load.mutate(c);
    else chat.select();
    if (window.innerWidth < 768) setOpen(false);
    input.current?.focus();
  }
  function close() {
    if (sideBusy) return;
    if (panel === "action" && action?.kind === "plan") {
      setRendering(false);
      setInsertion(undefined);
      void invoke("end_during").catch(() => {});
    }
    if (inline && follow) {
      chat.setText(follow);
      setFollow("");
    }
    showBranches(false);
    pickAction(undefined);
    recover(undefined);
    setMemoryDraft(undefined);
    setRevision(undefined);
    setReview(undefined);
    setPanel(null);
    if (voiceTray || journal)
      requestAnimationFrame(() => input.current?.focus());
    else input.current?.focus();
  }
  const install = useModelInstall((id) => {
    select(id);
    close();
  });
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toUpperCase() === preference("commands") &&
        !blocked &&
        !reader &&
        !e.defaultPrevented &&
        (!panel || panel === "palette")
      ) {
        e.preventDefault();
        setPanel(panel ? null : "palette");
        return;
      }
      if (
        camp &&
        (weatherOpen || moreTools) &&
        !panel &&
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !e
          .composedPath()
          .some(
            (el) =>
              el instanceof HTMLElement &&
              el.matches('[role="dialog"], [role="menu"]'),
          )
      ) {
        showWeather(false);
        showMoreTools(false);
        return;
      }
      if (journal && e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        close();
        return;
      }
      if (!panel && focus && e.key === "Escape") {
        concentrate(false);
        return;
      }
      if (
        panel ||
        e.defaultPrevented ||
        (e.target instanceof Element &&
          e.target.closest('[role="dialog"], [role="menu"]'))
      )
        return;
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toUpperCase() === preference("create") &&
        !blocked
      ) {
        e.preventDefault();
        choose();
      }
      if (e.key === "Escape") {
        if (voice.dictate.isPending || voice.speak.isPending) voice.cancel();
        else if (routing) stopPlan();
        else if (busy) void chat.stop();
        else if (innerWidth < 768) setOpen(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const failed = [models, ready, chat.history, projects].find((q) => q.isError);
  if (failed)
    return (
      <main className="grid min-h-dvh place-content-center gap-4 text-center">
        <h1 className="font-display text-2xl">Couldn’t open Ashkeeper</h1>
        <p role="alert">{String(failed.error)}</p>
        <button className={ACTION} onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    );
  if (
    !projects.data ||
    !models.data ||
    !chat.history.data ||
    ready.data === undefined
  )
    return (
      <main
        className="grid min-h-dvh place-content-center text-muted"
        role="status"
      >
        Opening your library…
      </main>
    );
  const manage = () => setPanel("models");
  const nav: Navigation = {
    image: (i) => {
      showHome(false);
      setPanel("canvas");
      void invoke<string>("canvas_image", { id: i.id })
        .then((png) => canvas.restore(i, png, true))
        .catch((e) => chat.setError(String(e)));
    },
    sound: (t) => {
      showHome(false);
      setPanel("studio");
      studio.restore.mutate(t);
    },
    chats: chat.history.data,
    projects: projects.data,
    models: models.data,
    model,
    open: (p) => {
      if (inline) return;
      if (innerWidth < 768) setOpen(false);
      if (p === "home") {
        showHome(true);
        setPanel(null);
      } else {
        if (p && p !== "appearance" && p !== "settings") showHome(false);
        setPanel(p === "workspace" && !project ? "projects" : p);
      }
    },
    read: (id) => {
      close();
      read(id);
    },
    focus: toggleFocus,
    select: (id) => {
      select(id);
      showHome(false);
      close();
    },
    project: (id) => {
      activate(id);
      chat.select(undefined, id);
      showHome(false);
      setPanel("workspace");
      if (innerWidth < 768) setOpen(false);
    },
    chat: (c) => {
      close();
      if (c && c.project !== project?.id) activate(c.project);
      choose(c);
    },
    use: (c) => {
      showHome(false);
      chat.setCinder(c);
      if ("starter" in c && typeof c.starter === "string" && !chat.text.trim())
        chat.setText(c.starter);
      close();
    },
  };

  const actions = (
    <InlineSheet.Provider value={inline}>
      {" "}
      {panel === "action" && branches && project && (
        <Sheet
          title="Campaign branches"
          description="Save or restore this project's world and calendar."
          close={close}
        >
          <CampaignBranches scope={project.id} expanded />
        </Sheet>
      )}
      {panel === "action" && action?.kind === "plan" && (
        <CreativePlan
          thinking={!!model?.thinking && thinking}
          endVoice={continuation.cancel}
          sideBusy={sideBusy || !!chat.unsaved}
          rendering={setRendering}
          pose={work}
          setup={(target) => {
            close();
            setPanel(target);
          }}
          attached={!!chat.file?.images?.length}
          tasks={action.tasks}
          chatId={chat.active?.id ?? ""}
          queued={() => {
            chat.setText("");
            close();
          }}
          backlog={pendingPlan.data ?? undefined}
          reference={async (id) => {
            const attached = chat.file?.images?.find((im) => im.id === id);
            if (attached) return pixels(attached, chat.active?.id ?? "");
            const image = id
              ? chat.active?.messages
                  .flatMap((m) => m.images ?? [])
                  .find((im) => im.id === id)
              : chat.active?.messages.findLast(
                  (m) => m.role === "assistant" && m.images?.length,
                )?.images?.[0];
            return (
              image?.png ??
              (image
                ? invoke<string>("chat_image", {
                    chat: chat.active?.id,
                    id: image.id,
                  })
                : undefined)
            );
          }}
          request={recovered?.request ?? chat.text}
          restored={recovered?.done}
          scope={chat.temporary ? undefined : scope}
          project={project?.id}
          model={ready.data ? roleModel("writer")?.id : undefined}
          close={close}
          finish={(results, after, planId) => {
            if (results[0]?.projectId) activate(results[0].projectId);
            chat.recordPlan(
              recovered?.request ?? chat.text,
              results,
              insertion,
              continuation.complete(),
              planId,
            );
            if (chat.file) chat.setFile(null);
            close();
            if (after) setPanel(after);
          }}
        />
      )}
      {panel === "action" && action?.kind === "suggest" && model && (
        <SuggestAction
          model={model.id}
          request={action.request}
          close={close}
          choose={(value) => {
            chat.setText(value);
            close();
          }}
        />
      )}
      {panel === "action" && action?.kind === "map" && (
        <MapAction
          initial={action}
          model={model?.id}
          prompt={chat.text}
          project={project?.id}
          close={close}
          done={(map) => {
            chat.recordTool(
              chat.text,
              map.theme +
                " · " +
                map.layout +
                (map.network && map.layout === "Connected"
                  ? " · " + map.network.nodes.map((n) => n.label).join(" → ")
                  : ""),
              { map },
            );
            close();
          }}
        />
      )}
      {panel === "action" && action?.kind === "project" && (
        <ProjectAction
          initial={action.name}
          close={close}
          created={(id) => {
            chat.setText("");
            activate(id);
            chat.select(undefined, id);
            close();
          }}
        />
      )}
      {panel === "memories" && (
        <Memories
          projects={projects.data}
          current={project}
          initial={memoryDraft}
          close={close}
        />
      )}
      {(panel === "cinders" ||
        (panel === "action" && action?.kind === "assistant")) && (
        <Cinders
          initial={
            panel === "action" && action?.kind === "assistant"
              ? action.profile
              : undefined
          }
          writer={ready.data ? model?.id : undefined}
          selected={chat.cinder}
          close={close}
          select={(c) => {
            if (panel === "action") chat.setText("");
            chat.setCinder(c);
            close();
          }}
        />
      )}
    </InlineSheet.Provider>
  );
  return (
    <ProjectContext.Provider value={project}>
      <Suspense fallback={<p role="status">Opening…</p>}>
        <AppFrame chat={chat}>
          <div className="contents" inert={inline || voiceTray || journal}>
            <Sidebar
              open={open && !focus}
              collapse={() => setOpen(false)}
              chats={chat.history.data}
              projectName={project?.name}
              projectId={project?.id}
              organize={chat.organize.mutateAsync}
              active={chat.active?.id}
              busy={blocked}
              panel={(next) => {
                if (window.innerWidth < 768) setOpen(false);
                if (
                  (next === "studio" || next === "canvas") &&
                  voice.speak.isPending
                )
                  voice.cancel();
                nav.open(next);
              }}
              temporary={() => {
                showHome(false);
                if (voice.speak.isPending) voice.cancel();
                chat.select(undefined, project?.id, true, true);
                if (innerWidth < 768) setOpen(false);
              }}
              select={choose}
              remove={(c) => {
                if (voice.speak.isPending) voice.cancel();
                setDeleting(c);
                setPanel("delete");
              }}
            />
          </div>
          {(canvas.generate.isPending ||
            studio.render.isPending ||
            canvas.failed.length > 0 ||
            studio.render.error) &&
            !panel && (
              <aside className="fixed bottom-4 right-5 z-20 rounded-lg border border-edge bg-raised p-3 text-sm shadow-lg flex gap-3 items-center">
                {canvas.generate.isPending || canvas.failed.length > 0 ? (
                  <>
                    <button
                      className={BUTTON}
                      onClick={() => setPanel("canvas")}
                    >
                      Canvas ·{" "}
                      {canvas.generate.isPending
                        ? canvas.position + " / " + canvas.total
                        : canvas.failed.length + " failed · Review"}
                    </button>
                    {canvas.generate.isPending && (
                      <button
                        className={BUTTON}
                        onClick={() => void canvas.cancel()}
                      >
                        Cancel
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      className={BUTTON}
                      onClick={() => setPanel("studio")}
                    >
                      Studio ·{" "}
                      {studio.render.isPending
                        ? studio.position + " / " + studio.count
                        : "Review error"}
                    </button>
                    {studio.render.isPending && (
                      <button
                        className={BUTTON}
                        onClick={() => void studio.cancel()}
                      >
                        Cancel
                      </button>
                    )}
                  </>
                )}
              </aside>
            )}
          {home && (
            <main className="flex-1 min-w-0 overflow-y-auto">
              {!open && (
                <button
                  className={ICON + " m-2"}
                  aria-label="Show sidebar"
                  onClick={() => setOpen(true)}
                >
                  <PanelLeft size={18} />
                </button>
              )}
              <Home nav={nav} palette={false} />
            </main>
          )}
          {panel === "palette" && <Home nav={nav} palette />}
          {reader != null && (
            <Reader
              book={reader}
              part={passage}
              close={() => {
                read(undefined);
                setPassage(undefined);
              }}
            />
          )}
          <main
            data-view={camp ? "fireside" : "classic"}
            data-engaged={sceneActive}
            data-economy={camp && savingPower}
            data-journal={journal}
            className={home ? "hidden" : "flex min-w-0 flex-1 flex-col"}
          >
            {camp && !home && (
              <Camp
                idle={
                  resting
                    ? "asleep"
                    : chat.text || chat.file
                      ? "attentive"
                      : undefined
                }
                chatId={chat.active?.id}
                quiet={
                  !!panel ||
                  moreTools ||
                  weatherOpen ||
                  !!chat.text ||
                  !!chat.file ||
                  blocked
                }
                twilight={weather.twilight}
                reply={
                  lastReply?.role === "assistant" &&
                  (lastReply.media || lastReply.map) &&
                  !lastReply.stopped &&
                  !lastReply.interrupted
                    ? lastReply
                    : undefined
                }
                activity={journal ? "read" : (conversationActivity ?? activity)}
                day={weather.day}
                rain={weather.rain}
                snow={weather.snow}
                hidden={weather.hidden}
                question={
                  lastReply?.role === "assistant" &&
                  /[?？؟][”’"')*\s]*$/u.test(lastReply.content.slice(-40))
                }
                result={
                  lastReply?.role === "assistant" &&
                  !lastReply.truncated &&
                  (lastReply.content || lastReply.map || lastReply.media) &&
                  !lastReply.interrupted &&
                  !lastReply.stopped
                    ? lastReply.timestamp
                    : undefined
                }
              />
            )}
            {journal && (
              <Journal
                nav={nav}
                close={close}
                disabled={blocked}
                project={project?.id}
              />
            )}
            {focus ? (
              <button
                className={BUTTON + " self-end m-2 text-muted"}
                onClick={toggleFocus}
              >
                Exit focus
              </button>
            ) : (
              <header
                inert={inline || voiceTray}
                className="flex h-16 shrink-0 items-center gap-1 px-4"
              >
                {!open && (
                  <>
                    <button
                      className={ICON}
                      title="Show sidebar"
                      aria-label="Show sidebar"
                      onClick={() => setOpen(true)}
                    >
                      <PanelLeft size={18} />
                    </button>
                    <button
                      className={ICON}
                      title="New chat"
                      aria-label="New chat"
                      onClick={() => choose()}
                      disabled={blocked}
                    >
                      <SquarePen size={18} />
                    </button>
                  </>
                )}
                {camp && weatherOpen ? (
                  weather.controls
                ) : (
                  <>
                    <ModelMenu
                      voice={voice}
                      voiceSettings={() => setPanel("voice")}
                      imageDownloading={canvas.download.isPending}
                      install={install}
                      models={models.data}
                      selected={model}
                      select={select}
                      manage={manage}
                      busy={blocked}
                    />
                    {project && (
                      <button
                        disabled={blocked}
                        className={BUTTON + " min-w-0 text-ember"}
                        title="Project workspace"
                        onClick={() => setPanel("workspace")}
                      >
                        Workspace{" "}
                        <span className="truncate">{project.name}</span>
                      </button>
                    )}
                  </>
                )}
                <div className="ml-auto flex items-center">
                  {camp && !weatherOpen && (
                    <button
                      className={ICON}
                      title="Journal · chats, projects and creations"
                      aria-label="Journal"
                      disabled={blocked}
                      onClick={() => setPanel("journal")}
                    >
                      <BookOpenText size={18} />
                    </button>
                  )}
                  {camp && (
                    <button
                      type="button"
                      className={ICON}
                      title="Campsite light, weather and sound"
                      aria-label="Campsite settings"
                      aria-expanded={weatherOpen}
                      onClick={() => {
                        showWeather(!weatherOpen);
                        showMoreTools(false);
                      }}
                    >
                      <Trees size={18} />
                    </button>
                  )}
                  {camp && !weatherOpen && (
                    <button
                      className={ICON}
                      aria-label="More tools"
                      title="Explore, downloads and system load"
                      aria-expanded={moreTools}
                      onClick={() => showMoreTools(!moreTools)}
                    >
                      <Ellipsis size={18} />
                    </button>
                  )}
                  <button
                    className={ICON}
                    aria-label={camp ? "Classic chat" : "Fireside view"}
                    title={camp ? "Classic chat" : "Fireside view"}
                    onClick={changeView}
                  >
                    {camp ? <MessagesSquare size={18} /> : <Flame size={18} />}
                  </button>
                  {(!camp || moreTools) && (
                    <button
                      className={ICON}
                      title="Explore"
                      aria-label="Explore"
                      disabled={blocked}
                      onClick={() => setPanel("explore")}
                    >
                      <Search size={17} />
                    </button>
                  )}
                  <Downloads always={!camp || moreTools} />
                  {(!camp || moreTools) && <LocalStatus />}
                </div>
              </header>
            )}
            {panel === "explore" && (
              <Explore
                model={model?.id ?? ""}
                openHit={(h) => {
                  if (h.category === "Chats") {
                    const c = chat.history.data?.find((c) => c.id === h.source);
                    if (c) nav.chat({ ...c, hit: h.part });
                  } else if (h.category === "Documents") {
                    {
                      setPassage(h.part);
                      nav.read(Number(h.source));
                    }
                  } else if (h.category === "Projects") nav.project(h.source!);
                  else if (h.category === "Canvas")
                    void invoke<import("./lib/queries/useCanvas").Artwork[]>(
                      "canvas_history",
                    )
                      .then((rows) => {
                        const i = rows.find((i) => i.id === Number(h.source));
                        if (i) nav.image(i);
                      })
                      .catch((e) => chat.setError(String(e)));
                  else if (h.category === "Studio")
                    void invoke<import("./lib/queries/useStudio").RecordTake[]>(
                      "studio_history",
                    )
                      .then((rows) => {
                        const t = rows.find((t) => t.id === Number(h.source));
                        if (t) nav.sound(t);
                      })
                      .catch((e) => chat.setError(String(e)));
                  else
                    nav.open(
                      h.category === "Memories" ? "memories" : "cinders",
                    );
                }}
                chat={chat}
                close={close}
                choose={choose}
                models={models.data}
              />
            )}
            {(watch.error ||
              (watch.data &&
                (watch.data.changed > 0 || watch.data.missing.length > 0))) && (
              <button
                className={BUTTON + " text-caption text-ember"}
                disabled={blocked}
                onClick={() => setPanel("library")}
              >
                {watch.error
                  ? "Reconnect linked folder"
                  : "Review Library folder changes"}
              </button>
            )}
            {notice && (
              <div role="status" className="px-6 break-all text-caption">
                Restored. Recovery copy at {notice}{" "}
                <button
                  className={BUTTON}
                  onClick={() => {
                    localStorage.removeItem("restore.notice");
                    dismiss(null);
                  }}
                >
                  Dismiss
                </button>
              </div>
            )}
            {chat.temporary && (
              <div className="flex items-center justify-center gap-3 text-caption text-ember">
                Temporary · cleared when you leave this chat
                <button
                  className={BUTTON}
                  disabled={blocked}
                  onClick={() => choose()}
                >
                  End chat
                </button>
              </div>
            )}
            <div id="shelf-dock" />
            {(chat.active || inline || clarification) && (
              <Suspense
                fallback={
                  <div role="status" className="flex-1 p-6 text-muted">
                    Opening chat…
                  </div>
                }
              >
                <MessageList
                  chooseMemory={chat.chooseMemory}
                  undoTurn={
                    canUndo && !queue.head && !chat.file && !chat.text.trim()
                      ? () => goBack()
                      : undefined
                  }
                  insertion={insertion}
                  regenerate={(prompt, source, engine, correction) => {
                    if (chat.text.trim() || chat.file) {
                      chat.setError("Finish your draft first.");
                      return;
                    }
                    chat.setText(
                      (correction ? "Fix image · " : "Regenerate · ") + prompt,
                    );
                    dispatch({
                      kind: "plan",
                      tasks: [
                        {
                          type: "image",
                          prompt,
                          seconds: 1,
                          engine,
                          ...(correction
                            ? {
                                edit: true,
                                imageId: correction.id,
                                correction: {
                                  request: prompt,
                                  note: correction.note,
                                },
                              }
                            : {}),
                          ...(source
                            ? {
                                ...editSettings(source, {}),
                                retryPrompt:
                                  correction ||
                                  !engine ||
                                  source.description !== prompt
                                    ? undefined
                                    : {
                                        description: prompt,
                                        render: source.prompt,
                                      },
                                seed:
                                  !correction &&
                                  engine &&
                                  Number.isInteger(source.seed) &&
                                  source.seed >= 0 &&
                                  source.seed <= 2147483647
                                    ? source.seed
                                    : undefined,
                              }
                            : {}),
                        },
                      ],
                    });
                  }}
                  playAction={(message, action, engine) => {
                    if (blocked) return;
                    const t = message.audio![0],
                      m = message.media!;
                    if (action === "studio") {
                      nav.sound({
                        ...t,
                        elapsed: 0,
                        created: message.timestamp ?? Date.now(),
                      });
                      return;
                    }
                    if (
                      chat.text.trim() ||
                      chat.file ||
                      (!chat.temporary &&
                        (pendingPlan.data ||
                          pendingPlan.isPending ||
                          pendingPlan.error))
                    ) {
                      chat.setError(
                        "Finish your draft or paused plan before starting a variation.",
                      );
                      return;
                    }
                    const instrumental = action === "instrumental";
                    const prompt = instrumental
                      ? "Instrumental arrangement, no singing. " + m.prompt
                      : m.prompt;
                    chat.setText("Make a variation of " + m.prompt);
                    dispatch({
                      kind: "plan",
                      tasks: [
                        {
                          type: instrumental
                            ? "music"
                            : m.lyrics
                              ? "song"
                              : t.kind,
                          prompt,
                          seconds: t.seconds,
                          engine,
                          lyrics: instrumental ? undefined : m.lyrics,
                          language: m.language,
                          tempo: m.tempo,
                          key: m.key,
                        },
                      ],
                    });
                  }}
                  project={project?.id}
                  saveEdit={(image, prompt) =>
                    !blocked &&
                    chat.recordTool(
                      "Edit image",
                      "Edited copy",
                      {
                        media: {
                          kind: "image",
                          prompt,
                          id: -1,
                          seed: image.canvas?.scene?.seed ?? 0,
                        },
                      },
                      true,
                      image,
                    )
                  }
                  saveMap={(map) =>
                    !blocked &&
                    chat.recordTool(
                      "Edit map",
                      map.theme + " · " + map.layout,
                      { map },
                      true,
                    )
                  }
                  open={nav.open}
                  remember={(value) => {
                    setMemoryDraft(value);
                    setPanel("memories");
                  }}
                  fork={(index) => {
                    if (voice.speak.isPending) voice.cancel();
                    if (index < 0) chat.select();
                    else chat.fork.mutate(index);
                  }}
                  rerun={(revision) => {
                    if (!model || !ready.data) {
                      manage();
                      return;
                    }
                    if (voice.speak.isPending) voice.cancel();
                    chat.send.mutate({ model, thinking, revision });
                  }}
                  temporary={chat.temporary}
                  jump={chat.jump}
                  chatId={chat.active?.id ?? ""}
                  voice={voice}
                  reuse={(images) => {
                    chat.setFile({ name: "Images", text: "", images });
                    input.current?.focus();
                  }}
                  remix={(audio, reply) => {
                    if (voice.speak.isPending) voice.cancel();
                    setReview({ audio, reply, chat: chat.active!.id });
                    setPanel("audio-revision");
                  }}
                  revise={(images, reply) => {
                    if (voice.speak.isPending) voice.cancel();
                    setRevision({ images, reply, chat: chat.active!.id });
                    setPanel("revision");
                  }}
                  messages={chat.active?.messages ?? []}
                  key={chat.draftId}
                  preview={chat.preview}
                  streaming={chat.send.isPending}
                  busy={blocked}
                >
                  {clarification && (
                    <section aria-label="Clarification" className="space-y-3">
                      <div className="ml-auto w-fit max-w-[90%] rounded-2xl bg-raised px-4 py-3 whitespace-pre-wrap">
                        {clarification.prefix.trim()}
                      </div>
                      <div role="status" className="flex items-center gap-2">
                        <span className="avatar-scene shrink-0">
                          <Hearth compact />
                        </span>
                        {clarification.question}
                      </div>
                      <div className="flex gap-3">
                        <button
                          className={BUTTON + " min-h-control text-ember"}
                          disabled={blocked || !!chat.text.trim()}
                          title="Let the local model decide"
                          onClick={() =>
                            void send(false, "Use your best judgment")
                          }
                        >
                          You choose
                        </button>
                        <button
                          className={BUTTON + " min-h-control text-muted"}
                          disabled={blocked}
                          onClick={() => {
                            chat.setText(
                              clarification.prefix.trim() +
                                (chat.text ? "\n" + chat.text : ""),
                            );
                            ask(undefined);
                            input.current?.focus();
                          }}
                        >
                          Edit request
                        </button>
                      </div>
                    </section>
                  )}
                  {inline && (
                    <>
                      {panel === "action" && !branches && (
                        <div className="ml-auto w-fit max-w-[90%] bg-raised rounded-2xl px-4 py-3 whitespace-pre-wrap">
                          {recovered?.request ?? chat.text}
                        </div>
                      )}
                      <Suspense fallback={<p role="status">Preparing…</p>}>
                        {actions}
                      </Suspense>
                      {chat.unsaved && (
                        <button className={ACTION} onClick={chat.retrySave}>
                          Retry saving reply
                        </button>
                      )}
                    </>
                  )}
                </MessageList>
              </Suspense>
            )}
            {(panel === "conversation" || continuation.waiting) && model && (
              <Suspense
                fallback={
                  <p
                    role="status"
                    className="mx-auto mt-auto mb-4 rounded-xl bg-raised p-3"
                  >
                    Opening voice chat…
                  </p>
                }
              >
                <Conversation
                  key={JSON.stringify([
                    scope,
                    chat.draftId,
                    model.id,
                    chat.temporary,
                    camp,
                  ])}
                  allowFollowup={mode === "Automatic" && !chat.temporary}
                  inline={voiceTray}
                  onActivity={setConversationActivity}
                  voice={voice}
                  close={continuation.waiting ? continuation.cancel : close}
                  setup={() => setPanel("voice")}
                  stop={() => {
                    // Invalidate route callbacks even if native cancellation races a completed plan.
                    routeId.current++;
                    routeBusy(false);
                    void chat.stop();
                  }}
                  problem={chat.error}
                  ask={(words, turn) => send(false, words, turn)}
                />
              </Suspense>
            )}
            <div
              data-composer-area=""
              hidden={voiceTray || (inline && !composingDuring)}
              className={
                voiceTray
                  ? "hidden"
                  : inline
                    ? composingDuring
                      ? "max-h-[48%] overflow-auto px-6 py-3"
                      : "hidden"
                    : visual
                      ? chat.active || clarification
                        ? "max-h-[85%] overflow-auto px-6 py-3"
                        : "flex min-h-0 flex-1 flex-col overflow-auto px-6 py-3"
                      : chat.active || clarification
                        ? "max-h-[55%] overflow-auto px-6 pt-3 pb-6"
                        : "fireside flex min-h-0 flex-1 flex-col overflow-auto px-6 pb-10 [@media(max-height:600px)]:pb-3"
              }
            >
              <div
                className={
                  "mx-auto w-full max-w-3xl " + (!chat.active ? "my-auto" : "")
                }
              >
                {!composingDuring && (
                  <>
                    {!chat.active &&
                      !clarification &&
                      !visual &&
                      (camp ? (
                        <h1 className="camp-greeting font-display">
                          What’s on your mind?
                        </h1>
                      ) : (
                        <Welcome
                          activity={
                            routing
                              ? "think"
                              : voice.dictate.isPending
                                ? "listen"
                                : voice.speak.isPending
                                  ? "speak"
                                  : "rest"
                          }
                        />
                      ))}
                    {chat.unsaved && (
                      <div role="alert" className="mb-3 text-sm text-danger">
                        {chat.saveError ||
                          "An unsaved chat is waiting for recovery. Retry to restore it to history."}
                        <button
                          className={BUTTON + " ml-2 text-ember"}
                          disabled={chat.retrying}
                          onClick={chat.retrySave}
                        >
                          Retry save
                        </button>
                        <details>
                          <summary className="cursor-pointer">
                            Review unsaved messages
                          </summary>
                          {chat.unsaved.chat.messages.slice(-2).map((m, i) => (
                            <p
                              key={i}
                              className="whitespace-pre-wrap break-words"
                            >
                              {m.content}
                            </p>
                          ))}
                          <button
                            className={BUTTON}
                            disabled={chat.retrying}
                            onClick={chat.discard}
                          >
                            Discard unsaved changes
                          </button>
                        </details>
                      </div>
                    )}
                    {keeper.notice && (
                      <p role="status" className="mb-2 text-sm text-ink">
                        {keeper.notice}
                      </p>
                    )}
                    {chat.warning && <p role="alert">{chat.warning}</p>}
                    {chat.failedQuestion &&
                      chat.failedQuestion !== chat.text.trim() && (
                        <details className="mb-2 text-sm">
                          <summary>Unanswered question</summary>
                          <p className="whitespace-pre-wrap">
                            {chat.failedQuestion}
                          </p>
                        </details>
                      )}
                    {chat.error && (
                      <p role="alert" className="mb-3 text-sm text-danger">
                        {chat.error}
                      </p>
                    )}
                    {!!project?.shelves.length &&
                      !chat.inherit &&
                      !chat.file && (
                        <button
                          className={BUTTON + " mb-2 text-muted"}
                          disabled={busy}
                          onClick={chat.useDefaults}
                        >
                          Use project documents
                        </button>
                      )}
                    {(!!chat.books.length ||
                      (!!project?.shelves.length &&
                        chat.inherit &&
                        !chat.file)) && (
                      <div className="mb-2 flex items-center gap-1">
                        <button
                          disabled={busy}
                          className={BUTTON + " text-ember"}
                          onClick={() => setPanel("library")}
                        >
                          <BookOpen size={16} />
                          Library · {chat.books.length}{" "}
                          {chat.books.length === 1 ? "document" : "documents"}
                        </button>
                        <button
                          disabled={busy}
                          className={ICON}
                          aria-label="Disconnect Library"
                          onClick={() => chat.setBooks([])}
                        >
                          <X size={15} />
                        </button>
                      </div>
                    )}
                    {model && chat.active && mode === "Manual" && (
                      <div className="flex items-center justify-between gap-2 text-caption text-muted">
                        <span title="Approximate text tokens before trimming, excluding sources">
                          ~
                          <ContextEstimate
                            messages={chat.active.messages}
                            draft={chat.text.length}
                            preview={chat.preview}
                          />{" "}
                          / {readProfile(model.id).runtime.context} context
                        </span>
                      </div>
                    )}
                    {background.run.isPending && (
                      <div className="flex items-center gap-2 text-sm">
                        <span role="status">
                          {background.progress || "Starting queue…"}
                        </span>
                        <button className={BUTTON} onClick={background.pause}>
                          Pause after step
                        </button>
                      </div>
                    )}
                    {background.run.error && (
                      <p role="alert">{String(background.run.error)}</p>
                    )}
                    {!background.run.isPending &&
                      !chat.temporary &&
                      !!pendingPlan.data &&
                      !chat.unsaved && (
                        <div className="flex flex-wrap gap-3 text-sm text-ember">
                          <button
                            className={BUTTON + " min-h-control"}
                            disabled={
                              blocked || resume.isPending || !!chat.file
                            }
                            onClick={() => resume.mutate(false)}
                          >
                            {pendingPlan.data.tasks.length ===
                            pendingPlan.data.done.length
                              ? "Review finished plan"
                              : "Review paused plan"}
                          </button>
                          <QueueControls
                            key={scope}
                            scope={scope}
                            record={pendingPlan.data}
                            projects={projects.data}
                            disabled={blocked || resume.isPending}
                            discard={() => resume.mutate(true)}
                            start={(groups) =>
                              background.run.mutate({
                                groups,
                                model: roleModel("writer")?.id,
                              })
                            }
                          />
                          {pendingPlan.data.waiting?.length ? (
                            <details className="self-center">
                              <summary className="cursor-pointer">
                                Waiting · {pendingPlan.data.waiting.length}
                              </summary>
                              {pendingPlan.data.waiting.map((job, i) => (
                                <div
                                  className="flex items-center gap-3"
                                  key={i}
                                >
                                  <span className="truncate max-w-48">
                                    {job.request}
                                  </span>
                                  <button
                                    className={BUTTON + " min-h-control"}
                                    disabled={blocked || i === 0}
                                    onClick={async () => {
                                      const waiting = [
                                        ...pendingPlan.data!.waiting!,
                                      ];
                                      waiting.splice(i, 1);
                                      waiting.unshift(job);
                                      try {
                                        await writeWork(scope, "pending-plan", {
                                          ...pendingPlan.data,
                                          waiting,
                                        });
                                        await pendingPlan.refetch();
                                      } catch (e) {
                                        chat.setError(String(e));
                                      }
                                    }}
                                  >
                                    Move up to first
                                  </button>
                                </div>
                              ))}
                            </details>
                          ) : null}
                        </div>
                      )}
                    {chat.active &&
                      !routing &&
                      (voice.dictate.isPending || voice.speak.isPending) && (
                        <div
                          data-speaking=""
                          role="status"
                          className="flex items-center gap-2 text-caption text-muted"
                        >
                          <span className="avatar-scene">
                            <Hearth
                              compact
                              activity={
                                voice.dictate.isPending
                                  ? voice.phase === "transcribing"
                                    ? "think"
                                    : "listen"
                                  : "speak"
                              }
                            />
                          </span>
                          {voice.dictate.isPending
                            ? voice.phase === "transcribing"
                              ? "Transcribing…"
                              : "Listening…"
                            : "Reading aloud…"}
                        </div>
                      )}
                    {routing && (
                      <p
                        data-routing=""
                        role="status"
                        className="flex items-center gap-2 text-caption text-muted"
                      >
                        {chat.active && (
                          <span>
                            <Hearth compact activity="think" />
                          </span>
                        )}
                        Thinking…
                      </p>
                    )}
                    {!offline &&
                      !blocked &&
                      chat.text.trim() &&
                      chat.file &&
                      !chat.file.audio?.length && (
                        <button
                          className={
                            BUTTON + " text-caption text-muted min-h-control"
                          }
                          onClick={() => void send(true)}
                        >
                          {chat.file.images?.length
                            ? "Use first image in creative plan"
                            : "Use document excerpt in creative plan"}
                        </button>
                      )}
                    {mode === "Manual" &&
                      !offline &&
                      !blocked &&
                      chat.text.trim() &&
                      !chat.file && (
                        <button
                          className={
                            BUTTON + " text-caption text-muted min-h-control"
                          }
                          onClick={() => dispatch({ kind: "chat" })}
                        >
                          Send as text only
                        </button>
                      )}
                  </>
                )}
                {canRedo && !inline && (
                  <button
                    className={
                      BUTTON + " text-caption text-ember min-h-control"
                    }
                    title="Restore the original conversation"
                    disabled={blocked || !!chat.file || !!chat.text.trim()}
                    onClick={() => goForward()}
                  >
                    Redo last turn
                  </button>
                )}
                <MessageQueue model={queue} />
                {!chat.unsaved && (
                  <Composer
                    during={composingDuring}
                    lockDraft={sideBusy || routing}
                    next={
                      composingDuring
                        ? !liveChat || !!queue.head
                        : chat.send.isPending && !chat.file
                    }

                    textOnly={
                      mode !== "Manual" &&
                      !offline &&
                      !blocked &&
                      chat.text.trim() &&
                      !chat.file &&
                      !clarification
                        ? () => dispatch({ kind: "chat" })
                        : undefined
                    }
                    dropAllowed={!chat.books.length}
                    open={nav.open}
                    localAction={
                      !!action ||
                      !!destination ||
                      !!taskRequest ||
                      keeper.matched
                    }
                    key={chat.draftId}
                    voice={voice}
                    talk={() => setPanel("conversation")}
                    setup={() => setPanel("voice")}
                    text={composingDuring ? follow : chat.text}
                    change={composingDuring ? setFollow : chat.setText}
                    input={input}
                    busy={busy && !composingDuring}
                    chatId={chat.active?.id ?? ""}
                    file={composingDuring ? null : chat.file}
                    attach={chat.setFile}
                    cinder={composingDuring ? null : chat.cinder}
                    clear={() => chat.setCinder(null)}
                    model={model}
                    ready={ready.data}
                    manage={manage}
                    thinking={thinking}
                    think={setThinking}
                    stop={routing ? stopPlan : chat.stop}
                    send={() => {
                      if (keeper.matched)
                        keeper.submit(() => {
                          chat.setError("");
                          chat.setText("");
                        });
                      else if (composingDuring) void sendDuring();
                      else if (chat.send.isPending && !chat.file) {
                        queue.enqueue(chat.text);
                        chat.setText("");
                      } else void send();
                    }}
                  />
                )}
                {!chat.active &&
                  !clarification &&
                  !visual &&
                  !blocked &&
                  (mode === "Manual" || !chat.text) && (
                    <Starters
                      start={
                        mode === "Manual"
                          ? undefined
                          : (prompt) => {
                              chat.setText(prompt);
                              input.current?.focus();
                            }
                      }
                      assistants={() => nav.open("cinders")}
                      select={(c) => {
                        chat.setCinder(c);
                        if (!chat.text.trim()) chat.setText(c.starter);
                        input.current?.focus();
                      }}
                    />
                  )}
              </div>
            </div>
          </main>
          {!home && !focus && !panel && shelf && (!shelf.scope || project) && (
            <ChatShelf
              tools={blocked ? undefined : nav}
              key={JSON.stringify(shelf)}
              search={shelf}
              project={project}
              busy={blocked}
              close={() => {
                showShelf(undefined);
                input.current?.focus();
              }}
              workspace={() => {
                showShelf(undefined);
                setPanel("workspace");
              }}
              insert={(value) => {
                chat.setText([chat.text, value].filter(Boolean).join("\n"));
                input.current?.focus();
              }}
              attach={
                chat.file || chat.books.length
                  ? undefined
                  : (image) => {
                      chat.setFile({
                        name: "Canvas",
                        text: "",
                        images: [image],
                      });
                      input.current?.focus();
                    }
              }
            />
          )}
          <ToolDock.Provider value={dock}>
            {panel === "appearance" && <Appearance close={close} />}
            {!inline && actions}
            {(panel === "setup" || panel === "offline") && (
              <Setup
                onPrompt={
                  !chat.text.trim() && !chat.file && !blocked
                    ? (text) => {
                        showHome(false);
                        chat.setText(text);
                        requestAnimationFrame(() => input.current?.focus());
                      }
                    : undefined
                }
                offline={panel === "offline"}
                select={select}
                close={close}
              />
            )}
            {panel === "data" && <DataSettings close={close} />}
            {panel === "controls" && (
              <ModelControls model={model} manage={manage} close={close} />
            )}
            {(panel === "settings" || panel === "news") && (
              <Settings news={panel === "news"} close={close} open={setPanel} />
            )}
            {panel === "guide" && <Guide close={close} />}
            {panel === "task-review" &&
              project &&
              taskRequest &&
              !chat.temporary && (
                <TaskAssistant
                  key={project.id}
                  scope={project.id}
                  name={project.name}
                  request={taskRequest}
                  close={close}
                  finish={(workspace, clear) => {
                    if (clear) chat.setText("");
                    close();
                    if (workspace) setPanel("workspace");
                  }}
                />
              )}
            {panel === "workspace" && project && (
              <WorkspaceDock>
                <Workspace
                  tools={blocked ? undefined : nav}
                  pin={() => pin(workspaceSearch())}
                  project={project}
                  chats={chat.history.data.filter(
                    (c) => c.project === project.id,
                  )}
                  close={close}
                  open={setPanel}
                  load={(c) => {
                    close();
                    choose(c);
                  }}
                  insert={(value) => {
                    chat.setText([chat.text, value].filter(Boolean).join("\n"));
                    close();
                  }}
                />
              </WorkspaceDock>
            )}
            {(panel === "projects" || panel === "edit-project") && (
              <Projects
                workspace={(id) =>
                  id === project?.id ? nav.open("workspace") : nav.project(id)
                }
                edit={panel === "edit-project"}
                all={projects.data}
                current={project}
                chats={chat.history.data}
                chat={chat.temporary ? undefined : chat.active}
                draft={!!(chat.text.trim() || chat.file)}
                close={close}
                open={(id) => {
                  activate(id);
                  chat.select(undefined, id ?? "general");
                  close();
                }}
                move={async (id) => {
                  await chat.move(id);
                  activate(id);
                  chat.useDefaults();
                  close();
                }}
              />
            )}
            {panel === "library" && (
              <Documents
                initial={chat.books}
                close={close}
                removed={(id) => {
                  if (!chat.inherit)
                    chat.setBooks(chat.books.filter((i) => i !== id));
                }}
                apply={(ids, q) => {
                  chat.setBooks(ids);
                  if (q && !chat.text.trim()) chat.setText(q);
                  close();
                }}
              />
            )}
            {panel === "voice" && <VoiceSettings voice={voice} close={close} />}
            {panel === "audio-revision" && review && (
              <AudioRevision input={review} studio={studio} close={close} />
            )}
            {panel === "studio" && (
              <Studio
                file={chat.file}
                attach={(audio) => {
                  chat.setFile({ name: "Studio", audio, text: "" });
                  const single =
                    "What could improve this take? Suggest a revised Studio prompt.";
                  if (!chat.text.trim() || chat.text === single)
                    chat.setText(
                      audio.length > 1
                        ? "Compare these takes and suggest a revised Studio prompt for each."
                        : single,
                    );
                  close();
                  requestAnimationFrame(() => input.current?.focus());
                }}
                writers={ready.data ? (models.data ?? []) : []}
                studio={studio}
                close={close}
              />
            )}
            {panel === "revision" && revision && (
              <Revision input={revision} canvas={canvas} close={close} />
            )}
            {panel === "canvas" && (
              <Canvas
                transfer={{
                  file: chat.file,
                  attach: (images) => {
                    chat.setFile({ name: "Canvas", text: "", images });
                    if (!chat.text.trim())
                      chat.setText(
                        images.length > 1
                          ? "Compare these images. For each, briefly say what worked and give one improved prompt."
                          : "How could I improve this image? Suggest a revised prompt.",
                      );
                    close();
                    requestAnimationFrame(() => input.current?.focus());
                  },
                }}
                writer={ready.data ? model : undefined}
                openLibrary={manage}
                canvas={canvas}
                close={close}
                busy={!!install.active}
              />
            )}
            {panel === "models" && (
              <Library
                openDocuments={() => {
                  install.dismiss();
                  setPanel("library");
                }}
                canvas={canvas}
                openCanvas={(id) => {
                  install.dismiss();
                  canvas.selectAsset(id);
                  if (voice.speak.isPending) voice.cancel();
                  setPanel("canvas");
                }}
                install={install}
                models={models.data}
                selected={model}
                select={select}
                ready={ready.data}
                close={close}
              />
            )}
          </ToolDock.Provider>
          {panel === "delete" && deleting && (
            <Sheet
              title="Delete chat?"
              description={
                "This removes “" +
                deleting.title +
                "”, its messages and its saved images from your history. Undo within 10 seconds before quitting."
              }
              close={close}
            >
              <div className="flex justify-end gap-4">
                <button className={BUTTON + " px-3"} onClick={close}>
                  Cancel
                </button>
                <button
                  disabled={chat.erase.isPending}
                  className={ACTION + " bg-danger!"}
                  onClick={() =>
                    chat.erase.mutate(deleting.id, { onSuccess: close })
                  }
                >
                  Delete chat
                </button>
              </div>
              {chat.erase.isError && (
                <p role="alert" className="text-sm text-danger">
                  {String(chat.erase.error)}
                </p>
              )}
            </Sheet>
          )}
        </AppFrame>
      </Suspense>
    </ProjectContext.Provider>
  );
}

function AppFrame({
  chat,
  children,
}: {
  chat: ReturnType<typeof useChat>;
  children: React.ReactNode;
}) {
  const id = chat.deleted.at(-1)?.id;
  return (
    <div className="flex h-dvh flex-col">
      {id && (
        <div
          className="flex shrink-0 items-center justify-center gap-3 border-b border-line bg-raised text-sm"
          role="status"
        >
          Chat deleted
          <button
            className={BUTTON + " min-h-control text-ember"}
            disabled={chat.undo.isPending}
            onClick={() => chat.undo.mutate(id)}
          >
            Undo
          </button>
          <button
            className={ICON}
            title="Dismiss notification"
            aria-label="Dismiss notification"
            onClick={() => chat.dismissDeletion(id)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="ash-shell relative flex min-h-0 flex-1 overflow-hidden">
        {children}
      </div>
    </div>
  );
}
