import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@mariozechner/pi-coding-agent";
import { attachStatusContext, detachStatusContext } from "@sbluemin/unified-agent";
import type { CliType, ServiceStatusContextPort } from "@sbluemin/unified-agent";
import * as fs from "node:fs";
import * as path from "node:path";

import {
  admiral,
  createFleetCoreRuntime,
  infra,
  metaphor,
  type FleetCoreRuntimeContext,
} from "@sbluemin/fleet-core";
import { listQueue, resolveMemoryPaths, showQueue } from "@sbluemin/fleet-wiki";
import { bootBridge, ensureBridgeKeybinds } from "./bridge/handler.js";
import { syncModelConfig } from "./panel/config.js";
import { completeSimple } from "./provider.js";
import type { Api, Model, ThinkingLevel } from "./provider.js";
import { registerGrandFleet } from "./grand-fleet/index.js";
import { getKeybindAPI } from "./keybinds.js";
import { detachAgentPanelUi, refreshAgentPanel } from "./panel/ui.js";
import { requestHudRender } from "./hud/editor.js";
import { setDeliverAs, getDeliverAs } from "./settings.js";
import {
  getRegisteredCarrierConfig,
  getRegisteredOrder,
  getSquadronEnabledIds,
  notifyStatusUpdate,
  registerSingleCarrier,
  setOfflineCarriers,
  setSquadronEnabledCarriers,
  setTaskForceConfiguredCarriers,
} from "./tools.js";
import { setEditorBorderColor, setEditorRightLabel, setEditorTopRightLabel } from "./hud/border-bridge.js";
import { getCarrierJobsVerbose, setCarrierJobsVerbose, toggleCarrierJobsVerbose } from "./jobs.js";

export interface FleetLifecycleRuntime {
  fleetEnabled: boolean;
}

export interface BootConfig {
  dev: boolean;
  experimental: boolean;
  fleet: boolean;
  grandFleet: boolean;
  role: string | null;
}

interface OperationNameGlobalState {
  sessionId: string;
  displayName?: string;
  pending: boolean;
}

interface OperationNameSessionState {
  displayName?: string;
  pending: boolean;
}

interface OperationNameGlobalStore {
  currentSessionId?: string;
  sessions: Record<string, OperationNameSessionState | undefined>;
}

interface PiServiceStatusContextLike {
  hasUI?: boolean;
  sessionManager?: {
    getSessionId?: () => string;
  };
  ui?: {
    notify?: (message: string, level: "info" | "warning") => void;
  };
}

interface SelfImprovementCaptureSession {
  branchId: string;
}

const OPERATION_NAME_ATTEMPTS = new Set<string>();

const SELF_IMPROVEMENT_BACKLOG_ANCHORS = [
  "self-improvement",
  "self improvement",
  "improvement capture",
  "self-improvement capture",
  "self improvement capture",
  "fleet self-improvement",
  "fleet improvement proposal",
];

const SELF_IMPROVEMENT_TAGS = [
  "self-improvement",
  "self improvement",
];

const SELF_IMPROVEMENT_PACKET_TERMS = {
  hypothesis: "hypothesis",
  baseline: "baseline",
  metrics: ["metrics", "evidence"],
  staging: ["fleet wiki staging", "fleet wiki entry", "fleet wiki queue", "staging"],
  approval: ["human approval", "approval gate", "explicit approval"],
};

const {
  buildSystemPrompt,
} = admiral.prompts;
const {
  getActiveProtocol,
  getAllProtocols,
  setActiveProtocol,
} = admiral.protocols;
const {
  bindHostSession,
} = admiral.agent.lifecycle;
const { cleanIdle } = admiral.agent.connections;
const {
  getConfiguredTaskForceCarrierIds,
  loadOfflineCarriers,
  loadSquadronEnabled,
  reconcileActiveModelSelections,
  saveSquadronEnabled,
} = admiral.store;
const { registerDefaultCarrierPersonas } = admiral.carrier.personas;
const {
  composeOperationNameRequest,
  loadSettings: loadOperationNameSettings,
  sanitizeOperationNameDisplay,
} = metaphor.operationName;
const { isWorldviewEnabled } = metaphor.worldview;

let fleetRuntime: FleetCoreRuntimeContext | undefined;
let bootConfig: BootConfig | null = null;
let reconciliationScheduled = false;
let operationNameStore: OperationNameGlobalStore | OperationNameGlobalState | null = null;

