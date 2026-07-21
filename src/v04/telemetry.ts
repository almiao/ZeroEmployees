import {
  applyCashExpansion,
  applyLoanExpansion,
  FULL_CONTRACT,
  INITIAL_COMPANY,
  settleContract,
  TRIAL_CONTRACT,
} from "./contracts";
import {
  applySettlementCashFlow,
  FULL_AUTHORITY,
  REVIEW_EXPERIENCE_OPTIONS,
  type GameEnding,
  type V04GameState,
} from "./game";
import { INITIAL_TRIAL_AUTHORITY, REQUIRED_TOOL_BY_ACTION } from "./notebook";
import {
  FULL_ONE_CASES,
  FULL_TWO_CASES,
  INSTALLATION_OPTIONS,
  MISSING_PART_OPTIONS,
  TRIAL_CASES,
  V04_CASES,
} from "./scenarios";
import { metricsForRuns } from "./simulation";
import { GUIDED_PAGE_SPECS } from "./teaching";
import { SERVICE_MANUAL } from "./manual";
import { requiredFindings } from "./verification";
import { verificationSpecFor } from "./verificationContent";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  AuthorityState,
  CaseRun,
  ContractSettlement,
  GameStage,
  ExperiencePage,
  NotebookVersion,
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
const STATUSES = new Set(["completed", "owner_pending"]);
const ENDINGS = new Set<GameEnding>([
  "terminated", "overextended", "small_stable", "scaling", "preferred_provider",
]);
const ALL_CASE_IDS = new Set(V04_CASES.map(({ id }) => id));
const ALL_TOOLS = new Set(FULL_AUTHORITY.enabledTools);
const APPLIED_SUPPLEMENT_ID = "notice-2026-07-lci";
const APPLIED_SUPPLEMENT = (() => {
  const notice = SERVICE_MANUAL.supplements.find(({ id }) => id === APPLIED_SUPPLEMENT_ID);
  if (!notice) throw new Error(`持久化白名单缺少补充通知：${APPLIED_SUPPLEMENT_ID}`);
  return notice;
})();
const APPLIED_SUPPLEMENT_REASON =
  `${APPLIED_SUPPLEMENT.title}已生效：${APPLIED_SUPPLEMENT.text}`;

interface NotebookPageSpec {
  readonly windowId: string;
  readonly page: ExperiencePage;
}

function pageSpec(
  id: string,
  windowId: string,
  sourceCaseId: string,
  option: ExperiencePage["option"],
): NotebookPageSpec {
  const verificationSpec = verificationSpecFor(sourceCaseId);
  // Keep this shape in lockstep with notebook.saveExperience. In particular,
  // the two optional deep-case fields are own properties even when undefined;
  // the persistence whitelist intentionally compares exact object shapes.
  const persistedOption: ExperiencePage["option"] = {
    scope: option.scope,
    sentence: option.sentence,
    problemKinds: [...option.problemKinds],
    requiredEvidence: [...option.requiredEvidence],
    requiredFlags: [...option.requiredFlags],
    actionLadder: [...option.actionLadder],
    autonomousSpendCap: option.autonomousSpendCap,
    escalationFlags: [...option.escalationFlags],
    requiredChecks: option.requiredChecks ? [...option.requiredChecks] : undefined,
    manualClauseIds: option.manualClauseIds ? [...option.manualClauseIds] : undefined,
  };
  const deepOption = verificationSpec
    ? {
        ...persistedOption,
        requiredChecks: requiredFindings(verificationSpec).map((finding) =>
          finding.requirementLabel ?? finding.statement),
        manualClauseIds: [...new Set(verificationSpec.findings.flatMap(({ clauseId }) =>
          clauseId ? [clauseId] : []))],
      }
    : persistedOption;
  return {
    windowId,
    page: {
      id,
      parentPageIds: [],
      sourceCaseIds: [sourceCaseId],
      sentence: deepOption.sentence,
      option: deepOption,
      manualVersion: SERVICE_MANUAL.version,
      staleReason: null,
    },
  };
}

