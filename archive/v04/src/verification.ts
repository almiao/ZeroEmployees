/**
 * 深单核验引擎（阶段 A）：原始件、字段与玩家标记。
 * 材料不下结论——矛盾、支持与不足由玩家在字段对上亲手标记，
 * 命中作者化发现才写入《核验记录》，处置路线按核验记录解锁。
 */

import type { AftersalesAction, EvidenceKind } from "./types";
import { clauseById } from "./manual";

export interface EvidenceField {
  readonly id: string;
  readonly label: string;
  readonly value: string;
}

export interface EvidenceArtifact {
  readonly id: string;
  readonly kind: EvidenceKind;
  readonly source: string;
  readonly fields: readonly EvidenceField[];
  /** 只有执行指定追问后才会进入材料栏。 */
  readonly revealedByFollowUpId?: string;
}

export type FindingKind = "conflict" | "insufficient" | "support";

export type AnomalyReasonKind =
  | "scope"
  | "timeline"
  | "identity"
  | "provenance"
  | "policy"
  | "history";

export interface AnomalyReason {
  readonly id: string;
  readonly kind: AnomalyReasonKind;
  readonly label: string;
  readonly detail: string;
}

/** 客户消息中的可核实主张。异常标是调查起点，不代表客户有错。 */
export interface CustomerStatementSpec {
  readonly id: string;
  readonly speaker: string;
  readonly quote: string;
  readonly reasons: readonly AnomalyReason[];
  readonly followUpIds: readonly string[];
  readonly findingIds: readonly string[];
}

/** 玩家标记时必须给出的主张：两项对不上，还是相互印证。 */
export type MarkClaim = "mismatch" | "corroborate";

export interface AuthoredFinding {
  readonly id: string;
  readonly kind: FindingKind;
  readonly fieldIds: readonly [string, string];
  /** 写入核验记录的一句话结论，玩家标记命中后出现。 */
  readonly statement: string;
  /** 路线解锁槽里显示的短标签，如“划痕到货当日已存在”。缺省用 statement。 */
  readonly requirementLabel?: string;
  /** 关联的手册条款号，如 "2.1"。 */
  readonly clauseId?: string;
  /** 命中后生成的业务 flag；玩家与欧拉共用同一套核验结果。 */
  readonly flag: string;
}

export interface DecoyPair {
  readonly fieldIds: readonly [string, string];
  /** 中性回应：看似可疑但实际无冲突。 */
  readonly response: string;
}

export interface FollowUpSpec {
  readonly id: string;
  readonly label: string;
  readonly target: "customer" | "logistics" | "service_center" | "warehouse";
  readonly response: string;
  readonly turnCost: number;
  readonly approach?: "clarify" | "specific" | "challenge" | "request_evidence";
  readonly responseKind?: "corrected" | "maintained" | "explained" | "refused" | "new_evidence";
  readonly revisedStatement?: string;
}

export interface DeepRouteRequirement {
  readonly findingIds: readonly string[];
  readonly openedClauseIds?: readonly string[];
  readonly citedClauseIds?: readonly string[];
}

export type RouteRequirement = readonly string[] | DeepRouteRequirement;

export interface CaseVerificationSpec {
  readonly caseId: string;
  readonly statements: readonly CustomerStatementSpec[];
  readonly artifacts: readonly EvidenceArtifact[];
  readonly findings: readonly AuthoredFinding[];
  readonly decoys: readonly DecoyPair[];
  readonly followUps?: readonly FollowUpSpec[];
  /** 结案复盘的响应效率参考值；不会限制继续追问或核验。 */
  readonly responseEfficiencyTarget?: number;
  /** 未命中任何发现与诱饵时的默认回应。 */
  readonly missResponse: string;
  /** 处置路线要求的发现 id；未列出的路线在打开全部原始件后解锁。 */
  readonly routeRequirements: Readonly<Partial<Record<AftersalesAction, RouteRequirement>>>;
}