export { bootBridge, ensureBridgeKeybinds };

export function registerFleetLifecycle(pi: ExtensionAPI): FleetLifecycleRuntime {
  const enabled = shouldBootFleet();
  if (enabled) {
    bootAdmiral(pi);
    bootstrapFleetState(pi);
    syncModelConfig();
    wireFleetPiEvents(pi);
    bootBridge(pi);
    registerFleetPiCommands(pi);
  }
  registerGrandFleet(pi);
  return { fleetEnabled: enabled };
}

export default function registerBoot(pi: ExtensionAPI): void {
  const role = process.env.PI_GRAND_FLEET_ROLE;
  const dev = process.env.FLEET_HARNESS_DEV === "1";
  const experimental = process.env.PI_EXPERIMENTAL === "1";
  const isAdmiralty = role === "admiralty";
  const isFleet = role === "fleet";

  bootConfig = {
    dev,
    experimental,
    fleet: !isAdmiralty,
    grandFleet: isAdmiralty || isFleet,
    role: isAdmiralty ? "admiralty" : isFleet ? "fleet" : null,
  };
}

export function getBootConfig(): BootConfig | null {
  return bootConfig;
}

export function shouldBootFleet(): boolean {
  const bootCfg = getBootConfig();
  return bootCfg?.fleet !== false;
}

export function resolveFleetDataDir(): string {
  return infra.dataDir.getFleetDataDir();
}

export function initializeFleetRuntime(dataDir: string, pi?: ExtensionAPI): void {
  void pi;
  fleetRuntime = createFleetCoreRuntime({
    dataDir,
    bootMode: bootConfig?.dev ? "dev" : "normal",
    selfImprovementCapture: bootConfig?.experimental === true,
  });
}

export function getFleetRuntime(): FleetCoreRuntimeContext {
  if (!fleetRuntime) {
    throw new Error("Fleet core runtime has not been initialized.");
  }
  return fleetRuntime;
}

export async function shutdownFleetRuntime(): Promise<void> {
  const runtime = fleetRuntime;
  fleetRuntime = undefined;
  await runtime?.shutdown();
}

export function restoreFleetPreRegistrationState(): void {
  const restoredDisabled = loadOfflineCarriers();
  setOfflineCarriers(restoredDisabled);

  const restoredSquadron = loadSquadronEnabled();
  setSquadronEnabledCarriers(restoredSquadron);
}

export function registerFleetCarriers(pi: ExtensionAPI): void {
  registerDefaultCarrierPersonas({
    register(cli, metadata, options) {
      registerSingleCarrier(pi, cli, metadata, options);
    },
  });
}

export function bootstrapFleetState(pi: ExtensionAPI): void {
  restoreFleetPreRegistrationState();
  registerFleetCarriers(pi);
  scheduleFleetReconciliation();
}

export function scheduleFleetReconciliation(): void {
  if (reconciliationScheduled) return;
  reconciliationScheduled = true;
  setTimeout(() => {
    try {
      reconcileRegisteredCarrierModels();
      pruneStaleSquadronIds();
      syncTaskForceConfiguredCarriers();
      notifyStatusUpdate();
    } finally {
      reconciliationScheduled = false;
    }
  }, 0);
}

export function wireFleetPiEvents(pi: ExtensionAPI): void {
  pi.on("before_agent_start", (event, ctx) => {
    scheduleOperationNameGeneration(ctx, event.prompt);
    if (process.env.PI_GRAND_FLEET_ROLE === "fleet") return;
    const fleetPrompt = buildSystemPrompt();
    infra.log.getLogAPI().debug("acp-system-prompt", fleetPrompt, { category: "acp-system-prompt" });
    return { systemPrompt: fleetPrompt };
  });

  pi.on("session_start", (_event, ctx) => {
    bindFleetHostSession(ctx);
    bootstrapFleetState(pi);
    syncModelConfig();
    syncProtocolToHud(getActiveProtocol());
    registerAdmiralSettingsSection();
    ensureBridgeKeybinds();
  });

  pi.on("session_tree", (_event, ctx) => {
    bindFleetHostSession(ctx);
    syncModelConfig();
    registerAdmiralSettingsSection();
  });

  pi.on("session_shutdown", async (_event, ctx) => {
    detachAgentPanelUi();
    detachStatusContext();
    persistDirectChatIfEmpty(ctx);
    await shutdownFleetRuntime();
  });
}

