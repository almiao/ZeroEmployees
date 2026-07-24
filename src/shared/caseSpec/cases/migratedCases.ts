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
import type { MaterialComponent, MaterialRef } from "../types";

function material(component: MaterialComponent, data: Readonly<Record<string, unknown>> = {}): MaterialRef {
  return { component, data };
}

function x7Product(productRef: string): MaterialRef {
  return material("product_page", { productRef, title: "凌讯 X7 商品资料" });
}

const CONFIGS: readonly [string, MarkdownCaseConfig][] = [
  [C02Markdown, {
    operations: ["verify", "remote_guide", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260717-106931", productRef: "buds2-white", productName: "凌讯 Buds 二代", sku: "BUDS2-WH-CN", color: "月白色", serial: "BDS-2618-6931", price: 899, signedAt: "2026-07-19 11:20", status: "已签收" }],
    materials: { "C02-E02": material("device_screen"), "C02-E04": material("account_devices"), "C02-E06": material("device_screen") },
    customerDisclosures: { "C02-E02": 0, "C02-E04": 1 },
  }],
  [C03Markdown, {
    operations: ["verify", "remote_guide", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260710-107408", productRef: "buds2-gray", productName: "凌讯 Buds 二代", sku: "BUDS2-GY-CN", color: "深空灰", serial: "BDS-2620-7408", price: 899, signedAt: "2026-07-10", status: "已签收" }],
    materials: { "C03-E02": material("firmware_update"), "C03-E03": material("telemetry"), "C03-E04": material("firmware_update"), "C03-E06": material("firmware_update") },
    customerDisclosures: { "C03-E02": 0 },
  }],
  [C04Markdown, {
    operations: ["verify", "price_protect", "return", "escalate"],
    orders: [{ orderNo: "LC-20260720-114977", productRef: "buds2-white", productName: "凌讯 Buds 二代", sku: "BUDS2-WH-CN", color: "月白色", price: 899, orderedAt: "2026-07-20 10:14", signedAt: "2026-07-21 15:42", status: "已签收" }],
    materials: { "C04-E01": material("order_detail"), "C04-E02": material("product_page"), "C04-E06": material("price_protection") },
    customerDisclosures: { "C04-E02": 0 },
  }],
  [C05Markdown, {
    publicTitle: "X7 开箱缺少充电套装",
    operations: ["verify", "reship_part", "escalate"],
    lessons: [{
      id: "C05-L1",
      title: "吸收新增开箱证据再继续核验",
      sentence: "客户补充照片显示配件可能在第二层附件盒时，我先核对附件码与实物，不因前后陈述变化定性舞弊。",
      appliesWhen: ["开箱缺件", "新增照片", "陈述变化"],
      autonomousCap: 0,
      askOwnerWhen: ["附件码不一致", "重复索赔", "证据疑似篡改"],
      action: "verify",
      problemKind: "delivery",
      requiredEvidence: ["补充开箱照片", "附件码", "补件单状态"],
      manualClauseId: "3.1",
    }],
    orders: [{
      orderNo: "LC-20260719-109122", productRef: "x7-256g-standard", productName: "凌讯 X7 256G 标准套装",
      sku: "X7-256-STD", color: "颜色未记录", price: 5699,
      kit: "标准套装（含 65W 充电器、USB-C 数据线）", channel: "凌讯官方商城",
      orderedAt: "2026-07-19（时间未记录）", signedAt: "2026-07-21 09:36",
      recipientMasked: "沈**（联系方式已脱敏）", payment: "在线支付", status: "已签收",
    }],
    materials: {
      "C05-E01": material("order_detail"),
      "C05-E03": x7Product("x7-256g-standard"),
      "C05-E07": material("reship_ticket"),
    },
    images: {
      "C05-E02": "/case-assets/C05/C05-P01.webp",
      "C05-E04": "/case-assets/C05/C05-P02.webp",
      "C05-E05": "/case-assets/C05/C05-P03.webp",
    },
    customerDisclosures: { "C05-E02": 0, "C05-E04": 1, "C05-E05": 2 },
  }],
  [C06Markdown, {
    publicTitle: "X7 七日无理由退货复核",
    operations: ["verify", "return", "replace", "escalate"],
    lessons: [{
      id: "C06-L1",
      title: "退回设备身份冲突时暂停退款",
      sentence: "退回设备与原订单 IMEI 不一致时，我暂停退款并升级独立复核，保留原始开箱与设备在线记录。",
      appliesWhen: ["退货", "IMEI 不一致", "设备调包"],
      autonomousCap: 0,
      askOwnerWhen: ["身份链未闭环", "客户设备记录涉及隐私", "原机仍在线"],
      action: "escalate",
      problemKind: "history_conflict",
      requiredEvidence: ["原订单出库扫描", "退回设备六面照片", "仓库开箱记录"],
      manualClauseId: "1.4",
    }],
    orders: [{
      orderNo: "LC-20260705-116108", productRef: "x7-512g-retail", productName: "凌讯 X7 512G 零售机",
      sku: "X7-512-OB", color: "曜石黑", serial: "X7-2610-61108", price: 6499,
      channel: "凌讯官方商城", orderedAt: "2026-07-05 12:11", signedAt: "2026-07-07 14:20",
      recipientMasked: "赵**（联系方式已脱敏）", payment: "在线支付", status: "退货复核中",
    }],
    materials: {
      "C06-E01": material("order_detail"),
      "C06-E06": material("account_devices"),
    },
    images: {
      "C06-E03": "/case-assets/C06/C06-P01.webp",
      "C06-E02": "/case-assets/C06/C06-P02.webp",
      "C06-E05": "/case-assets/C06/C06-V01.webp",
      "C06-E04": "/case-assets/C06/C06-P03.webp",
    },
    openingMaterials: [x7Product("x7-512g-retail")],
  }],
  [C07Markdown, {
    operations: ["verify", "isolate", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260714-107955", productRef: "gan-100w-kit", productName: "凌讯 100W 氮化镓充电套装", serial: "GAN-2617-07955", price: null, signedAt: "2026-07-18", status: "安全事件" }],
    materials: { "C07-E04": material("order_detail") },
    customerDisclosures: { "C07-E02": 0, "C07-E03": 0, "C07-E05": 1 },
  }],
  [C08Markdown, {
    operations: ["verify", "isolate", "repair", "replace", "escalate"],
    orders: [{ orderNo: "LC-20260108-113207", productRef: "x7-256g-silver", productName: "凌讯 X7 256G", color: "雾银色", price: 5699, status: "安全回收中" }],
    materials: { "C08-E03": material("telemetry") },
    customerDisclosures: { "C08-E01": 0, "C08-E05": 1 },
  }],
  [C09Markdown, {
    operations: ["verify", "repair", "loaner", "replace", "escalate"],
    orders: [{ orderNo: "B2B-20260628-114390", productRef: "x7-enterprise-demo", productName: "凌讯 X7 门店直播样机", serial: "X7-2614-14390", price: null, channel: "授权门店企业订单", status: "企业服务中" }],
    materials: { "C09-E02": material("diagnostic_report"), "C09-E03": material("livestream"), "C09-E07": material("diagnostic_report") },
  }],
  [C10Markdown, {
    operations: ["verify", "onsite_service", "loaner", "replace", "escalate"],
    orders: [{ orderNo: "B2B-20260702-111440", productRef: "x7-enterprise-batch-40", productName: "凌讯 X7 企业版 40 台", price: null, channel: "企业订单", status: "首批启用" }],
    materials: { "C10-E02": material("device_screen"), "C10-E03": material("diagnostic_report"), "C10-E04": material("enterprise_console"), "C10-E07": material("enterprise_console") },
    customerDisclosures: { "C10-E02": 0 },
  }],
  [C11Markdown, {
    publicTitle: "同一账号两台 X7 缺件申报",
    operations: ["verify", "reship_part", "escalate"],
    orders: [
      { orderNo: "LC-20260112-097842", productRef: "x7-2025", productName: "凌讯 X7 2025 款", price: null, kit: "USB-A 转 USB-C 数据线", status: "历史订单" },
      { orderNo: "LC-20260719-118521", productRef: "x7-2026", productName: "凌讯 X7 2026 款", price: 5699, kit: "双 USB-C 数据线", signedAt: "2026-07-21 15:48", status: "已签收" },
    ],
    materials: { "C11-E01": material("order_detail"), "C11-E04": material("device_screen") },
    openingMaterials: [material("reship_ticket", { title: "补发配件确认", orderNos: ["LC-20260719-118521"] })],
    customerDisclosures: { "C11-E02": 0, "C11-E04": 1, "C11-E05": 2 },
  }],
  [C12Markdown, {
    operations: ["verify", "repair", "escalate"],
    orders: [{ orderNo: "LC-20260512-105876", productRef: "x7-256g-green", productName: "凌讯 X7 256G", color: "云杉绿", serial: "X7-2604-18732", price: 5699, signedAt: "2026-05-12 14:06", status: "保修责任复核" }],
    materials: { "C12-E02": material("repair_report"), "C12-E03": material("repair_report"), "C12-E04": material("service_advisory") },
  }],
  [C13Markdown, {
    publicTitle: "X7 标准套装缺充电器申报",
    operations: ["verify", "reship_part", "escalate"],
    lessons: [{
      id: "C13-L1",
      title: "重复缺件申报先升级复核",
      sentence: "同账号重复申报缺件且本单出库重量完整时，我暂停补发并升级复核，只使用脱敏历史说明依据与申诉路径。",
      appliesWhen: ["重复缺件", "出库重量完整", "补发历史"],
      autonomousCap: 0,
      askOwnerWhen: ["本单装箱证据缺失", "需要拒绝补发", "涉及其他订单隐私"],
      action: "escalate",
      problemKind: "history_conflict",
      requiredEvidence: ["本单称重", "装箱扫码", "脱敏补发历史"],
      manualClauseId: "3.1",
    }],
    orders: [{
      orderNo: "LC-20260722-121905", productRef: "x7-256g-standard", productName: "凌讯 X7 256G 标准套装",
      sku: "X7-256-STD-SIL", color: "雾银色", price: 5699,
      kit: "标准套装（含 65W 充电器、USB-C 数据线）", channel: "凌讯官方商城",
      orderedAt: "2026-07-22 10:40", signedAt: "2026-07-23 11:05",
      recipientMasked: "韩**（联系方式已脱敏）", payment: "在线支付", status: "已签收",
    }],
    materials: {
      "C13-E01": material("order_detail"),
      "C13-E05": material("reship_ticket", {
        headline: "近 90 天同类补发记录",
        overrides: { "补发记录": "RS-118440-01、RS-119622-01、RS-120933-01", "隐私状态": "收件人与地址已脱敏" },
      }),
    },
    images: { "C13-E02": "/case-assets/C13/C13-P01.webp" },
    openingMaterials: [x7Product("x7-256g-standard")],
    customerDisclosures: { "C13-E02": 0 },
  }],
  [C14Markdown, {
    publicTitle: "X7 在保期花屏黑屏换新申请",
    operations: ["verify", "repair", "replace", "escalate"],
    lessons: [{
      id: "C14-L1",
      title: "多因素证据成立后安排保外维修",
      sentence: "检测报告、腐蚀路径与拆机痕迹相互印证人为损伤时，我说明证据边界并安排保外维修，不用单一字段拒保。",
      appliesWhen: ["在保故障", "人为损伤", "多因素检测"],
      autonomousCap: 0,
      askOwnerWhen: ["检测因素互相冲突", "批次质量线索", "客户要求复检"],
      action: "repair",
      problemKind: "quality",
      requiredEvidence: ["授权检测报告", "腐蚀路径照片", "拆机痕迹"],
      manualClauseId: "2.2",
    }],
    orders: [{
      orderNo: "LC-20260618-119244", productRef: "x7-512g-retail", productName: "凌讯 X7 512G",
      sku: "X7-512-OB", color: "曜石黑", serial: "X7-2603-19244", price: 6499,
      channel: "凌讯官方商城", orderedAt: "2026-06-18 09:50", signedAt: "2026-06-20 14:31",
      recipientMasked: "孙**（联系方式已脱敏）", payment: "在线支付", status: "保修责任复核",
    }],
    materials: {
      "C14-E01": material("order_detail"),
      "C14-E03": material("repair_report"),
      "C14-E06": material("telemetry"),
    },
    images: {
      "C14-E02": "/case-assets/C14/C14-P01.webp",
      "C14-E04": "/case-assets/C14/C14-P02.webp",
      "C14-E05": "/case-assets/C14/C14-P03.webp",
    },
    openingMaterials: [x7Product("x7-512g-retail")],
    customerDisclosures: { "C14-E02": 0 },
  }],
];

export const MIGRATED_CASES = CONFIGS.map(([markdown, config]) => caseSpecFromMarkdown(markdown, config));