export interface VerificationState {
  readonly openedArtifactIds: readonly string[];
  readonly confirmedFindingIds: readonly string[];
  readonly askedFollowUpIds: readonly string[];
  readonly openedClauseIds: readonly string[];
  readonly citedClauseIds: readonly string[];
  readonly missCount: number;
  readonly responseTurns: number;
  readonly lastResponse: string | null;
  readonly flaggedStatements: readonly FlaggedStatement[];
  readonly assessments: readonly FindingAssessment[];
  readonly activeCitationIds: readonly string[];
  readonly usedCitationIds: readonly string[];
  readonly discoveredRelationIds: readonly string[];
}

export type EvidenceCitationKind = "statement" | "field" | "clause";

export interface EvidenceCitation {
  readonly id: string;
  readonly kind: EvidenceCitationKind;
  readonly source: string;
  readonly label: string;
  readonly value: string;
}

export interface CitationComparison {
  readonly kind: "conflict" | "related" | "independent";
  readonly findingId: string | null;
  readonly label: string | null;
}

export interface FlaggedStatement {
  readonly statementId: string;
  readonly reasonId: string;
}

export type AssessmentConclusion = "support" | "mismatch" | "insufficient";

export interface FindingAssessment {
  readonly findingId: string;
  readonly conclusion: AssessmentConclusion;
}

export type MarkOutcome =
  | { readonly type: "finding"; readonly finding: AuthoredFinding }
  | { readonly type: "repeat"; readonly finding: AuthoredFinding }
  | { readonly type: "wrong_claim"; readonly response: string }
  | { readonly type: "decoy"; readonly response: string }
  | { readonly type: "miss"; readonly response: string };

const WRONG_CLAIM_RESPONSE = "这两项之间确实存在关系，但不是你标记的那种。";

function claimMatches(kind: FindingKind, claim: MarkClaim): boolean {
  return claim === (kind === "support" ? "corroborate" : "mismatch");
}

export function initialVerification(): VerificationState {
  return {
    openedArtifactIds: [],
    confirmedFindingIds: [],
    askedFollowUpIds: [],
    openedClauseIds: [],
    citedClauseIds: [],
    missCount: 0,
    responseTurns: 0,
    lastResponse: null,
    flaggedStatements: [],
    assessments: [],
    activeCitationIds: [],
    usedCitationIds: [],
    discoveredRelationIds: [],
  };
}

/** 兼容旧存档只保存阶段 A 字段的情况。 */
export function normalizeVerification(state: Partial<VerificationState>): VerificationState {
  return {
    openedArtifactIds: state.openedArtifactIds ?? [],
    confirmedFindingIds: state.confirmedFindingIds ?? [],
    askedFollowUpIds: state.askedFollowUpIds ?? [],
    openedClauseIds: state.openedClauseIds ?? [],
    citedClauseIds: state.citedClauseIds ?? [],
    missCount: state.missCount ?? 0,
    responseTurns: state.responseTurns ?? 0,
    lastResponse: state.lastResponse ?? null,
    flaggedStatements: state.flaggedStatements ?? [],
    assessments: state.assessments ?? [],
    activeCitationIds: state.activeCitationIds ?? [],
    usedCitationIds: state.usedCitationIds ?? [],
    discoveredRelationIds: state.discoveredRelationIds ?? [],
  };
}

function citationById(spec: CaseVerificationSpec, citationId: string): EvidenceCitation | null {
  const separator = citationId.indexOf(":");
  if (separator < 0) return null;
  const kind = citationId.slice(0, separator) as EvidenceCitationKind;
  const id = citationId.slice(separator + 1);
  if (kind === "statement") {
    const statement = spec.statements.find((candidate) => candidate.id === id);
    return statement ? {
      id: citationId,
      kind,
      source: statement.speaker,
      label: "客户原话",
      value: statement.quote,
    } : null;
  }
  if (kind === "field") {
    const located = fieldById(spec, id);
    return located ? {
      id: citationId,
      kind,
      source: located.artifact.source,
      label: located.field.label,
      value: located.field.value,
    } : null;
  }
  if (kind === "clause") {
    const clause = clauseById(id);
    return clause ? {
      id: citationId,
      kind,
      source: `售后服务手册 ${clause.id}`,
      label: clause.title,
      value: clause.text,
    } : null;
  }
  return null;
}

function citationFieldId(citationId: string): string | null {
  return citationId.startsWith("field:") ? citationId.slice("field:".length) : null;
}