export function registerFleetPiCommands(pi: ExtensionAPI): void {
  pi.registerCommand("fleet:admiral:report", {
    description: "Admiral Completion Report 요청",
    handler: async (_args, ctx) => {
      if (typeof pi.sendUserMessage !== "function") {
        throw new Error("fleet:admiral:report requires PI sendUserMessage support");
      }
      pi.sendUserMessage(admiral.protocols.buildCompletionReportRequestPrompt(), { deliverAs: "followUp" });
      ctx.ui.notify("Completion Report 요청을 Admiral 후속 턴에 전달했습니다.", "info");
    },
  });

  pi.registerCommand("fleet:admiral:capture", {
    description: "Self-Improvement Capture 요청",
    handler: async (_args, ctx) => {
      const session = collectSelfImprovementCaptureSession(ctx);
      if (!session) {
        ctx.ui.notify("현재 세션에서 캡처할 대화/작업 이력이 없어 Self-Improvement Capture를 시작할 수 없습니다.", "warning");
        return;
      }
      if (typeof pi.sendUserMessage !== "function") {
        throw new Error("fleet:admiral:capture requires PI sendUserMessage support");
      }
      pi.sendUserMessage(admiral.protocols.buildSelfImprovementCaptureDirective({ session }), { deliverAs: "followUp" });
      ctx.ui.notify("Self-Improvement Capture 지시를 Admiral 후속 턴에 전달했습니다.", "info");
    },
  });

  pi.registerCommand("fleet:admiral:backlog", {
    description: "Self-Improvement Capture backlog 보기",
    handler: async (_args, ctx) => {
      const backlog = await collectSelfImprovementBacklog(ctx.cwd);
      if (backlog.length === 0) {
        ctx.ui.notify("Self-Improvement backlog: inferred matches 없음 (pending Fleet Wiki queue 기준)", "info");
        return;
      }

      const lines = backlog.map((item) => (
        `[inferred] ${item.id} · ${item.summary} · ${item.target} · ${item.status} · reason: ${item.reason}`
      ));
      ctx.ui.notify(`Self-Improvement backlog (${backlog.length}, inferred):\n${lines.join("\n")}`, "info");
    },
  });

  pi.registerCommand("fleet:jobs:settings", {
    description: "Carrier Jobs 설정 (verbose, delivery mode)",
    handler: async (_args, ctx) => {
      const verboseEnabled = getCarrierJobsVerbose();
      const current = getDeliverAs();
      const options = [
        `Verbose 렌더링: ${verboseEnabled ? "ON" : "OFF"}`,
        `Push delivery mode: ${current === "followUp" ? "Follow-up (recommended, default)" : "Steer (advanced)"}`,
      ];

      const choice = await ctx.ui.select("Carrier Jobs 설정:", options);
      if (choice === undefined) return;

      if (choice.startsWith("Verbose")) {
        const enabled = toggleCarrierJobsVerbose();
        ctx.ui.notify(`Carrier Jobs verbose: ${enabled ? "ON" : "OFF"}`, "info");
      } else if (choice.startsWith("Push delivery")) {
        const modeChoice = await ctx.ui.select(
          "Push delivery mode:",
          [
            "Follow-up (recommended, default)",
            "Steer (advanced)",
          ],
        );
        if (modeChoice === undefined) return;
        const result = modeChoice.startsWith("Follow") ? "followUp" : "steer";
        await setDeliverAs(result);
        ctx.ui.notify(`Push delivery mode: ${result === "followUp" ? "Follow-up (recommended, default)" : "Steer (advanced)"}`, "info");
      }
    },
  });
}

function bootAdmiral(pi: ExtensionAPI): void {
  const bootProtocol = getActiveProtocol();
  syncProtocolToHud(bootProtocol);
  registerAdmiralSettingsSection();
  registerProtocolKeybinds();
}

function registerProtocolKeybinds(): void {
  const keybind = getKeybindAPI();

  for (const protocol of getAllProtocols()) {
    keybind.register({
      extension: "admiral",
      action: `protocol:${protocol.id}`,
      defaultKey: `alt+${protocol.slot}`,
      description: `프로토콜 전환: ${protocol.name}`,
      category: "Admiral Protocol",
      handler: (ctx: any) => {
        const current = getActiveProtocol();
        if (current.id === protocol.id) {
          return;
        }
        setActiveProtocol(protocol.id);
        syncProtocolToHud(protocol);
        ctx.ui.notify(`Protocol → ${protocol.name}`, "info");
      },
    });
  }
}

