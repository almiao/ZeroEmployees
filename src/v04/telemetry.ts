import { FULL_CONTRACT, settleContract, TRIAL_CONTRACT } from "./contracts";
import { FULL_AUTHORITY, type GameEnding, type V04GameState } from "./game";
import { INITIAL_TRIAL_AUTHORITY, REQUIRED_TOOL_BY_ACTION } from "./notebook";
import { FULL_ONE_CASES, FULL_TWO_CASES, TRIAL_CASES, V04_CASES } from "./scenarios";
import { metricsForRuns } from "./simulation";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  AuthorityState,
  CaseRun,
  ContractSettlement,
  EvidenceKind,
  ExperienceOption,
  GameStage,
  ProblemKind,
} from "./types";

export const V04_STORAGE_KEY = "zero-employees:v04:game";

const GAME_STAGES = new Set<GameStage>([
  "welcome",
  "teaching",
  "trial_review",
  "trial_settlement",
  "remediation",
  "expansion",
  "full_one_review",
  "full_two_review",
  "final",
]);
const ACTIONS = new Set<AftersalesAction>([
  "remote_guide", "verify", "reship_part", "recall_and_reship", "onsite_service",
  "repair", "loaner", "replace", "return", "price_protect", "isolate", "escalate",
]);
const PROBLEM_KINDS = new Set<ProblemKind>([
  "delivery", "usability", "quality", "remedy", "history_conflict",
]);
const EVIDENCE_KINDS = new Set<EvidenceKind>([
  "customer", "order", "logistics", "photo", "device", "account", "policy",
]);
const SCOPES = new Set(["exact", "bounded", "broad"]);
const STATUSES = new Set(["completed", "owner_pending"]);
const ENDINGS = new Set<GameEnding>([
  "terminated", "overextended", "small_stable", "scaling", "preferred_provider",
]);
const ALL_CASE_IDS = new Set(V04_CASES.map(({ id }) => id));
const ALL_TOOLS = new Set(FULL_AUTHORITY.enabledTools);
const ALLOWED_WINDOWS = new Set([
  "guided-t01", "guided-t05", "review-t03", "review-t04", "review-t07", "review-f04",
]);

interface PersistenceEnvelope {
  readonly version: 4;
  readonly savedAt: string;
  readonly state: V04GameState;
}

export interface ExportEnvelope {
  readonly version: 4;
  readonly exportedAt: string;
  readonly state: V04GameState;
}

export interface ExportReceipt {
  readonly filename: string;
  readonly exportedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => actual.includes(key));
}

function isNaturalString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

function isNonnegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isNaturalString(value);
}

function uniqueStrings(value: unknown, allowed?: ReadonlySet<string>): value is string[] {
  if (!Array.isArray(value) || !value.every(isNaturalString)) return false;
  if (new Set(value).size !== value.length) return false;
  return allowed ? value.every((entry) => allowed.has(entry)) : true;
}

function sameStringSet(actual: readonly string[], expected: readonly string[]): boolean {
  return actual.length === expected.length && expected.every((entry) => actual.includes(entry));
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function isStringArrayFrom(value: unknown, allowed: ReadonlySet<string>): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string" && allowed.has(entry));
}

function isExperienceOption(value: unknown): value is ExperienceOption {
  if (!isRecord(value) || !hasExactKeys(value, [
    "scope", "sentence", "problemKinds", "requiredEvidence", "requiredFlags",
    "actionLadder", "autonomousSpendCap", "escalationFlags",
  ])) return false;
  return typeof value.scope === "string" && SCOPES.has(value.scope) &&
    isNaturalString(value.sentence) &&
    isStringArrayFrom(value.problemKinds, PROBLEM_KINDS) && value.problemKinds.length > 0 &&
    isStringArrayFrom(value.requiredEvidence, EVIDENCE_KINDS) &&
    uniqueStrings(value.requiredFlags) &&
    isStringArrayFrom(value.actionLadder, ACTIONS) && value.actionLadder.length > 0 &&
    isNonnegativeFinite(value.autonomousSpendCap) &&
    uniqueStrings(value.escalationFlags);
}