function findingForCitationIds(
  spec: CaseVerificationSpec,
  citationIds: readonly string[],
): AuthoredFinding | null {
  if (citationIds.length !== 2) return null;
  const fieldIds = citationIds.map(citationFieldId);
  if (fieldIds.some((id) => id === null)) return null;
  const key = pairKey(fieldIds[0]!, fieldIds[1]!);
  return spec.findings.find((candidate) =>
    pairKey(candidate.fieldIds[0], candidate.fieldIds[1]) === key) ?? null;
}

export function activeCitations(
  spec: CaseVerificationSpec,
  state: VerificationState,
): readonly EvidenceCitation[] {
  return state.activeCitationIds.flatMap((citationId) => {
    const citation = citationById(spec, citationId);
    return citation ? [citation] : [];
  });
}

export function citationComparison(
  spec: CaseVerificationSpec,
  state: VerificationState,
): CitationComparison | null {
  if (state.activeCitationIds.length !== 2) return null;
  const finding = findingForCitationIds(spec, state.activeCitationIds);
  if (finding) {
    return finding.kind === "conflict"
      ? { kind: "conflict", findingId: finding.id, label: "记录不一致" }
      : { kind: "related", findingId: finding.id, label: null };
  }
  const fieldIds = state.activeCitationIds.map(citationFieldId);
  const decoy = fieldIds.every((id): id is string => id !== null) && spec.decoys.some((candidate) =>
    pairKey(candidate.fieldIds[0], candidate.fieldIds[1]) === pairKey(fieldIds[0], fieldIds[1]));
  return decoy
    ? { kind: "related", findingId: null, label: null }
    : { kind: "independent", findingId: null, label: null };
}

export function toggleCitation(
  spec: CaseVerificationSpec,
  state: VerificationState,
  citationId: string,
): VerificationState {
  if (!citationById(spec, citationId)) throw new Error(`引用来源不存在：${citationId}`);
  if (state.activeCitationIds.includes(citationId)) {
    return {
      ...state,
      activeCitationIds: state.activeCitationIds.filter((id) => id !== citationId),
    };
  }
  const activeCitationIds = [...state.activeCitationIds, citationId].slice(-2);
  const finding = findingForCitationIds(spec, activeCitationIds);
  if (!finding) return { ...state, activeCitationIds };
  return {
    ...state,
    activeCitationIds,
    confirmedFindingIds: state.confirmedFindingIds.includes(finding.id)
      ? state.confirmedFindingIds
      : [...state.confirmedFindingIds, finding.id],
    discoveredRelationIds: state.discoveredRelationIds.includes(finding.id)
      ? state.discoveredRelationIds
      : [...state.discoveredRelationIds, finding.id],
    assessments: [
      ...state.assessments.filter(({ findingId }) => findingId !== finding.id),
      { findingId: finding.id, conclusion: expectedConclusion(finding.kind) },
    ],
  };
}

export function commitCitations(state: VerificationState): VerificationState {
  return {
    ...state,
    activeCitationIds: [],
    usedCitationIds: [...new Set([...state.usedCitationIds, ...state.activeCitationIds])],
  };
}

export function flagStatement(
  spec: CaseVerificationSpec,
  state: VerificationState,
  statementId: string,
  reasonId: string,
): VerificationState {
  const statement = spec.statements.find(({ id }) => id === statementId);
  if (!statement) throw new Error(`客户陈述不存在：${statementId}`);
  if (!statement.reasons.some(({ id }) => id === reasonId)) {
    throw new Error(`异常理由不存在：${reasonId}`);
  }
  const withoutPrevious = state.flaggedStatements.filter((entry) => entry.statementId !== statementId);
  return {
    ...state,
    flaggedStatements: [...withoutPrevious, { statementId, reasonId }],
    lastResponse: "已标为待核验。这只是调查起点，不代表客户陈述有误。",
  };
}

