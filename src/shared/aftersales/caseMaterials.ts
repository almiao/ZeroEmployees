import type { EvidenceKind } from "./types";

export interface CaseMaterialSection {
  readonly id: "customer_info" | "service_history" | "order_info" | "logistics_info" | "operations" | "service_manual" | "product_manual";
  readonly label: string;
  readonly kinds: readonly EvidenceKind[];
}

/**
 * 公司级固定资料目录。所有客诉单都使用同一顺序；某单没有对应资料时保留空槽，
 * 避免玩家把“页面长得不一样”误当成案件线索。
 */
export const CASE_MATERIAL_SECTIONS: readonly CaseMaterialSection[] = [
  { id: "customer_info", label: "客户信息", kinds: ["customer"] },
  { id: "service_history", label: "服务记录", kinds: ["account", "device", "photo"] },
  { id: "order_info", label: "订单信息", kinds: ["order"] },
  { id: "logistics_info", label: "物流信息", kinds: ["logistics"] },
  { id: "operations", label: "订单操作", kinds: [] },
  { id: "service_manual", label: "服务手册", kinds: ["policy"] },
  { id: "product_manual", label: "产品手册", kinds: [] },
];
