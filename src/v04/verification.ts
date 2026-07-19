/**
 * 深单核验引擎（阶段 A）：原始件、字段与玩家标记。
 * 材料不下结论——矛盾、支持与不足由玩家在字段对上亲手标记，
 * 命中作者化发现才写入《核验记录》，处置路线按核验记录解锁。
 */

import type { AftersalesAction, EvidenceKind } from "./types";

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
}

export type FindingKind = "conflict" | "insufficient" | "support";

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
}

export interface DecoyPair {
  readonly fieldIds: readonly [string, string];
  /** 中性回应：看似可疑但实际无冲突。 */
  readonly response: string;
}

export interface CaseVerificationSpec {
  readonly caseId: string;
  readonly artifacts: readonly EvidenceArtifact[];
  readonly findings: readonly AuthoredFinding[];
  readonly decoys: readonly DecoyPair[];
  /** 未命中任何发现与诱饵时的默认回应。 */
  readonly missResponse: string;
  /** 处置路线要求的发现 id；未列出的路线在打开全部原始件后解锁。 */
  readonly routeRequirements: Readonly<Partial<Record<AftersalesAction, readonly string[]>>>;
}

export interface VerificationState {
  readonly openedArtifactIds: readonly string[];
  readonly confirmedFindingIds: readonly string[];
  readonly missCount: number;
  readonly lastResponse: string | null;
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
  return { openedArtifactIds: [], confirmedFindingIds: [], missCount: 0, lastResponse: null };
}

export function openArtifact(state: VerificationState, artifactId: string): VerificationState {
  if (state.openedArtifactIds.includes(artifactId)) return state;
  return { ...state, openedArtifactIds: [...state.openedArtifactIds, artifactId] };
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
        lastResponse: finding.statement,
      },
      outcome: { type: "finding", finding },
    };
  }

  const decoy = spec.decoys.find((candidate) =>
    pairKey(candidate.fieldIds[0], candidate.fieldIds[1]) === key);
  const response = decoy?.response ?? spec.missResponse;
  return {
    state: { ...state, missCount: state.missCount + 1, lastResponse: response },
    outcome: decoy ? { type: "decoy", response } : { type: "miss", response },
  };
}

export function allArtifactsOpened(
  spec: CaseVerificationSpec,
  state: VerificationState,
): boolean {
  return spec.artifacts.every(({ id }) => state.openedArtifactIds.includes(id));
}

export function routeUnlocked(
  spec: CaseVerificationSpec,
  state: VerificationState,
  action: AftersalesAction,
): boolean {
  const required = spec.routeRequirements[action];
  if (!required) return allArtifactsOpened(spec, state);
  return required.every((findingId) => state.confirmedFindingIds.includes(findingId));
}

export function findingLabel(finding: AuthoredFinding): string {
  return finding.requirementLabel ?? finding.statement;
}

export interface RouteRequirementStatus {
  readonly findingId: string;
  readonly label: string;
  readonly satisfied: boolean;
}

/** 某条路线需要证明的判断及其当前状态；未列出要求的路线返回空数组。 */
export function routeRequirementStatus(
  spec: CaseVerificationSpec,
  state: VerificationState,
  action: AftersalesAction,
): readonly RouteRequirementStatus[] {
  const required = spec.routeRequirements[action] ?? [];
  return required.flatMap((findingId) => {
    const finding = spec.findings.find(({ id }) => id === findingId);
    return finding
      ? [{
        findingId,
        label: findingLabel(finding),
        satisfied: state.confirmedFindingIds.includes(findingId),
      }]
      : [];
  });
}

/** 出现在任何路线要求里的发现（去重，按作者顺序）——核验桌面的“本单待证明”清单。 */
export function requiredFindings(spec: CaseVerificationSpec): readonly AuthoredFinding[] {
  const requiredIds = new Set(Object.values(spec.routeRequirements).flatMap((ids) => ids ?? []));
  return spec.findings.filter(({ id }) => requiredIds.has(id));
}

export function routeLockReason(
  spec: CaseVerificationSpec,
  state: VerificationState,
  action: AftersalesAction,
): string | null {
  if (routeUnlocked(spec, state, action)) return null;
  const required = spec.routeRequirements[action];
  if (!required) return "请先打开全部原始件";
  const missing = routeRequirementStatus(spec, state, action)
    .filter(({ satisfied }) => !satisfied)
    .map(({ label }) => label);
  return `还需证明：${missing.join("、")}`;
}

export interface VerificationRecordEntry {
  readonly findingId: string;
  readonly kind: FindingKind;
  readonly statement: string;
  readonly clauseId: string | null;
}

/** 已确认发现的《核验记录》，按确认顺序排列，甲方质检与教学接口都读它。 */
export function verificationRecord(
  spec: CaseVerificationSpec,
  state: VerificationState,
): readonly VerificationRecordEntry[] {
  return state.confirmedFindingIds.flatMap((findingId) => {
    const finding = spec.findings.find(({ id }) => id === findingId);
    return finding
      ? [{
        findingId,
        kind: finding.kind,
        statement: finding.statement,
        clauseId: finding.clauseId ?? null,
      }]
      : [];
  });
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
  for (const [action, required] of Object.entries(spec.routeRequirements)) {
    for (const findingId of required ?? []) {
      if (!spec.findings.some(({ id }) => id === findingId)) {
        throw new Error(`${spec.caseId}: 路线 ${action} 要求了不存在的发现 ${findingId}`);
      }
    }
  }
}