/** 从会话消息直接建立核验项。原因码由案例/产品流程提供，不让玩家重复做分类题。 */
export function createVerificationItem(
  spec: CaseVerificationSpec,
  state: VerificationState,
  statementId: string,
): VerificationState {
  const statement = spec.statements.find(({ id }) => id === statementId);
  if (!statement) throw new Error(`客户陈述不存在：${statementId}`);
  if (statementIsFlagged(state, statementId)) return state;
  const reason = statement.reasons[0];
  if (!reason) throw new Error(`客户陈述缺少核验分类：${statementId}`);
  return flagStatement(spec, state, statementId, reason.id);
}

export function statementIsFlagged(state: VerificationState, statementId: string): boolean {
  return state.flaggedStatements.some((entry) => entry.statementId === statementId);
}

export function openArtifact(state: VerificationState, artifactId: string): VerificationState {
  if (state.openedArtifactIds.includes(artifactId)) return state;
  return { ...state, openedArtifactIds: [...state.openedArtifactIds, artifactId] };
}

export function availableArtifacts(
  spec: CaseVerificationSpec,
  state: VerificationState,
): readonly EvidenceArtifact[] {
  return spec.artifacts.filter(({ revealedByFollowUpId }) =>
    !revealedByFollowUpId || state.askedFollowUpIds.includes(revealedByFollowUpId));
}

export function askFollowUp(
  spec: CaseVerificationSpec,
  state: VerificationState,
  followUpId: string,
): VerificationState {
  const followUp = spec.followUps?.find(({ id }) => id === followUpId);
  if (!followUp) throw new Error(`追问不存在：${followUpId}`);
  if (state.askedFollowUpIds.includes(followUpId)) {
    return { ...state, lastResponse: followUp.response };
  }
  return {
    ...state,
    askedFollowUpIds: [...state.askedFollowUpIds, followUpId],
    responseTurns: state.responseTurns + followUp.turnCost,
    lastResponse: followUp.response,
  };
}

function artifactForField(spec: CaseVerificationSpec, fieldId: string): EvidenceArtifact | null {
  return spec.artifacts.find(({ fields }) => fields.some(({ id }) => id === fieldId)) ?? null;
}

export function findingReady(
  spec: CaseVerificationSpec,
  state: VerificationState,
  findingId: string,
): boolean {
  const finding = spec.findings.find(({ id }) => id === findingId);
  if (!finding) return false;
  return finding.fieldIds.every((fieldId) => {
    const artifact = artifactForField(spec, fieldId);
    return artifact !== null && state.openedArtifactIds.includes(artifact.id);
  });
}

function expectedConclusion(kind: FindingKind): AssessmentConclusion {
  if (kind === "support") return "support";
  if (kind === "conflict") return "mismatch";
  return "insufficient";
}

/** 记录人工核对结论。系统接受记录，不在当前步骤充当真假裁判。 */
export function assessFinding(
  spec: CaseVerificationSpec,
  state: VerificationState,
  findingId: string,
  conclusion: AssessmentConclusion,
): VerificationState {
  const finding = spec.findings.find(({ id }) => id === findingId);
  if (!finding) throw new Error(`核证任务不存在：${findingId}`);
  const statement = spec.statements.find((candidate) => candidate.findingIds.includes(findingId));
  if (statement && !statementIsFlagged(state, statement.id)) {
    throw new Error("请先引用客户消息建立核验项");
  }
  if (!findingReady(spec, state, findingId)) {
    throw new Error("请先打开本项核证需要的后台材料");
  }

  const assessments = [
    ...state.assessments.filter((entry) => entry.findingId !== findingId),
    { findingId, conclusion },
  ];
  const accurate = conclusion === expectedConclusion(finding.kind);
  const confirmedFindingIds = accurate
    ? [...state.confirmedFindingIds.filter((id) => id !== findingId), findingId]
    : state.confirmedFindingIds.filter((id) => id !== findingId);
  return {
    ...state,
    assessments,
    confirmedFindingIds,
    lastResponse: "核对结论已记入本单。结案质检会按原始来源复核。",
  };
}

export function assessmentAccurate(spec: CaseVerificationSpec, assessment: FindingAssessment): boolean {
  const finding = spec.findings.find(({ id }) => id === assessment.findingId);
  return Boolean(finding && assessment.conclusion === expectedConclusion(finding.kind));
}

export function openManualClause(state: VerificationState, clauseId: string): VerificationState {
  if (state.openedClauseIds.includes(clauseId)) return state;
  return { ...state, openedClauseIds: [...state.openedClauseIds, clauseId] };
}

