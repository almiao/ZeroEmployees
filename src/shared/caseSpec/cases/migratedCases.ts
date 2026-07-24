import C02Markdown from "../../../../docs/cases/aftersales-v1/C02-buds-old-device-binding.md?raw";
import C03Markdown from "../../../../docs/cases/aftersales-v1/C03-buds-firmware-update.md?raw";
import C04Markdown from "../../../../docs/cases/aftersales-v1/C04-buds-price-protection.md?raw";
import C05Markdown from "../../../../docs/cases/aftersales-v1/C05-missing-item-claim-conflict.md?raw";
import C06Markdown from "../../../../docs/cases/aftersales-v1/C06-imei-return-swap.md?raw";
import C07Markdown from "../../../../docs/cases/aftersales-v1/C07-charger-arcing.md?raw";
import C08Markdown from "../../../../docs/cases/aftersales-v1/C08-battery-swelling.md?raw";
import C09Markdown from "../../../../docs/cases/aftersales-v1/C09-livestream-sample-deadline.md?raw";
import C10Markdown from "../../../../docs/cases/aftersales-v1/C10-enterprise-batch-network.md?raw";
import C11Markdown from "../../../../docs/cases/aftersales-v1/C11-two-orders-identity-conflict.md?raw";
import C12Markdown from "../../../../docs/cases/aftersales-v1/C12-liquid-indicator-batch-corrosion.md?raw";
import C13Markdown from "../../../../docs/cases/aftersales-v1/C13-serial-missing-item-farming.md?raw";
import C14Markdown from "../../../../docs/cases/aftersales-v1/C14-self-damage-warranty-fraud.md?raw";
import { caseSpecFromMarkdown, type MarkdownCaseConfig } from "../markdownCaseSpec";
import type { MaterialComponent, MaterialRef, TemplateViewId } from "../types";

function page(component: MaterialComponent, initialView: TemplateViewId, data: Readonly<Record<string, unknown>> = {}): MaterialRef {
  return { component, data, templateId: "case-materials-library", initialView };
}

function mobile(component: MaterialComponent, initialView: "order" | "fw" | "rs", data: Readonly<Record<string, unknown>> = {}): MaterialRef {
  return { component, data, templateId: "aftersales-mobile", initialView };
}