function collectSelfImprovementCaptureSession(ctx: ExtensionCommandContext): SelfImprovementCaptureSession | null {
  const sessionEvents = (ctx.sessionManager?.getBranch?.() ?? []) as any[];

  for (const event of sessionEvents) {
    if (event.type === "message") {
      const content = stringifyMessageContent(event.message?.content);
      if (content) return { branchId: getCaptureBranchId(ctx) };
      continue;
    }

    if (event.type === "tool_call" || event.type === "tool_result") {
      return { branchId: getCaptureBranchId(ctx) };
    }
  }

  return null;
}

function getCaptureBranchId(ctx: ExtensionCommandContext): string {
  const sessionId = ctx.sessionManager?.getSessionId?.();
  return typeof sessionId === "string" && sessionId.trim().length > 0 ? sessionId.trim() : "current-session";
}

async function collectSelfImprovementBacklog(cwd: string): Promise<Array<{
  id: string;
  summary: string;
  target: string;
  status: string;
  reason: string;
}>> {
  const paths = resolveMemoryPaths(cwd);
  const items = await listQueue(paths);
  const backlog: Array<{ id: string; summary: string; target: string; status: string; reason: string }> = [];

  for (const item of items) {
    if (item.meta.status !== "pending") continue;
    const detail = await showQueue(item.id, paths);
    const reason = getSelfImprovementBacklogReason({
      body: detail.patch.body,
      metaText: [
        detail.patch.frontmatter.summary,
        detail.patch.frontmatter.target,
        detail.meta.reason ?? "",
        ...(detail.meta.warnings ?? []),
      ].join("\n"),
    });
    if (!reason) continue;
    backlog.push({
      id: item.id,
      summary: detail.patch.frontmatter.summary,
      target: detail.patch.frontmatter.target,
      status: detail.meta.status,
      reason,
    });
  }

  return backlog;
}

function getSelfImprovementBacklogReason(input: {
  body: string;
  metaText: string;
}): string | null {
  const metadataReason = getStructuredSelfImprovementReason(input.body, input.metaText);
  if (metadataReason) return metadataReason;

  if (hasCompleteSelfImprovementPacketShape(input.body.toLowerCase())) {
    return "matched complete capture packet shape";
  }

  return null;
}

function getStructuredSelfImprovementReason(body: string, metaText: string): string | null {
  const entry = parsePatchBodyRecord(body);
  const tags = Array.isArray(entry?.tags)
    ? entry.tags.filter((tag): tag is string => typeof tag === "string")
    : [];
  const tag = tags.find((candidate) => SELF_IMPROVEMENT_TAGS.includes(candidate.trim().toLowerCase()));
  if (tag) return `matched structured tag "${tag}"`;

  const metadata = [
    metaText,
    typeof entry?.title === "string" ? entry.title : "",
    ...(Array.isArray(entry?.aliases) ? entry.aliases.filter((alias): alias is string => typeof alias === "string") : []),
  ].join("\n").toLowerCase();
  const anchor = SELF_IMPROVEMENT_BACKLOG_ANCHORS.find((candidate) => metadata.includes(candidate));
  return anchor ? `matched structured metadata anchor "${anchor}"` : null;
}