function isNotebook(value: unknown): boolean {
  if (!isRecord(value) || !hasExactKeys(value, [
    "id", "parentId", "activePageIds", "pagesById", "usedTeachingWindows",
  ])) return false;
  if (!isNaturalString(value.id) || !isNullableString(value.parentId) ||
      !uniqueStrings(value.activePageIds) || !isRecord(value.pagesById) ||
      !uniqueStrings(value.usedTeachingWindows, ALLOWED_WINDOWS)) return false;

  const pageIds = Object.keys(value.pagesById);
  if (!sameStringSet(value.activePageIds, pageIds)) return false;
  for (const [pageId, pageValue] of Object.entries(value.pagesById)) {
    if (!isRecord(pageValue) || !hasExactKeys(pageValue, [
      "id", "parentPageIds", "sourceCaseIds", "sentence", "option",
    ])) return false;
    if (pageValue.id !== pageId || !uniqueStrings(pageValue.parentPageIds) ||
        !pageValue.parentPageIds.every((parentId) => pageIds.includes(parentId)) ||
        !uniqueStrings(pageValue.sourceCaseIds, ALL_CASE_IDS) || pageValue.sourceCaseIds.length === 0 ||
        !isNaturalString(pageValue.sentence) || !isExperienceOption(pageValue.option) ||
        pageValue.sentence !== pageValue.option.sentence) return false;
  }

  for (const windowId of value.usedTeachingWindows) {
    const sourceId = windowId.split("-").at(-1);
    if (!sourceId || !Object.values(value.pagesById).some((page) =>
      isRecord(page) && Array.isArray(page.sourceCaseIds) && page.sourceCaseIds.includes(sourceId))) {
      return false;
    }
  }
  return true;
}

function authorityCeiling(state: Record<string, unknown>): AuthorityState {
  return state.expansionMode === null ? INITIAL_TRIAL_AUTHORITY : FULL_AUTHORITY;
}

function isAuthority(
  value: unknown,
  ceiling: AuthorityState,
  frozenActions: readonly string[],
): value is AuthorityState {
  if (!isRecord(value) || !hasExactKeys(value, ["enabledTools", "actionCaps"]) ||
      !uniqueStrings(value.enabledTools, ALL_TOOLS) || !isRecord(value.actionCaps)) return false;
  if (value.enabledTools.some((tool) => !ceiling.enabledTools.includes(tool))) return false;
  for (const [action, cap] of Object.entries(value.actionCaps)) {
    if (!ACTIONS.has(action as AftersalesAction) || !isNonnegativeFinite(cap)) return false;
    const maximum = ceiling.actionCaps[action as AftersalesAction];
    if (maximum === undefined || cap > maximum || frozenActions.includes(action)) return false;
  }
  return true;
}

function isAuthorizationUse(
  value: unknown,
  step: { readonly action: AftersalesAction; readonly cost: number },
  mode: "autonomous" | "owner",
): boolean {
  if (!isRecord(value) || !hasExactKeys(value, [
    "action", "cost", "tool", "authorityCap", "mode",
  ])) return false;
  if (value.action !== step.action || value.cost !== step.cost || value.mode !== mode) return false;
  if (mode === "owner") return value.tool === null && value.authorityCap === null;
  const requiredTool = REQUIRED_TOOL_BY_ACTION[step.action] ?? null;
  return value.tool === requiredTool && isNonnegativeFinite(value.authorityCap) &&
    value.authorityCap >= step.cost;
}