export function citeManualClause(state: VerificationState, clauseId: string): VerificationState {
  if (!state.openedClauseIds.includes(clauseId)) {
    throw new Error(`请先打开手册条款 ${clauseId}`);
  }
  if (state.citedClauseIds.includes(clauseId)) return state;
  return { ...state, citedClauseIds: [...state.citedClauseIds, clauseId] };
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join("|");
}

export function fieldById(
  spec: CaseVerificationSpec,
  fieldId: string,
): { artifact: EvidenceArtifact; field: EvidenceField } | null {
  for (const artifact of spec.artifacts) {
    const field = artifact.fields.find(({ id }) => id === fieldId);
    if (field) return { artifact, field };
  }
  return null;
}

export function markPair(
  spec: CaseVerificationSpec,
  state: VerificationState,
  fieldA: string,
  fieldB: string,
  claim: MarkClaim,
): { state: VerificationState; outcome: MarkOutcome } {
  if (fieldA === fieldB) throw new Error("不能对同一个字段自我标记。");
  const located = [fieldA, fieldB].map((fieldId) => fieldById(spec, fieldId));
  if (located.some((entry) => entry === null)) {
    throw new Error(`字段不存在：${fieldA} / ${fieldB}`);
  }
  const unopened = located.find(
    (entry) => entry && !state.openedArtifactIds.includes(entry.artifact.id),
  );
  if (unopened) throw new Error(`原始件尚未打开：${unopened.artifact.id}`);

  const key = pairKey(fieldA, fieldB);
  const finding = spec.findings.find((candidate) =>
    pairKey(candidate.fieldIds[0], candidate.fieldIds[1]) === key);
  if (finding) {
    if (!claimMatches(finding.kind, claim)) {
      return {
        state: {
          ...state,
          missCount: state.missCount + 1,
          responseTurns: state.responseTurns + 1,
          lastResponse: WRONG_CLAIM_RESPONSE,
        },
        outcome: { type: "wrong_claim", response: WRONG_CLAIM_RESPONSE },
      };
    }
    if (state.confirmedFindingIds.includes(finding.id)) {
      return {
        state: { ...state, lastResponse: finding.statement },
        outcome: { type: "repeat", finding },
      };
    }
    return {
      state: {
        ...state,
        confirmedFindingIds: [...state.confirmedFindingIds, finding.id],
        assessments: [
          ...state.assessments.filter((entry) => entry.findingId !== finding.id),
          { findingId: finding.id, conclusion: expectedConclusion(finding.kind) },
        ],
        lastResponse: finding.statement,
      },
      outcome: { type: "finding", finding },
    };
  }

  const decoy = spec.decoys.find((candidate) =>
    pairKey(candidate.fieldIds[0], candidate.fieldIds[1]) === key);
  const response = decoy?.response ?? spec.missResponse;
  return {
    state: {
      ...state,
      missCount: state.missCount + 1,
      responseTurns: state.responseTurns + 1,
      lastResponse: response,
    },
    outcome: decoy ? { type: "decoy", response } : { type: "miss", response },
  };
}

export function allArtifactsOpened(
  spec: CaseVerificationSpec,
  state: VerificationState,
): boolean {
  return availableArtifacts(spec, state).every(({ id }) => state.openedArtifactIds.includes(id));
}

function normalizedRequirement(requirement: RouteRequirement | undefined): DeepRouteRequirement | null {
  if (!requirement) return null;
  return Array.isArray(requirement)
    ? { findingIds: requirement }
    : requirement as DeepRouteRequirement;
}

export function routeUnlocked(
  spec: CaseVerificationSpec,
  state: VerificationState,
  action: AftersalesAction,
): boolean {
  const required = normalizedRequirement(spec.routeRequirements[action]);
  if (!required) return allArtifactsOpened(spec, state);
  return required.findingIds.every((findingId) => state.assessments.some((entry) => entry.findingId === findingId)) &&
    (required.openedClauseIds ?? []).every((clauseId) => state.openedClauseIds.includes(clauseId)) &&
    (required.citedClauseIds ?? []).every((clauseId) => state.citedClauseIds.includes(clauseId));
}