const NOTEBOOK_PAGE_SPECS: ReadonlyMap<string, NotebookPageSpec> = new Map([
  ...MISSING_PART_OPTIONS.map((option) => {
    const id = `page-guided-t01-${option.scope}`;
    return [id, pageSpec(id, "guided-t01", "t01", option)] as const;
  }),
  ...INSTALLATION_OPTIONS.map((option) => {
    const id = `page-guided-t05-${option.scope}`;
    return [id, pageSpec(id, "guided-t05", "t05", option)] as const;
  }),
  ...Object.entries(REVIEW_EXPERIENCE_OPTIONS).map(([caseId, option]) => {
    const id = `page-review-${caseId}`;
    return [id, pageSpec(id, `review-${caseId}`, caseId, option)] as const;
  }),
  ...GUIDED_PAGE_SPECS.map((spec) => {
    const sourceCaseId = spec.page.sourceCaseIds[0];
    return [
      spec.page.id,
      pageSpec(spec.page.id, spec.windowId, sourceCaseId, spec.page.option),
    ] as const;
  }),
]);
const ALLOWED_WINDOWS = new Set(
  [...NOTEBOOK_PAGE_SPECS.values()].map(({ windowId }) => windowId),
);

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

export type PersistenceResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: string };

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

function structurallyEqual(actual: unknown, expected: unknown): boolean {
  if (Object.is(actual, expected)) return true;
  if (Array.isArray(actual) || Array.isArray(expected)) {
    return Array.isArray(actual) && Array.isArray(expected) &&
      actual.length === expected.length &&
      actual.every((entry, index) => structurallyEqual(entry, expected[index]));
  }
  if (!isRecord(actual) || !isRecord(expected)) return false;
  const actualKeys = Object.keys(actual);
  const expectedKeys = Object.keys(expected);
  return actualKeys.length === expectedKeys.length &&
    expectedKeys.every((key) => Object.hasOwn(actual, key) &&
      structurallyEqual(actual[key], expected[key]));
}

function matchesNotebookPage(
  actual: unknown,
  expected: ExperiencePage,
  allowAppliedSupplement: boolean,
): boolean {
  if (structurallyEqual(actual, expected)) return true;
  if (!isRecord(actual) || !isRecord(actual.option)) return false;

  const staleReason = actual.staleReason;
  if (staleReason !== null) {
    const affected = expected.option.manualClauseIds?.some((clauseId) =>
      APPLIED_SUPPLEMENT.affectedClauseIds.includes(clauseId)) ?? false;
    if (!allowAppliedSupplement || !affected || staleReason !== APPLIED_SUPPLEMENT_REASON) {
      return false;
    }
  }

  // JSON.stringify omits own properties whose value is undefined. The notebook
  // writer deliberately materializes these two optional keys, so compare a
  // canonical form while retaining exact-key checks for every other field.
  const editableReviewChecks = typeof actual.id === "string" &&
    actual.id.startsWith("page-review-");
  if (editableReviewChecks) {
    const actualChecks = actual.option.requiredChecks;
    const expectedChecks = expected.option.requiredChecks;
    if (expectedChecks === undefined) {
      if (actualChecks !== undefined) return false;
    } else if (!Array.isArray(actualChecks) ||
        actualChecks.some((check) => typeof check !== "string" || !expectedChecks.includes(check)) ||
        new Set(actualChecks).size !== actualChecks.length) {
      return false;
    }
  }

  const canonicalize = (page: Record<string, unknown>): Record<string, unknown> => {
    if (!isRecord(page.option)) return page;
    const option = { ...page.option };
    if (editableReviewChecks) option.requiredChecks = expected.option.requiredChecks;
    if (option.requiredChecks === undefined) delete option.requiredChecks;
    if (option.manualClauseIds === undefined) delete option.manualClauseIds;
    return { ...page, option, staleReason: null };
  };
  return structurallyEqual(
    canonicalize(actual),
    canonicalize(expected as unknown as Record<string, unknown>),
  );
}