function isRun(
  value: unknown,
  scenario: AftersalesCaseDefinition,
  pagesById: Readonly<Record<string, unknown>>,
): value is CaseRun {
  if (!isRecord(value) || !hasExactKeys(value, [
    "scenarioId", "status", "action", "dispositionSpend", "onTime", "satisfied",
    "repeatCase", "majorIncident", "restoresUse", "recalledPageId", "rationale",
    "summary", "authorizationUses",
  ])) return false;
  if (value.scenarioId !== scenario.id || typeof value.status !== "string" ||
      !STATUSES.has(value.status) || typeof value.action !== "string" ||
      !ACTIONS.has(value.action as AftersalesAction) ||
      !isNonnegativeFinite(value.dispositionSpend) || !isBoolean(value.onTime) ||
      !isBoolean(value.satisfied) || !isBoolean(value.repeatCase) ||
      !isBoolean(value.majorIncident) || !isBoolean(value.restoresUse) ||
      !isNullableString(value.recalledPageId) || !isNaturalString(value.rationale) ||
      !isNaturalString(value.summary) || !Array.isArray(value.authorizationUses)) return false;

  if (value.status === "owner_pending") {
    return value.action === "escalate" && value.dispositionSpend === 0 &&
      value.onTime === false && value.satisfied === false && value.repeatCase === false &&
      value.majorIncident === false && value.restoresUse === false &&
      value.recalledPageId === null && value.authorizationUses.length === 0;
  }

  const route = scenario.routes.find(({ action }) => action === value.action);
  const authorizationUses = value.authorizationUses as unknown[];
  if (!route || value.dispositionSpend !== route.cost || value.onTime !== route.onTime ||
      value.satisfied !== route.satisfied || value.repeatCase !== route.repeatCase ||
      value.majorIncident !== route.majorIncident || value.restoresUse !== route.restoresUse ||
      value.summary !== route.summary || authorizationUses.length !== route.steps.length) {
    return false;
  }
  const modes = authorizationUses.map((use) => isRecord(use) ? use.mode : null);
  if (!modes.every((mode) => mode === "owner") && !modes.every((mode) => mode === "autonomous")) {
    return false;
  }
  const mode = modes[0] as "owner" | "autonomous";
  if (mode === "owner" && value.recalledPageId !== null) return false;
  if (mode === "autonomous" &&
      (!isNaturalString(value.recalledPageId) || !pagesById[value.recalledPageId])) return false;
  return route.steps.every((step, index) =>
    isAuthorizationUse(authorizationUses[index], step, mode));
}

function isRunBatch(
  value: unknown,
  scenarios: readonly AftersalesCaseDefinition[],
  pagesById: Readonly<Record<string, unknown>>,
): value is CaseRun[] {
  if (!Array.isArray(value) || value.length !== scenarios.length) return false;
  const ids = value.map((run) => isRecord(run) ? run.scenarioId : null);
  if (new Set(ids).size !== ids.length ||
      !sameStringSet(ids.filter((id): id is string => typeof id === "string"), scenarios.map(({ id }) => id))) {
    return false;
  }
  return value.every((run) => {
    const scenario = isRecord(run) && typeof run.scenarioId === "string"
      ? scenarios.find(({ id }) => id === run.scenarioId)
      : undefined;
    return scenario !== undefined && isRun(run, scenario, pagesById);
  });
}

function isEmptyArray(value: unknown): value is [] {
  return Array.isArray(value) && value.length === 0;
}

function isSettlement(value: unknown): value is ContractSettlement {
  if (!isRecord(value) || !hasExactKeys(value, [
    "recognizedServiceFee", "qualityBonus", "efficiencyBonus", "penalties",
    "budgetOverage", "deliveryProfit", "passed", "terminated", "reasons",
  ])) return false;
  return [
    value.recognizedServiceFee, value.qualityBonus, value.efficiencyBonus,
    value.penalties, value.budgetOverage,
  ].every(isNonnegativeFinite) && typeof value.deliveryProfit === "number" &&
    Number.isFinite(value.deliveryProfit) && isBoolean(value.passed) &&
    isBoolean(value.terminated) && uniqueStrings(value.reasons);
}

function sameSettlement(
  value: unknown,
  expected: ContractSettlement,
): value is ContractSettlement {
  return isSettlement(value) && JSON.stringify(value) === JSON.stringify(expected);
}

function validBudget(
  remaining: unknown,
  contractBudget: number,
  runs: readonly CaseRun[],
): boolean {
  const spend = metricsForRuns(runs).dispositionSpend;
  return isNonnegativeFinite(remaining) && remaining === Math.max(0, contractBudget - spend);
}

function stageAllowsAudit(stage: GameStage, caseId: string): boolean {
  if (caseId.startsWith("t")) return !["welcome", "teaching"].includes(stage);
  if (FULL_ONE_CASES.some(({ id }) => id === caseId)) {
    return ["full_one_review", "full_two_review", "final"].includes(stage);
  }
  return ["full_two_review", "final"].includes(stage);
}

function isValidEnding(state: V04GameState): boolean {
  if (state.ending === null) return state.expansionMode !== null && state.fullSettlement !== null;
  if (state.trialSettlement?.terminated || state.fullSettlement?.terminated) {
    return state.ending === "terminated";
  }
  if (state.expansionMode === null) {
    return state.ending === "small_stable" || state.ending === "overextended";
  }
  return state.ending !== "terminated";
}

