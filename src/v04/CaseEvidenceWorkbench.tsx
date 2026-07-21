import type { AftersalesCaseDefinition, EvidenceKind } from "./types";

export interface EvidenceRecord {
  readonly kind: EvidenceKind;
  readonly label: string;
  readonly source: string;
  readonly detail: string;
}

const LABELS: Readonly<Record<EvidenceKind, string>> = {
  customer: "客户陈述",
  order: "订单记录",
  logistics: "物流记录",
  photo: "客户材料",
  device: "设备记录",
  account: "售后历史",
  policy: "售后政策",
};

const SOURCE_LABELS: Readonly<Record<EvidenceKind, string>> = {
  customer: "当前会话",
  order: "本单订单记录",
  logistics: "本单履约记录",
  photo: "本单客户附件",
  device: "本单设备记录",
  account: "本单售后历史",
  policy: "当前服务手册",
};

function detailFor(
  scenario: AftersalesCaseDefinition,
  kind: EvidenceKind,
  evidenceIndex: number,
): string {
  const customerLines = scenario.transcript
    .filter(({ speaker }) => speaker === "customer")
    .map(({ text }) => text);
  if (kind === "customer") return customerLines.join(" ");

  const companyRecords = scenario.transcript
    .filter(({ speaker }) => speaker === "vera" || speaker === "system")
    .map(({ text }) => text);
  const record = companyRecords[evidenceIndex % Math.max(1, companyRecords.length)];
  return record ?? `${scenario.customer}的“${scenario.title}”本单暂无更多记录。`;
}

/**
 * 普通单没有独立核验剧本时，从当前 case 生成中性的后台记录。
 * 这避免维护第二份会随品类迁移而串台的材料表，也不会附带 finding/tone。
 * 深单仍由 verificationContent.ts 中同 case 的作者化原始字段覆盖。
 */
export function evidenceRecordsFor(
  scenario: AftersalesCaseDefinition,
): readonly EvidenceRecord[] {
  return scenario.evidence.map((kind, index) => ({
    kind,
    label: LABELS[kind],
    source: SOURCE_LABELS[kind],
    detail: detailFor(scenario, kind, index),
  }));
}

export function hasAuthoredEvidence(scenario: AftersalesCaseDefinition): boolean {
  return evidenceRecordsFor(scenario).length === scenario.evidence.length;
}
