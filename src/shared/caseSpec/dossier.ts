import type { EvidenceItem, EvidenceKind } from "./types";

/**
 * 公司级固定资料目录。所有客诉单都用同一顺序、同一分区；某单没有对应资料时留空槽，
 * 避免玩家把“页面长得不一样”误当成案件线索。舞弊单的破绽藏在其中某一份资料里。
 */
export interface DossierSection {
  readonly id: string;
  readonly label: string;
  /** 该分区放在“工作台后台”还是“客户在会话中提供”。 */
  readonly origin: "workbench" | "customer";
  readonly kinds: readonly EvidenceKind[];
}

export const DOSSIER_SECTIONS: readonly DossierSection[] = [
  { id: "customer", label: "客户信息", origin: "customer", kinds: ["customer"] },
  { id: "order", label: "订单信息", origin: "workbench", kinds: ["order"] },
  { id: "logistics", label: "物流信息", origin: "workbench", kinds: ["logistics"] },
  { id: "account", label: "服务记录", origin: "workbench", kinds: ["account", "device", "photo"] },
  { id: "policy", label: "服务手册", origin: "workbench", kinds: ["policy"] },
];

const KIND_RULES: readonly [RegExp, EvidenceKind][] = [
  [/手册|政策|条款|服务公告|公告/, "policy"],
  [/物流|运单|揽收|快递|承运/, "logistics"],
  [/账号|补发历史|风控|挂售|检测报告|维修|服务记录|历史/, "account"],
  [/遥测|激活|序列号|IMEI|设备档案|关于本机|绑定/, "device"],
  [/照片|近照|显微|开箱照|查验照|截图|视频关键帧|图$/, "photo"],
  [/出库|装箱|称重|订单|补件|价保|系统/, "order"],
  [/客户|陈述|留言|自述/, "customer"],
];

/** 从证据的“来源与出现时机”推断它归入哪个资料分区。 */
export function inferEvidenceKind(source: string): EvidenceKind {
  for (const [pattern, kind] of KIND_RULES) {
    if (pattern.test(source)) return kind;
  }
  return "order";
}

/** 兼容照片场景的语义查询；资料归属只读取 CaseSpec.disclosure。 */
export function isCustomerSubmittedPhoto(evidence: EvidenceItem): boolean {
  return evidence.kind === "photo" && evidence.disclosure.channel === "customer";
}

export function isWorkbenchEvidence(evidence: EvidenceItem): boolean {
  return evidence.disclosure.channel === "workbench";
}