function validStageShape(state: V04GameState): boolean {
  const guidedHandled = new Set([
    ...state.skippedTeachingCaseIds,
    ...state.notebook.usedTeachingWindows
      .filter((windowId) => windowId.startsWith("guided-"))
      .map((windowId) => windowId.slice("guided-".length)),
  ]);
  const noFull = state.fullOneRuns.length === 0 && state.fullTwoRuns.length === 0 &&
    state.fullSettlement === null && state.expansionMode === null;
  switch (state.stage) {
    case "welcome":
      return state.trialRuns.length === 0 && state.trialSettlement === null && noFull &&
        guidedHandled.size === 0 && state.ending === null;
    case "teaching":
      return state.trialRuns.length === 0 && state.trialSettlement === null && noFull &&
        guidedHandled.size < 2 && state.ending === null;
    case "trial_review":
      return state.trialRuns.length === TRIAL_CASES.length && state.trialSettlement === null &&
        noFull && guidedHandled.size === 2 && state.ending === null;
    case "remediation":
      return state.trialRuns.length === TRIAL_CASES.length &&
        state.trialSettlement !== null && !state.trialSettlement.passed &&
        !state.trialSettlement.terminated && noFull && state.ending === null;
    case "trial_settlement":
      return state.trialRuns.length === TRIAL_CASES.length &&
        state.trialSettlement?.passed === true && noFull && state.ending === null;
    case "expansion":
      return false;
    case "full_one_review":
      return state.trialSettlement?.passed === true && state.fullOneRuns.length === 8 &&
        state.fullTwoRuns.length === 0 && state.fullSettlement === null &&
        state.expansionMode !== null && state.ending === null;
    case "full_two_review":
      return state.trialSettlement?.passed === true && state.fullOneRuns.length === 8 &&
        state.fullTwoRuns.length === 8 && state.fullSettlement === null &&
        state.expansionMode !== null && state.ending === null;
    case "final":
      if (state.expansionMode === null) {
        return state.trialSettlement !== null && noFull && isValidEnding(state);
      }
      return state.trialSettlement?.passed === true && state.fullOneRuns.length === 8 &&
        state.fullTwoRuns.length === 8 && state.fullSettlement !== null && isValidEnding(state);
  }
}

function isValidGameState(value: unknown): value is V04GameState {
  if (!isRecord(value) || !hasExactKeys(value, [
    "version", "sessionId", "stage", "company", "notebook", "authority", "trialRuns",
    "fullOneRuns", "fullTwoRuns", "trialSettlement", "fullSettlement",
    "trialBudgetRemaining", "fullBudgetRemaining", "openedCaseId", "auditedCaseIds",
    "skippedTeachingCaseIds", "frozenActions", "expansionMode", "ending",
  ])) return false;
  if (value.version !== 4 || !isNaturalString(value.sessionId) ||
      typeof value.stage !== "string" || !GAME_STAGES.has(value.stage as GameStage) ||
      !isRecord(value.company) || !hasExactKeys(value.company, ["cash", "ownerEnergy", "loanBalance"]) ||
      !isNonnegativeFinite(value.company.cash) || !isNonnegativeFinite(value.company.ownerEnergy) ||
      !isNonnegativeFinite(value.company.loanBalance) || !isNotebook(value.notebook) ||
      !uniqueStrings(value.skippedTeachingCaseIds, new Set(["t01", "t05"])) ||
      !uniqueStrings(value.frozenActions, ACTIONS) || !uniqueStrings(value.auditedCaseIds, ALL_CASE_IDS) ||
      !isNullableString(value.openedCaseId) ||
      !(value.expansionMode === null || value.expansionMode === "cash" || value.expansionMode === "loan") ||
      !(value.ending === null || (typeof value.ending === "string" && ENDINGS.has(value.ending as GameEnding)))) {
    return false;
  }

  const notebook = value.notebook as V04GameState["notebook"];
  const trialRunsValid = isEmptyArray(value.trialRuns) ||
    isRunBatch(value.trialRuns, TRIAL_CASES, notebook.pagesById);
  const fullOneValid = isEmptyArray(value.fullOneRuns) ||
    isRunBatch(value.fullOneRuns, FULL_ONE_CASES, notebook.pagesById);
  const fullTwoValid = isEmptyArray(value.fullTwoRuns) ||
    isRunBatch(value.fullTwoRuns, FULL_TWO_CASES, notebook.pagesById);
  if (!trialRunsValid || !fullOneValid || !fullTwoValid) return false;
  const trialRuns = value.trialRuns as CaseRun[];
  const fullOneRuns = value.fullOneRuns as CaseRun[];
  const fullTwoRuns = value.fullTwoRuns as CaseRun[];
  const allRuns = [...trialRuns, ...fullOneRuns, ...fullTwoRuns];

  if (!validBudget(value.trialBudgetRemaining, TRIAL_CONTRACT.dispositionBudget, trialRuns) ||
      !validBudget(value.fullBudgetRemaining, FULL_CONTRACT.dispositionBudget, [...fullOneRuns, ...fullTwoRuns])) {
    return false;
  }
  const incidentActions = [...new Set(allRuns
    .filter((run) => run.status === "completed" && run.majorIncident)
    .map((run) => run.action))];
  if (!sameStringSet(value.frozenActions, incidentActions) ||
      !isAuthority(value.authority, authorityCeiling(value), value.frozenActions)) return false;
  if (value.skippedTeachingCaseIds.some((caseId) =>
      notebook.usedTeachingWindows.includes(`guided-${caseId}`))) return false;

  if (value.trialSettlement !== null &&
      !sameSettlement(value.trialSettlement, settleContract(TRIAL_CONTRACT, metricsForRuns(trialRuns)))) {
    return false;
  }
  if (value.fullSettlement !== null && !sameSettlement(
    value.fullSettlement,
    settleContract(FULL_CONTRACT, metricsForRuns([...fullOneRuns, ...fullTwoRuns])),
  )) return false;

  const stage = value.stage as GameStage;
  if (value.auditedCaseIds.some((caseId) => !stageAllowsAudit(stage, caseId))) return false;
  if (value.openedCaseId !== null) {
    const currentIds = stage === "trial_review" || stage === "remediation"
      ? TRIAL_CASES.map(({ id }) => id)
      : stage === "full_one_review"
        ? FULL_ONE_CASES.map(({ id }) => id)
        : stage === "full_two_review"
          ? FULL_TWO_CASES.map(({ id }) => id)
          : [];
    if (!currentIds.includes(value.openedCaseId)) return false;
  }
  return validStageShape(value as unknown as V04GameState);
}