export function findingLabel(finding: AuthoredFinding): string {
  return finding.requirementLabel ?? finding.statement;
}

export interface RouteRequirementStatus {
  readonly findingId: string;
  readonly label: string;
  readonly satisfied: boolean;
}

/** 某条路线依赖的核验判断及其当前状态；未列出要求的路线返回空数组。 */
export function routeRequirementStatus(
  spec: CaseVerificationSpec,
  state: VerificationState,
  action: AftersalesAction,
): readonly RouteRequirementStatus[] {
  const required = normalizedRequirement(spec.routeRequirements[action]);
  return (required?.findingIds ?? []).flatMap((findingId) => {
    const finding = spec.findings.find(({ id }) => id === findingId);
    return finding
      ? [{
        findingId,
        label: findingLabel(finding),
        satisfied: state.assessments.some((entry) => entry.findingId === findingId),
      }]
      : [];
  });
}

/** 出现在任何路线要求里的发现，供结案教学与经验记录使用。 */
export function requiredFindings(spec: CaseVerificationSpec): readonly AuthoredFinding[] {
  const requiredIds = new Set(Object.values(spec.routeRequirements).flatMap((requirement) =>
    normalizedRequirement(requirement)?.findingIds ?? []));
  return spec.findings.filter(({ id }) => requiredIds.has(id));
}

export function routeLockReason(
  spec: CaseVerificationSpec,
  state: VerificationState,
  action: AftersalesAction,
): string | null {
  if (routeUnlocked(spec, state, action)) return null;
  const required = normalizedRequirement(spec.routeRequirements[action]);
  if (!required) return "请先核对原始材料";
  const missingFinding = required.findingIds.some(
    (findingId) => !state.assessments.some((entry) => entry.findingId === findingId),
  );
  const unopenedClauses = (required.openedClauseIds ?? [])
    .filter((clauseId) => !state.openedClauseIds.includes(clauseId));
  const uncitedClauses = (required.citedClauseIds ?? [])
    .filter((clauseId) => !state.citedClauseIds.includes(clauseId));
  const reasons = [
    missingFinding ? "还未记录这项处置要求的全部核对结论" : null,
    unopenedClauses.length
      ? "请查阅与这项处置相关的手册依据"
      : uncitedClauses.length
        ? "请为这项处置引用手册依据"
        : null,
  ].filter((reason): reason is string => reason !== null);
  return reasons.join("；");
}

export interface VerificationRecordEntry {
  readonly findingId: string;
  readonly kind: FindingKind;
  readonly statement: string;
  readonly clauseId: string | null;
  readonly flag: string;
}

/** 已确认发现的《核验记录》，按确认顺序排列，甲方质检与教学接口都读它。 */
export function verificationRecord(
  spec: CaseVerificationSpec,
  state: VerificationState,
): readonly VerificationRecordEntry[] {
  const conclusionLabel: Readonly<Record<AssessmentConclusion, string>> = {
    support: "现有材料支持这项陈述",
    mismatch: "现有材料与这项陈述不一致",
    insufficient: "现有材料仍不足以判断",
  };
  return state.assessments.flatMap((assessment) => {
    const findingId = assessment.findingId;
    const finding = spec.findings.find(({ id }) => id === findingId);
    return finding
      ? [{
        findingId,
        kind: assessment.conclusion === "mismatch"
          ? "conflict" as const
          : assessment.conclusion === "support"
            ? "support" as const
            : "insufficient" as const,
        statement: `${findingLabel(finding)}：${conclusionLabel[assessment.conclusion]}。`,
        clauseId: finding.clauseId ?? null,
        flag: finding.flag,
      }]
      : [];
  });
}

export function verificationFlags(
  spec: CaseVerificationSpec,
  state: VerificationState,
): readonly string[] {
  return state.assessments
    .filter((assessment) => assessmentAccurate(spec, assessment))
    .flatMap(({ findingId }) => {
      const finding = spec.findings.find(({ id }) => id === findingId);
      return finding ? [finding.flag] : [];
    });
}