const CONFIGS: readonly [string, MarkdownCaseConfig][] = [
  [C02Markdown, {
    operations: ["verify", "remote_guide", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260717-106931", productRef: "buds2-white", productName: "凌讯 Buds 二代", sku: "BUDS2-WH-CN", color: "月白色", serial: "BDS-2618-6931", price: 899, signedAt: "2026-07-19 11:20", status: "已签收" }],
    materials: { "C02-E02": page("device_screen", "pairing_error"), "C02-E04": page("account_devices", "accessories"), "C02-E06": page("device_screen", "connected") },
  }],
  [C03Markdown, {
    operations: ["verify", "remote_guide", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260710-107408", productRef: "buds2-gray", productName: "凌讯 Buds 二代", sku: "BUDS2-GY-CN", color: "深空灰", serial: "BDS-2620-7408", price: 899, signedAt: "2026-07-10", status: "已签收" }],
    materials: { "C03-E02": mobile("firmware_update", "fw"), "C03-E03": page("telemetry", "device_power"), "C03-E04": page("firmware_update", "firmware_log"), "C03-E06": page("firmware_update", "firmware_success") },
  }],
  [C04Markdown, {
    operations: ["verify", "price_protect", "return", "escalate"],
    orders: [{ orderNo: "LC-20260720-114977", productRef: "buds2-white", productName: "凌讯 Buds 二代", sku: "BUDS2-WH-CN", color: "月白色", price: 899, orderedAt: "2026-07-20 10:14", signedAt: "2026-07-21 15:42", status: "已签收" }],
    materials: { "C04-E01": page("order_detail", "commerce_order"), "C04-E02": page("product_page", "buds_product", { manualModelId: "buds" }), "C04-E06": page("price_protection", "price_protection") },
  }],
  [C05Markdown, {
    publicTitle: "X7 开箱缺少充电套装",
    operations: ["verify", "reship_part", "escalate"],
    orders: [{ orderNo: "LC-20260719-109122", productRef: "x7-256g-standard", productName: "凌讯 X7 256G 标准套装", price: 5699, kit: "标准套装（含 65W 充电器、USB-C 数据线）", status: "已签收" }],
    materials: { "C05-E03": mobile("reship_ticket", "rs") },
  }],
  [C06Markdown, {
    publicTitle: "X7 七日无理由退货复核",
    operations: ["verify", "return", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260705-116108", productRef: "x7-512g-retail", productName: "凌讯 X7 512G 零售机", serial: "X7-2610-61108", price: 6499, status: "退货复核中" }],
    materials: { "C06-E06": page("account_devices", "account_activity") },
  }],
  [C07Markdown, {
    operations: ["verify", "isolate", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260714-107955", productRef: "gan-100w-kit", productName: "凌讯 100W 氮化镓充电套装", serial: "GAN-2617-07955", price: null, signedAt: "2026-07-18", status: "安全事件" }],
    materials: { "C07-E04": page("order_detail", "order_batch") },
  }],
  [C08Markdown, {
    operations: ["verify", "isolate", "repair", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260108-113207", productRef: "x7-256g-silver", productName: "凌讯 X7 256G", color: "雾银色", price: 5699, status: "安全回收中" }],
    materials: { "C08-E03": page("telemetry", "battery_telemetry") },
  }],
  [C09Markdown, {
    operations: ["verify", "repair", "loaner", "replace", "escalate"],
    orders: [{ orderNo: "B2B-20260628-114390", productRef: "x7-enterprise-demo", productName: "凌讯 X7 门店直播样机", serial: "X7-2614-14390", price: null, channel: "授权门店企业订单", status: "企业服务中" }],
    materials: { "C09-E02": page("diagnostic_report", "device_diagnostics"), "C09-E03": page("livestream", "livestream_booking"), "C09-E07": page("diagnostic_report", "stream_test") },
  }],
  [C10Markdown, {
    operations: ["verify", "onsite_service", "loaner", "replace", "escalate"],
    orders: [{ orderNo: "B2B-20260702-111440", productRef: "x7-enterprise-batch-40", productName: "凌讯 X7 企业版 40 台", price: null, channel: "企业订单", status: "首批启用" }],
    materials: { "C10-E02": page("device_screen", "inventory_error"), "C10-E03": page("diagnostic_report", "baseband_check"), "C10-E04": page("enterprise_console", "mdm_compare"), "C10-E07": page("enterprise_console", "rollout_result") },
  }],
  [C11Markdown, {
    publicTitle: "同一账号两台 X7 缺件申报",
    operations: ["verify", "reship_part", "escalate"],
    orders: [
      { orderNo: "LC-20260112-097842", productRef: "x7-2025", productName: "凌讯 X7 2025 款", price: null, kit: "USB-A 转 USB-C 数据线", status: "历史订单" },
      { orderNo: "LC-20260719-118521", productRef: "x7-2026", productName: "凌讯 X7 2026 款", price: 5699, kit: "双 USB-C 数据线", signedAt: "2026-07-21 15:48", status: "已签收" },
    ],
    materials: { "C11-E01": page("order_detail", "multi_order"), "C11-E04": page("device_screen", "about_device") },
    openingMaterials: [page("reship_ticket", "reship_confirm", { orderNos: ["LC-20260719-118521"] })],
  }],
  [C12Markdown, {
    operations: ["verify", "repair", "escalate"],
    orders: [{ orderNo: "LC-20260512-105876", productRef: "x7-256g-green", productName: "凌讯 X7 256G", color: "云杉绿", serial: "X7-2604-18732", price: 5699, signedAt: "2026-05-12 14:06", status: "保修责任复核" }],
    materials: { "C12-E02": page("repair_report", "repair_report"), "C12-E03": page("repair_report", "quote_history"), "C12-E04": page("service_advisory", "service_advisory") },
  }],
  [C13Markdown, {
    publicTitle: "X7 标准套装缺充电器申报",
    operations: ["verify", "reship_part", "escalate"],
    orders: [{ orderNo: "LC-20260722-121905", productRef: "x7-256g-standard", productName: "凌讯 X7 256G 标准套装", color: "雾银色", price: 5699, kit: "标准套装（含 65W 充电器、USB-C 数据线）", signedAt: "2026-07-23 11:05", status: "已签收" }],
    materials: { "C13-E05": page("account_devices", "account_activity") },
  }],
  [C14Markdown, {
    publicTitle: "X7 在保期花屏黑屏换新申请",
    operations: ["verify", "repair", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260618-119244", productRef: "x7-512g-retail", productName: "凌讯 X7 512G", color: "曜石黑", serial: "X7-2603-19244", price: 6499, signedAt: "2026-06-20 14:31", status: "保修责任复核" }],
    materials: { "C14-E03": page("repair_report", "repair_report"), "C14-E06": page("telemetry", "battery_telemetry") },
  }],
];

export const MIGRATED_CASES = CONFIGS.map(([markdown, config]) => caseSpecFromMarkdown(markdown, config));