function isPersistenceEnvelope(value: unknown): value is PersistenceEnvelope {
  return isRecord(value) && hasExactKeys(value, ["version", "savedAt", "state"]) &&
    value.version === 4 && isIsoTimestamp(value.savedAt) && isValidGameState(value.state);
}

export function serializeGame(state: V04GameState, savedAt = new Date()): string {
  if (!isValidGameState(state)) throw new Error("经营记录状态无效，无法保存");
  return JSON.stringify({ version: 4, savedAt: savedAt.toISOString(), state });
}

export function loadGame(serialized: string): V04GameState | null {
  try {
    const value: unknown = JSON.parse(serialized);
    if (!isPersistenceEnvelope(value)) return null;
    return deepFreeze(value.state);
  } catch {
    return null;
  }
}

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function restoreGame(): V04GameState | null {
  try {
    const serialized = browserStorage()?.getItem(V04_STORAGE_KEY);
    return serialized ? loadGame(serialized) : null;
  } catch {
    return null;
  }
}

export function persistCommittedGame(state: V04GameState, savedAt = new Date()): void {
  try {
    browserStorage()?.setItem(V04_STORAGE_KEY, serializeGame(state, savedAt));
  } catch {
    // The game remains playable when storage is unavailable or full.
  }
}

export function exportFilename(sessionId: string, date = new Date()): string {
  const day = date.toISOString().slice(0, 10).replaceAll("-", "");
  return `zero-employees-v04-${sessionId}-${day}.json`;
}

export function createExportPayload(state: V04GameState, exportedAt = new Date()): ExportEnvelope {
  if (!isValidGameState(state)) throw new Error("经营记录状态无效，无法导出");
  return deepFreeze({ version: 4, exportedAt: exportedAt.toISOString(), state });
}

export function downloadGameExport(state: V04GameState, exportedAt = new Date()): ExportReceipt {
  if (typeof document === "undefined" || typeof Blob === "undefined" ||
      typeof URL === "undefined" || typeof URL.createObjectURL !== "function" ||
      typeof URL.revokeObjectURL !== "function") {
    throw new Error("当前浏览器暂时无法导出经营记录");
  }
  const payload = createExportPayload(state, exportedAt);
  const filename = exportFilename(state.sessionId, exportedAt);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.hidden = true;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }
  return { filename, exportedAt: payload.exportedAt };
}