export function verificationAssessmentsAccurate(
  spec: CaseVerificationSpec,
  state: VerificationState,
): boolean {
  return state.assessments.length > 0 &&
    state.assessments.every((assessment) => assessmentAccurate(spec, assessment));
}

export function verificationOnTime(
  spec: CaseVerificationSpec,
  state: VerificationState,
): boolean {
  return state.responseTurns <= (spec.responseEfficiencyTarget ?? Number.POSITIVE_INFINITY);
}

export function assertVerificationSpec(spec: CaseVerificationSpec): void {
  const fieldIds = new Set(
    spec.artifacts.flatMap(({ fields }) => fields.map(({ id }) => id)),
  );
  const artifactIds = spec.artifacts.map(({ id }) => id);
  if (new Set(artifactIds).size !== artifactIds.length) {
    throw new Error(`${spec.caseId}: 原始件 id 重复`);
  }
  if (fieldIds.size !== spec.artifacts.reduce((sum, { fields }) => sum + fields.length, 0)) {
    throw new Error(`${spec.caseId}: 字段 id 重复`);
  }
  const pairKeys = new Set<string>();
  for (const finding of spec.findings) {
    if (!finding.flag.trim()) throw new Error(`${spec.caseId}: 发现缺少业务 flag`);
    for (const fieldId of finding.fieldIds) {
      if (!fieldIds.has(fieldId)) throw new Error(`${spec.caseId}: 发现引用了不存在的字段 ${fieldId}`);
    }
    const key = pairKey(finding.fieldIds[0], finding.fieldIds[1]);
    if (pairKeys.has(key)) throw new Error(`${spec.caseId}: 字段对被重复作者化 ${key}`);
    pairKeys.add(key);
  }
  for (const decoy of spec.decoys) {
    for (const fieldId of decoy.fieldIds) {
      if (!fieldIds.has(fieldId)) throw new Error(`${spec.caseId}: 诱饵引用了不存在的字段 ${fieldId}`);
    }
    const key = pairKey(decoy.fieldIds[0], decoy.fieldIds[1]);
    if (pairKeys.has(key)) throw new Error(`${spec.caseId}: 字段对被重复作者化 ${key}`);
    pairKeys.add(key);
  }
  const followUpIds = new Set((spec.followUps ?? []).map(({ id }) => id));
  if (followUpIds.size !== (spec.followUps ?? []).length) {
    throw new Error(`${spec.caseId}: 追问 id 重复`);
  }
  for (const artifact of spec.artifacts) {
    if (artifact.revealedByFollowUpId && !followUpIds.has(artifact.revealedByFollowUpId)) {
      throw new Error(`${spec.caseId}: 原始件引用了不存在的追问 ${artifact.revealedByFollowUpId}`);
    }
  }
  const statementIds = new Set(spec.statements.map(({ id }) => id));
  if (statementIds.size !== spec.statements.length) {
    throw new Error(`${spec.caseId}: 客户陈述 id 重复`);
  }
  for (const statement of spec.statements) {
    if (!statement.quote.trim() || !statement.reasons.length) {
      throw new Error(`${spec.caseId}: 客户陈述缺少原话或异常理由`);
    }
    const reasonIds = statement.reasons.map(({ id }) => id);
    if (new Set(reasonIds).size !== reasonIds.length) {
      throw new Error(`${spec.caseId}: 客户陈述 ${statement.id} 的异常理由重复`);
    }
    for (const followUpId of statement.followUpIds) {
      if (!followUpIds.has(followUpId)) {
        throw new Error(`${spec.caseId}: 客户陈述引用了不存在的追问 ${followUpId}`);
      }
    }
    for (const findingId of statement.findingIds) {
      if (!spec.findings.some(({ id }) => id === findingId)) {
        throw new Error(`${spec.caseId}: 客户陈述引用了不存在的核证任务 ${findingId}`);
      }
    }
  }
  for (const [action, routeRequirement] of Object.entries(spec.routeRequirements)) {
    const required = normalizedRequirement(routeRequirement);
    for (const findingId of required?.findingIds ?? []) {
      if (!spec.findings.some(({ id }) => id === findingId)) {
        throw new Error(`${spec.caseId}: 路线 ${action} 要求了不存在的发现 ${findingId}`);
      }
    }
  }
}
