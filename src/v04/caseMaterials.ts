import type { EvidenceKind } from "./types";

export interface CaseMaterialSection {
  readonly id: "customer_order" | "product_service" | "fulfillment" | "policy";
  readonly label: string;
  readonly kinds: readonly EvidenceKind[];
}

/**
 * 公司级固定资料目录。所有客诉单都使用同一顺序；某单没有对应资料时保留空槽，
 * 避免玩家把“页面长得不一样”误当成案件线索。
 */
export const CASE_MATERIAL_SECTIONS: readonly CaseMaterialSection[] = [
  { id: "customer_order", label: "客户与订单", kinds: ["customer", "order"] },
  { id: "product_service", label: "产品与设备", kinds: ["device", "photo"] },
  { id: "fulfillment", label: "履约与售后", kinds: ["logistics", "account"] },
  { id: "policy", label: "政策依据", kinds: ["policy"] },
];