function isNotebook(
  value: unknown,
  allowAppliedSupplement: boolean,
): value is NotebookVersion {
  if (!isRecord(value) || !hasExactKeys(value, [
    "id", "parentId", "activePageIds", "pagesById", "usedTeachingWindows",
  ])) return false;
  if (!isNaturalString(value.id) || !isNullableString(value.parentId) ||
      !uniqueStrings(value.activePageIds) || !isRecord(value.pagesById) ||
      !uniqueStrings(value.usedTeachingWindows, ALLOWED_WINDOWS)) return false;

  const pageIds = Object.keys(value.pagesById);
  if (!sameStringSet(value.activePageIds, pageIds)) return false;
  const pageCount = value.activePageIds.length;
  if (value.id !== `book-${pageCount}` ||
      value.parentId !== (pageCount === 0 ? null : `book-${pageCount - 1}`) ||
      value.usedTeachingWindows.length !== pageCount) {
    return false;
  }
  for (const [index, pageId] of value.activePageIds.entries()) {
    const expected = NOTEBOOK_PAGE_SPECS.get(pageId);
    if (!expected || value.usedTeachingWindows[index] !== expected.windowId ||
        !matchesNotebookPage(
          value.pagesById[pageId],
          expected.page,
          allowAppliedSupplement,
        )) {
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
  ceiling: AuthorityState,
  recalledPage: ExperiencePage | null,
): boolean {
  if (!isRecord(value) || !hasExactKeys(value, [
    "action", "cost", "tool", "authorityCap", "mode",
  ])) return false;
  if (value.action !== step.action || value.cost !== step.cost || value.mode !== mode) return false;
  if (mode === "owner") {
    return value.tool === null && value.authorityCap === null;
  }
  const requiredTool = REQUIRED_TOOL_BY_ACTION[step.action] ?? null;
  const maximum = ceiling.actionCaps[step.action];
  return value.tool === requiredTool && isNonnegativeFinite(value.authorityCap) &&
    maximum !== undefined && value.authorityCap >= step.cost && value.authorityCap <= maximum &&
    (requiredTool === null || ceiling.enabledTools.includes(requiredTool)) &&
    recalledPage !== null && step.cost <= recalledPage.option.autonomousSpendCap;
}

function isValidEchoAudit(
  value: Record<string, unknown>,
  scenario: AftersalesCaseDefinition,
  recalledPage: ExperiencePage,
): boolean {
  const echo = scenario.echo;
  const spec = verificationSpecFor(scenario.id);
  if (!echo || !spec || !recalledPage.sourceCaseIds.includes(echo.sourceCaseId)) return false;

  const taughtChecks = new Set(recalledPage.option.requiredChecks ?? []);
  const expectedFindingIds = echo.checkMap
    .filter(({ sourceCheck }) => taughtChecks.has(sourceCheck))
    .map(({ echoFindingId }) => echoFindingId);
  const expectedFindings = expectedFindingIds.map((findingId) =>
    spec.findings.find(({ id }) => id === findingId));
  if (expectedFindings.some((finding) => finding === undefined)) return false;

  const expectedRecord = expectedFindings.map((finding) => ({
    findingId: finding!.id,
    kind: finding!.kind,
    flag: finding!.flag,
    statement: finding!.statement,
    clauseId: finding!.clauseId ?? null,
  }));
  const expectedClauseIds = [...new Set(expectedFindings.flatMap((finding) =>
    finding?.clauseId ? [finding.clauseId] : []))];
  const complete = expectedFindingIds.length === echo.checkMap.length;
  const expectedAction = complete ? echo.completeAction : echo.incompleteAction;
  const expectedRationale = complete
    ? `欧拉引用“${recalledPage.sentence}”，逐项执行 ${recalledPage.option.requiredChecks?.join("、")} 后完成回声单。`
    : `欧拉引用“${recalledPage.sentence}”，但小本本漏了“${echo.checkMap
        .filter(({ sourceCheck }) => !taughtChecks.has(sourceCheck))
        .map(({ sourceCheck }) => sourceCheck)
        .join("、")}”，甲方质检可追溯到这页经验。`;

  return value.action === expectedAction &&
    structurallyEqual(value.verificationRecord, expectedRecord) &&
    Array.isArray(value.citedClauseIds) &&
    sameStringSet(value.citedClauseIds as string[], expectedClauseIds) &&
    value.responseTurns === 0 && value.qualityAuditPassed === complete &&
    value.rationale === expectedRationale;
}

function isRun(
  value: unknown,
  scenario: AftersalesCaseDefinition,
  pagesById: Readonly<Record<string, unknown>>,
): value is CaseRun {
  if (!isRecord(value)) return false;
  const baseKeys = [
    "scenarioId", "status", "action", "dispositionSpend", "onTime", "satisfied",
    "repeatCase", "majorIncident", "restoresUse", "recalledPageId", "rationale",
    "summary", "authorizationUses",
  ];
  const deepKeys = [
    "verificationRecord", "citedClauseIds", "responseTurns", "qualityAuditPassed",
  ];
  const allowedKeyShapes = [
    baseKeys,
    [...baseKeys, "attempts"],
    [...baseKeys, ...deepKeys],
    [...baseKeys, "attempts", ...deepKeys],
  ];
  if (!allowedKeyShapes.some((keys) => hasExactKeys(value, keys))) return false;
  if (value.scenarioId !== scenario.id || typeof value.status !== "string" ||
      !STATUSES.has(value.status) || typeof value.action !== "string" ||
      !ACTIONS.has(value.action as AftersalesAction) ||
      !isNonnegativeFinite(value.dispositionSpend) || !isBoolean(value.onTime) ||
      !isBoolean(value.satisfied) || !isBoolean(value.repeatCase) ||
      !isBoolean(value.majorIncident) || !isBoolean(value.restoresUse) ||
      !isNullableString(value.recalledPageId) || !isNaturalString(value.rationale) ||
      !isNaturalString(value.summary) || !Array.isArray(value.authorizationUses)) return false;

  const attempts = value.attempts === undefined ? null : value.attempts;
  if (attempts !== null && (!Array.isArray(attempts) || !attempts.every((attempt) =>
    isRecord(attempt) && (
      hasExactKeys(attempt, ["action", "mode", "correctionAnchor"]) ||
      hasExactKeys(attempt, ["action", "mode", "correctionAnchor", "ownerReply"])
    ) &&
    typeof attempt.action === "string" && ACTIONS.has(attempt.action as AftersalesAction) &&
    (attempt.mode === "autonomous" || attempt.mode === "owner") &&
    (attempt.correctionAnchor === null || isNaturalString(attempt.correctionAnchor)) &&
    (attempt.ownerReply === undefined || attempt.ownerReply === null ||
      (isNaturalString(attempt.ownerReply) && attempt.ownerReply.length <= 500))))) {
    return false;
  }

  const hasDeepAudit = value.verificationRecord !== undefined;
  const hasMaterializedEmptyDeepAudit = deepKeys.every((key) =>
    Object.hasOwn(value, key) && value[key] === undefined);
  if (!hasDeepAudit && deepKeys.some((key) => Object.hasOwn(value, key)) &&
      !hasMaterializedEmptyDeepAudit) return false;
  if (hasDeepAudit) {
    if (!Array.isArray(value.verificationRecord) || !value.verificationRecord.length ||
        !value.verificationRecord.every((entry) => isRecord(entry) && hasExactKeys(entry, [
          "findingId", "kind", "statement", "clauseId", "flag",
        ]) && isNaturalString(entry.findingId) && isNaturalString(entry.flag) &&
          isNaturalString(entry.statement) &&
          (entry.kind === "conflict" || entry.kind === "insufficient" || entry.kind === "support") &&
          (entry.clauseId === null || isNaturalString(entry.clauseId))) ||
        !uniqueStrings(value.citedClauseIds) || !isNonnegativeFinite(value.responseTurns) ||
        !isBoolean(value.qualityAuditPassed)) return false;
  }

  if (value.status === "owner_pending") {
    return value.action === "escalate" && value.dispositionSpend === 0 &&
      value.onTime === false && value.satisfied === false && value.repeatCase === false &&
      value.majorIncident === false && value.restoresUse === false &&
      value.recalledPageId === null && value.authorizationUses.length === 0 &&
      (attempts === null || attempts.length === 0);
  }

  const normalizedAttempts = attempts?.length ? attempts : null;
  const recovered = normalizedAttempts !== null && normalizedAttempts.length > 1;
  const attemptRoutes = recovered
    ? normalizedAttempts.map((attempt) => scenario.routes.find(({ action }) => action === attempt.action))
    : [];
  const authorizationUses = value.authorizationUses as unknown[];
  if (recovered) {
    const firstAttempt = normalizedAttempts[0];
    const lastAttempt = normalizedAttempts[normalizedAttempts.length - 1];
    const firstRoute = attemptRoutes[0];
    const lastRoute = attemptRoutes[attemptRoutes.length - 1];
    if (normalizedAttempts.length !== 2 || !firstRoute || !lastRoute ||
        firstAttempt.correctionAnchor !== null ||
        lastAttempt.mode !== "owner" || !isNaturalString(lastAttempt.correctionAnchor) ||
        value.action !== lastRoute.action ||
        value.dispositionSpend !== firstRoute.cost + lastRoute.cost ||
        (value.onTime !== (firstRoute.onTime && lastRoute.onTime) &&
          !(hasDeepAudit && value.onTime === false && firstRoute.onTime && lastRoute.onTime)) ||
        value.satisfied !== lastRoute.satisfied ||
        value.repeatCase !== (firstRoute.repeatCase || lastRoute.repeatCase) ||
        value.majorIncident !== (firstRoute.majorIncident || lastRoute.majorIncident) ||
        value.restoresUse !== lastRoute.restoresUse ||
        authorizationUses.length !== firstRoute.steps.length + lastRoute.steps.length) return false;

    if (firstAttempt.mode === "owner" && value.recalledPageId !== null) return false;
    if (firstAttempt.mode === "autonomous" && !isNaturalString(value.recalledPageId)) return false;
    const recalledPage = firstAttempt.mode === "autonomous"
      ? pagesById[value.recalledPageId as string]
      : null;
    const typedRecalledPage = isRecord(recalledPage)
      ? recalledPage as unknown as ExperiencePage
      : null;
    if (firstAttempt.mode === "autonomous" &&
        (!typedRecalledPage || !typedRecalledPage.option.actionLadder.includes(firstRoute.action))) {
      return false;
    }
    const ceiling = scenario.phase === "trial" ? INITIAL_TRIAL_AUTHORITY : FULL_AUTHORITY;
    return [firstRoute, lastRoute].every((attemptRoute, routeIndex) => {
      const offset = routeIndex === 0 ? 0 : firstRoute.steps.length;
      const mode = routeIndex === 0 ? firstAttempt.mode : "owner" as const;
      return attemptRoute.steps.reduce((total, step) => total + step.cost, 0) === attemptRoute.cost &&
        attemptRoute.steps.every((step, index) => isAuthorizationUse(
          authorizationUses[offset + index],
          step,
          mode,
          ceiling,
          mode === "autonomous" ? typedRecalledPage : null,
        ));
    });
  }

  const route = scenario.routes.find(({ action }) => action === value.action);
  if (!route || value.dispositionSpend !== route.cost ||
      (value.onTime !== route.onTime && !(hasDeepAudit && value.onTime === false && route.onTime)) ||
      value.satisfied !== route.satisfied || value.repeatCase !== route.repeatCase ||
      value.majorIncident !== route.majorIncident || value.restoresUse !== route.restoresUse ||
      value.summary !== route.summary || authorizationUses.length !== route.steps.length ||
      (normalizedAttempts !== null && (normalizedAttempts.length !== 1 ||
        normalizedAttempts[0].action !== route.action))) return false;
  const modes = authorizationUses.map((use) => isRecord(use) ? use.mode : null);
  if (!modes.every((mode) => mode === "owner") &&
      !modes.every((mode) => mode === "autonomous")) {
    return false;
  }
  const mode = modes[0] as "owner" | "autonomous";
  if (normalizedAttempts !== null && normalizedAttempts[0].mode !== mode) return false;
  if (mode === "owner" && value.recalledPageId !== null) return false;
  const recalledPage = mode === "autonomous" && isNaturalString(value.recalledPageId)
    ? pagesById[value.recalledPageId]
    : null;
  const typedRecalledPage = isRecord(recalledPage)
    ? recalledPage as unknown as ExperiencePage
    : null;
  if (mode === "autonomous") {
    if (typedRecalledPage === null) return false;
    const matchesExperience = scenario.echo
      ? isValidEchoAudit(value, scenario, typedRecalledPage)
      : typedRecalledPage.option.problemKinds.some((kind) => scenario.problemKinds.includes(kind)) &&
        typedRecalledPage.option.requiredEvidence.every((kind) => scenario.evidence.includes(kind)) &&
        typedRecalledPage.option.requiredFlags.every((flag) => scenario.flags.includes(flag)) &&
        !typedRecalledPage.option.escalationFlags.some((flag) => scenario.flags.includes(flag)) &&
        typedRecalledPage.option.actionLadder.includes(route.action);
    if (!matchesExperience || route.cost > typedRecalledPage.option.autonomousSpendCap) return false;
  }
  const ceiling = scenario.phase === "trial" ? INITIAL_TRIAL_AUTHORITY : FULL_AUTHORITY;
  if (route.steps.reduce((total, step) => total + step.cost, 0) !== route.cost) return false;
  return route.steps.every((step, index) =>
    isAuthorizationUse(
      authorizationUses[index],
      step,
      mode,
      ceiling,
      typedRecalledPage,
    ));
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

function isRunSubset(
  value: unknown,
  scenarios: readonly AftersalesCaseDefinition[],
  pagesById: Readonly<Record<string, unknown>>,
): value is CaseRun[] {
  if (!Array.isArray(value) || value.length > scenarios.length) return false;
  const ids = value.map((run) => isRecord(run) ? run.scenarioId : null);
  if (new Set(ids).size !== ids.length) return false;
  return value.every((run) => {
    const scenario = isRecord(run) && typeof run.scenarioId === "string"
      ? scenarios.find(({ id }) => id === run.scenarioId)
      : undefined;
    return scenario !== undefined && isRun(run, scenario, pagesById);
  });
}

function isRemediationBaseline(
  value: unknown,
  notebook: NotebookVersion,
): boolean {
  if (!isRecord(value) || !hasExactKeys(value, ["trialRuns", "activePageIds"])) return false;
  const activePageIds = value.activePageIds;
  if (!uniqueStrings(activePageIds)) return false;
  if (activePageIds.length > notebook.activePageIds.length ||
      !activePageIds.every((pageId, index) => notebook.activePageIds[index] === pageId)) {
    return false;
  }
  if (notebook.activePageIds.some((pageId) =>
    pageId.startsWith("page-guided-") && !activePageIds.includes(pageId))) {
    return false;
  }
  const baselinePages = Object.fromEntries(
    activePageIds.map((pageId) => [pageId, notebook.pagesById[pageId]]),
  );
  return isRunBatch(value.trialRuns, TRIAL_CASES, baselinePages);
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

function validTrialSettlement(state: V04GameState, runs: readonly CaseRun[]): boolean {
  if (state.trialSettlement === null) return true;
  const settlementRuns = state.stage === "remediation"
    ? state.remediationBaseline?.trialRuns
    : runs;
  return settlementRuns !== undefined && sameSettlement(
    state.trialSettlement,
    settleContract(TRIAL_CONTRACT, metricsForRuns(settlementRuns)),
  );
}

function validRemediationCausality(state: V04GameState): boolean {
  if (state.stage !== "remediation") return state.remediationBaseline === null;
  if (state.remediationBaseline === null) return false;
  const currentById = new Map(state.trialRuns.map((run) => [run.scenarioId, run]));
  return state.remediationBaseline.trialRuns.every((submitted) =>
    submitted.status === "owner_pending" ||
    structurallyEqual(submitted, currentById.get(submitted.scenarioId)));
}

function validCompanyCausality(state: V04GameState): boolean {
  let expected = { ...INITIAL_COMPANY };
  try {
    if (state.trialSettlement !== null && state.stage !== "remediation") {
      expected = applySettlementCashFlow(expected, state.trialSettlement.deliveryProfit, false);
    }
    if (state.expansionMode === "cash") expected = applyCashExpansion(expected);
    if (state.expansionMode === "loan") expected = applyLoanExpansion(expected);
    if (state.fullSettlement !== null) {
      expected = applySettlementCashFlow(expected, state.fullSettlement.deliveryProfit, true);
    }
  } catch {
    return false;
  }

  return state.company.cash === expected.cash &&
    state.company.loanBalance === expected.loanBalance;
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
      return state.trialRuns.length <= 2 && state.trialRuns.every((run) =>
        (run.scenarioId === "t01" || run.scenarioId === "t05") &&
        run.authorizationUses.every(({ mode }) => mode === "owner")) &&
        state.trialSettlement === null && noFull && guidedHandled.size < 2 && state.ending === null;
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

function validNotebookHistory(state: V04GameState): boolean {
  const pageIds = state.notebook.activePageIds;
  const windows = state.notebook.usedTeachingWindows;
  const t01Confirmed = windows.includes("guided-t01");
  const t05Confirmed = windows.includes("guided-t05");
  const t01Skipped = state.skippedTeachingCaseIds.includes("t01");
  const t05Skipped = state.skippedTeachingCaseIds.includes("t05");
  if ((t01Confirmed && t01Skipped) || (t05Confirmed && t05Skipped)) return false;
  const t01SkippedIndex = state.skippedTeachingCaseIds.indexOf("t01");
  const t05SkippedIndex = state.skippedTeachingCaseIds.indexOf("t05");
  if (t01SkippedIndex >= 0 && t05SkippedIndex >= 0 && t05SkippedIndex < t01SkippedIndex) {
    return false;
  }

  const t01Index = pageIds.findIndex((id) => id.startsWith("page-guided-t01-"));
  const t05Index = pageIds.findIndex((id) => id.startsWith("page-guided-t05-"));
  const firstReviewIndex = pageIds.findIndex((id) => id.startsWith("page-review-"));
  const lastGuidedIndex = Math.max(t01Index, t05Index);
  if (t01Index >= 0 && t05Index >= 0 && t01Index > t05Index) return false;
  if (firstReviewIndex >= 0 && firstReviewIndex < lastGuidedIndex) return false;

  const f04Index = pageIds.indexOf("page-review-f04");
  if (f04Index >= 0 && f04Index !== pageIds.length - 1) return false;
  const hasTrialReviewPage = pageIds.some((id) =>
    id === "page-review-t03" || id === "page-review-t04" || id === "page-review-t07");
  const bothGuidedHandled = (t01Confirmed || t01Skipped) && (t05Confirmed || t05Skipped);

  switch (state.stage) {
    case "welcome":
      return pageIds.length === 0 && state.skippedTeachingCaseIds.length === 0;
    case "teaching":
      return !t05Confirmed && !t05Skipped && !hasTrialReviewPage && f04Index < 0 &&
        (!t01Confirmed || t01Index === 0);
    case "trial_review":
    case "remediation":
    case "trial_settlement":
      return bothGuidedHandled && f04Index < 0;
    case "full_one_review":
    case "full_two_review":
      return bothGuidedHandled && state.expansionMode !== null;
    case "final":
      return bothGuidedHandled &&
        (state.expansionMode !== null || f04Index < 0);
    case "expansion":
      return false;
  }
}

function isValidGameState(value: unknown): value is V04GameState {
  if (!isRecord(value) || !hasExactKeys(value, [
    "version", "sessionId", "stage", "company", "notebook", "authority", "trialRuns",
    "fullOneRuns", "fullTwoRuns", "trialSettlement", "fullSettlement",
    "remediationBaseline",
    "trialBudgetRemaining", "fullBudgetRemaining", "openedCaseId", "auditedCaseIds",
    "skippedTeachingCaseIds", "frozenActions", "expansionMode", "ending",
  ])) return false;
  if (value.version !== 4 || !isNaturalString(value.sessionId) ||
      typeof value.stage !== "string" || !GAME_STAGES.has(value.stage as GameStage) ||
      !isRecord(value.company) || !hasExactKeys(value.company, ["cash", "loanBalance"]) ||
      !isNonnegativeFinite(value.company.cash) ||
      !isNonnegativeFinite(value.company.loanBalance) ||
      !uniqueStrings(value.skippedTeachingCaseIds, new Set(["t01", "t05"])) ||
      !uniqueStrings(value.frozenActions, ACTIONS) || !uniqueStrings(value.auditedCaseIds, ALL_CASE_IDS) ||
      !isNullableString(value.openedCaseId) ||
      !(value.expansionMode === null || value.expansionMode === "cash" || value.expansionMode === "loan") ||
      !(value.ending === null || (typeof value.ending === "string" && ENDINGS.has(value.ending as GameEnding)))) {
    return false;
  }

  const allowAppliedSupplement = value.expansionMode !== null &&
    (value.stage === "full_one_review" || value.stage === "full_two_review" ||
      value.stage === "final");
  if (!isNotebook(value.notebook, allowAppliedSupplement)) return false;

  const state = value as unknown as V04GameState;
  if (!validNotebookHistory(state)) return false;
  const notebook = value.notebook as V04GameState["notebook"];
  const trialRunsValid = isEmptyArray(value.trialRuns) ||
    (value.stage === "teaching"
      ? isRunSubset(value.trialRuns, TRIAL_CASES.filter(({ id }) => id === "t01" || id === "t05"), notebook.pagesById)
      : isRunBatch(value.trialRuns, TRIAL_CASES, notebook.pagesById));
  const fullOneValid = isEmptyArray(value.fullOneRuns) ||
    isRunBatch(value.fullOneRuns, FULL_ONE_CASES, notebook.pagesById);
  const fullTwoValid = isEmptyArray(value.fullTwoRuns) ||
    isRunBatch(value.fullTwoRuns, FULL_TWO_CASES, notebook.pagesById);
  const remediationBaselineValid = value.remediationBaseline === null ||
    isRemediationBaseline(value.remediationBaseline, notebook);
  if (!trialRunsValid || !fullOneValid || !fullTwoValid || !remediationBaselineValid) return false;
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

  if (!validRemediationCausality(state) || !validTrialSettlement(state, trialRuns)) return false;
  if (value.fullSettlement !== null && !sameSettlement(
    value.fullSettlement,
    settleContract(FULL_CONTRACT, metricsForRuns([...fullOneRuns, ...fullTwoRuns])),
  )) return false;

  if (!validCompanyCausality(state)) return false;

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
  return validStageShape(state);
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

export function persistCommittedGame(
  state: V04GameState,
  savedAt = new Date(),
): PersistenceResult {
  try {
    const storage = browserStorage();
    if (!storage) return { ok: false, error: "浏览器存储不可用" };
    storage.setItem(V04_STORAGE_KEY, serializeGame(state, savedAt));
    return { ok: true };
  } catch (error) {
    const message = isRecord(error) && typeof error.message === "string" && error.message
      ? error.message
      : "浏览器存储写入失败";
    return {
      ok: false,
      error: message,
    };
  }
}

export function exportFilename(sessionId: string, date = new Date()): string {
  const day = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");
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
  let link: HTMLAnchorElement | null = null;
  try {
    link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
  } finally {
    link?.remove();
    URL.revokeObjectURL(objectUrl);
  }
  return { filename, exportedAt: payload.exportedAt };
}