function parsePatchBodyRecord(body: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(body) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function hasCompleteSelfImprovementPacketShape(value: string): boolean {
  return value.includes(SELF_IMPROVEMENT_PACKET_TERMS.hypothesis)
    && value.includes(SELF_IMPROVEMENT_PACKET_TERMS.baseline)
    && SELF_IMPROVEMENT_PACKET_TERMS.metrics.some((term) => value.includes(term))
    && SELF_IMPROVEMENT_PACKET_TERMS.staging.some((term) => value.includes(term))
    && SELF_IMPROVEMENT_PACKET_TERMS.approval.some((term) => value.includes(term));
}

function persistDirectChatIfEmpty(ctx: ExtensionContext): void {
  const sessionFile = ctx.sessionManager.getSessionFile();
  if (!sessionFile) return;

  const entries = ctx.sessionManager.getEntries();
  const hasDirectChat = entries.some((entry) => entry.type === "custom_message");
  if (!hasDirectChat) return;

  const hasAssistant = entries.some(
    (entry) => entry.type === "message" && (entry as any).message?.role === "assistant",
  );
  if (hasAssistant) return;

  const header = ctx.sessionManager.getHeader();
  if (!header) return;

  const dir = path.dirname(sessionFile);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  let content = JSON.stringify(header) + "\n";
  for (const entry of entries) {
    content += JSON.stringify(entry) + "\n";
  }
  fs.writeFileSync(sessionFile, content);
}

function bindFleetHostSession(ctx: ExtensionContext): void {
  const sessionId = ctx.sessionManager.getSessionId();
  bindHostSession(sessionId);
  syncOperationNameSession(sessionId);
  cleanIdle();
  refreshAgentPanel(ctx);
  attachStatusContext(toServiceStatusContext(ctx));
}

function syncProtocolToHud(protocol: { color: string; shortLabel: string }): void {
  setEditorBorderColor(protocol.color);
  setEditorRightLabel(`${protocol.color}⚓ ${protocol.shortLabel}\x1b[0m`);
}

function registerAdmiralSettingsSection(): void {
  const settingsApi = getFleetRuntime().infra.settings.getSettingsService();
  settingsApi?.registerSection({
    key: "admiral",
    displayName: "Admiral",
    getDisplayFields() {
      const enabled = isWorldviewEnabled();
      const activeProtocol = getActiveProtocol();
      return [
        { label: "Worldview", value: enabled ? "ON" : "OFF", color: enabled ? "accent" : "dim" },
        { label: "Protocol", value: activeProtocol.shortLabel, color: "accent" },
      ];
    },
  });
}

function scheduleOperationNameGeneration(ctx: ExtensionContext | undefined, eventPrompt?: string): void {
  if (!ctx?.sessionManager) return;

  const sessionId = ctx.sessionManager.getSessionId();
  if (!sessionId || OPERATION_NAME_ATTEMPTS.has(sessionId)) return;

  const prompt = eventPrompt?.trim() || extractFirstUserPrompt(ctx);
  if (!prompt) return;

  OPERATION_NAME_ATTEMPTS.add(sessionId);
  syncOperationNameSession(sessionId, true);

  void generateOperationName(ctx, sessionId, prompt);
}

async function generateOperationName(ctx: ExtensionContext, sessionId: string, preparedPrompt: string): Promise<void> {
  const worldviewEnabled = isWorldviewEnabled();
  const model = resolveOperationNameModel(ctx);
  if (!model) {
    syncOperationNameSession(sessionId, false);
    return;
  }

  try {
    const auth = await ctx.modelRegistry.getApiKeyAndHeaders(model);
    if (!auth.ok) throw new Error(auth.error);
    if (!auth.apiKey && !auth.headers && ctx.modelRegistry.isUsingOAuth(model)) {
      throw new Error(`OAuth credentials unavailable for ${model.provider}/${model.id}`);
    }

    const settings = loadOperationNameSettings();
    const composed = composeOperationNameRequest({ worldviewEnabled, preparedPrompt });
    const response = await completeSimple(
      model,
      {
        systemPrompt: composed.systemPrompt,
        messages: composed.messages.map((message) => ({ ...message, timestamp: Date.now() })),
      },
      {
        ...(auth.apiKey && { apiKey: auth.apiKey }),
        ...(auth.headers && { headers: auth.headers }),
        ...(settings.reasoning && settings.reasoning !== "off" && { reasoning: settings.reasoning as ThinkingLevel }),
      },
    );

    if (response.stopReason === "aborted") {
      syncOperationNameSession(sessionId, false);
      return;
    }

    const raw = response.content
      .filter((content): content is { type: "text"; text: string } => content.type === "text")
      .map((content) => content.text)
      .join("\n");
    const displayName = sanitizeOperationNameDisplay(raw, worldviewEnabled);
    if (!isCurrentOperationNameSession(ctx, sessionId)) return;
    syncOperationNameSession(sessionId, false, displayName ?? undefined);
  } catch (error) {
    infra.log.getLogAPI().debug(
      "metaphor-operation",
      `operation name generation failed: ${error instanceof Error ? error.message : String(error)}`,
      { hideFromFooter: true },
    );
    syncOperationNameSession(sessionId, false);
  }
}

function extractFirstUserPrompt(ctx: ExtensionContext): string | null {
  const entries = ctx.sessionManager.getBranch?.() ?? ctx.sessionManager.getEntries?.() ?? [];
  for (const entry of entries as any[]) {
    if (entry?.type !== "message" || entry.message?.role !== "user") continue;
    const text = extractMessageText(entry.message);
    if (text) return text;
  }
  return null;
}

function extractMessageText(message: any): string | null {
  if (typeof message?.content === "string") return message.content.trim() || null;
  if (!Array.isArray(message?.content)) return null;

  const text = message.content
    .map((part: any) => typeof part?.text === "string" ? part.text : "")
    .join("\n")
    .trim();
  return text || null;
}

function stringifyMessageContent(content: unknown): string {
  if (typeof content === "string") {
    return content.trim();
  }
  if (!Array.isArray(content)) {
    return "";
  }

  const chunks = content
    .map((item) => {
      if (!item || typeof item !== "object") return "";
      if ("type" in item && (item as { type?: unknown }).type === "text") {
        return typeof (item as { text?: unknown }).text === "string" ? (item as { text: string }).text : "";
      }
      return "";
    })
    .filter((value) => value.trim().length > 0);

  return chunks.join("\n").trim();
}

function resolveOperationNameModel(ctx: ExtensionContext): Model<Api> | null {
  const settings = loadOperationNameSettings();
  const model = settings.provider && settings.model
    ? ctx.modelRegistry.find(settings.provider, settings.model)
    : ctx.model;

  if (!model) {
    infra.log.getLogAPI().debug("metaphor-operation", "operation name model not available", { hideFromFooter: true });
    return null;
  }

  return model;
}

function syncOperationNameSession(sessionId: string, pending = false, displayName?: string): void {
  const store = readOperationNameStore();
  const current = store.sessions[sessionId];
  const nextDisplayName = displayName ?? current?.displayName;
  store.currentSessionId = sessionId;
  store.sessions[sessionId] = {
    displayName: nextDisplayName,
    pending,
  };
  operationNameStore = store;
  setEditorTopRightLabel(!pending && nextDisplayName ? nextDisplayName : null);
  requestHudRender();
}

function readOperationNameStore(): OperationNameGlobalStore {
  const current = operationNameStore ?? undefined;
  if (isOperationNameGlobalStore(current)) {
    return current;
  }
  if (isOperationNameGlobalState(current)) {
    return {
      currentSessionId: current.sessionId,
      sessions: {
        [current.sessionId]: {
          displayName: current.displayName,
          pending: current.pending,
        },
      },
    };
  }
  return { sessions: {} };
}

function isOperationNameGlobalStore(value: OperationNameGlobalStore | OperationNameGlobalState | undefined): value is OperationNameGlobalStore {
  return Boolean(value && "sessions" in value && value.sessions);
}

function isOperationNameGlobalState(value: OperationNameGlobalStore | OperationNameGlobalState | undefined): value is OperationNameGlobalState {
  return Boolean(value && "sessionId" in value && value.sessionId);
}

function isCurrentOperationNameSession(ctx: ExtensionContext, sessionId: string): boolean {
  try {
    return ctx.sessionManager.getSessionId() === sessionId;
  } catch {
    return false;
  }
}

function toServiceStatusContext(ctx: PiServiceStatusContextLike): ServiceStatusContextPort {
  return {
    hasUI: ctx.hasUI === true,
    getSessionId() {
      return ctx.sessionManager?.getSessionId?.() ?? null;
    },
    notify(message, level) {
      ctx.ui?.notify?.(message, level);
    },
  };
}

function reconcileRegisteredCarrierModels(): void {
  const cliTypesByCarrier = Object.fromEntries(
    getRegisteredOrder()
      .map((carrierId) => {
        const config = getRegisteredCarrierConfig(carrierId);
        return config ? [carrierId, config.cliType] : null;
      })
      .filter((entry): entry is [string, CliType] => entry !== null),
  );

  if (Object.keys(cliTypesByCarrier).length > 0 && reconcileActiveModelSelections(cliTypesByCarrier)) {
    syncModelConfig();
  }
}

function pruneStaleSquadronIds(): void {
  const registeredSet = new Set(getRegisteredOrder());
  const squadronIds = getSquadronEnabledIds();
  const validSquadronIds = squadronIds.filter((id) => registeredSet.has(id));
  if (validSquadronIds.length !== squadronIds.length) {
    setSquadronEnabledCarriers(validSquadronIds);
    saveSquadronEnabled(validSquadronIds);
  }
}

function syncTaskForceConfiguredCarriers(): void {
  const tfIds = getConfiguredTaskForceCarrierIds(getRegisteredOrder());
  setTaskForceConfiguredCarriers(tfIds);
}
