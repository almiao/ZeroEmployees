import x7ProductPageHtml from "../../../docs/product/x7-product-page.html?raw";
import aftersalesMobileHtml from "../../../docs/product/aftersales-ui-mobile.html?raw";
import caseMaterialsLibraryHtml from "../../../docs/product/case-materials-library.html?raw";
import type { CaseSpec, CaseTemplateId, MaterialRef, OrderDetail, TemplateViewId } from "./types";

export type TemplateInitialView = TemplateViewId;

export interface ArtifactTemplateDescriptor {
  readonly id: CaseTemplateId;
  readonly title: string;
  readonly description: string;
  readonly kind: "product_page" | "aftersales_mobile";
  readonly html: string;
  readonly views: readonly TemplateInitialView[];
  /** 产品手册中对应的通用型号卡；无对应型号时省略。 */
  readonly manualModelId?: string;
}

export interface ArtifactTemplateBinding {
  readonly template: ArtifactTemplateDescriptor;
  readonly material: MaterialRef;
}

const VIEW_LABELS: Readonly<Record<TemplateInitialView, string>> = {
  order: "订单详情", fw: "固件更新", rs: "补件单",
  pairing_error: "配对报错", accessories: "我的配件", connected: "连接成功",
  device_power: "设备电量", firmware_log: "更新日志", firmware_success: "更新成功",
  commerce_order: "商城订单", buds_product: "Buds 商品页", price_protection: "价保凭证",
  account_activity: "设备在线记录", order_batch: "订单与批次", battery_telemetry: "电池遥测",
  device_diagnostics: "企业设备诊断", livestream_booking: "预约直播", stream_test: "推流测试报告",
  inventory_error: "库存 App 报错", mdm_compare: "MDM 配置对比", baseband_check: "基带自检",
  rollout_result: "试点与全量结果", multi_order: "双订单列表", about_device: "关于本机",
  reship_confirm: "补发确认", repair_report: "维修检测报告", service_advisory: "批次服务公告",
  quote_history: "报价与撤销记录",
};

export function templateViewLabel(view: TemplateInitialView | undefined): string {
  return view ? VIEW_LABELS[view] : "打开页面";
}

export interface ArtifactTemplateContext {
  readonly order?: OrderDetail;
  readonly initialView?: TemplateInitialView;
  readonly data?: Readonly<Record<string, unknown>>;
}

const TEMPLATES: readonly ArtifactTemplateDescriptor[] = [
  {
    id: "x7-product-page",
    title: "凌讯 X7 商品页",
    description: "官方商城商品、规格、颜色与套装版本页面",
    kind: "product_page",
    html: x7ProductPageHtml,
    views: [],
    manualModelId: "x7",
  },
  {
    id: "aftersales-mobile",
    title: "凌讯售后 · 移动端素材",
    description: "订单详情、固件更新与售后补件单页面",
    kind: "aftersales_mobile",
    html: aftersalesMobileHtml,
    views: ["order", "fw", "rs"],
  },
  {
    id: "case-materials-library",
    title: "凌讯售后 · 配置化素材库",
    description: "设备、账号、固件、价保、安全、企业与维修页面",
    kind: "aftersales_mobile",
    html: caseMaterialsLibraryHtml,
    views: [
      "pairing_error", "accessories", "connected", "device_power", "firmware_log", "firmware_success",
      "commerce_order", "buds_product", "price_protection", "account_activity", "order_batch",
      "battery_telemetry", "device_diagnostics", "livestream_booking", "stream_test", "inventory_error",
      "mdm_compare", "baseband_check", "rollout_result", "multi_order", "about_device", "reship_confirm",
      "repair_report", "service_advisory", "quote_history",
    ],
  },
];

export function artifactTemplateById(id: CaseTemplateId): ArtifactTemplateDescriptor {
  const template = TEMPLATES.find((item) => item.id === id);
  if (!template) throw new Error(`未注册素材模板：${id}`);
  return template;
}

function configuredMaterials(caseSpec: CaseSpec): readonly MaterialRef[] {
  return [
    ...caseSpec.opening.materials,
    ...caseSpec.evidence.flatMap(({ material }) => material ? [material] : []),
  ];
}

/** 模板是否服务这笔订单；未声明范围时默认适用于 case 的全部订单。 */
export function templateBindingAppliesToOrder(binding: ArtifactTemplateBinding, order: OrderDetail): boolean {
  const orderNos = Array.isArray(binding.material.data.orderNos)
    ? binding.material.data.orderNos.filter((value): value is string => typeof value === "string")
    : [];
  if (orderNos.length) return orderNos.includes(order.orderNo);
  const productRef = binding.material.data.productRef;
  return typeof productRef !== "string" || productRef === order.productRef;
}

/** 只读取 case 明确声明的 templateId，不按产品名或 case ID 猜页面。 */
export function artifactTemplateBindingsForCase(caseSpec: CaseSpec): readonly ArtifactTemplateBinding[] {
  const seen = new Set<string>();
  return configuredMaterials(caseSpec).flatMap((material) => {
    if (!material.templateId) return [];
    const key = `${material.templateId}:${material.initialView ?? ""}:${JSON.stringify(material.data)}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ template: artifactTemplateById(material.templateId), material }];
  });
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function replaceLiteral(html: string, from: string, to: string | undefined) {
  return to ? html.replaceAll(from, escapeHtml(to)) : html;
}

function integerPrice(amount: number) {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(amount);
}

function decimalPrice(amount: number) {
  return new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

function applyOrderContext(html: string, order?: OrderDetail) {
  if (!order) return html;
  let result = html;
  result = replaceLiteral(result, "LC-20260718-104728", order.orderNo);
  result = replaceLiteral(result, "凌讯 X7 256G 标准套装", order.productName);
  result = replaceLiteral(result, "曜石黑 · SKU X7-256-OB", [order.color, order.sku && `SKU ${order.sku}`].filter(Boolean).join(" · "));
  result = replaceLiteral(result, "2026-07-18 21:06", order.orderedAt);
  result = replaceLiteral(result, "林**　138****4728", order.recipientMasked);
  result = replaceLiteral(result, "在线支付", order.payment);
  result = replaceLiteral(result, "X7-2612-04728", order.serial);
  if (order.price !== null) {
    result = result.replaceAll("5,699.00", decimalPrice(order.price));
    result = result.replaceAll("5,699", integerPrice(order.price));
  }
  return result;
}

function initialViewScript(view?: TemplateInitialView) {
  if (!view) return "";
  return `<script>(()=>{const view=${JSON.stringify(view)};document.querySelectorAll('[data-s]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.s===view)));document.querySelectorAll('.screen').forEach(screen=>screen.classList.toggle('on',screen.id===view));const select=document.querySelector('#view');if(select)select.value=view;})();</script>`;
}

function dataOverrideScript(data?: Readonly<Record<string, unknown>>) {
  if (!data) return "";
  const json = JSON.stringify(data).replaceAll("<", "\\u003c");
  return `<script>(()=>{const data=${json};const root=document.querySelector('.screen.on');if(!root)return;const overrides=data.overrides&&typeof data.overrides==='object'?data.overrides:data;root.querySelectorAll('.row').forEach(row=>{const key=row.querySelector('dt')?.textContent?.trim();if(key&&Object.prototype.hasOwnProperty.call(overrides,key)){const value=overrides[key];row.querySelector('dd').textContent=Array.isArray(value)?value.join('、'):String(value)}});if(typeof data.headline==='string'){const target=root.querySelector('.hero strong');if(target)target.textContent=data.headline}if(typeof data.status==='string'){const target=root.querySelector('.status');if(target)target.textContent=data.status}})();</script>`;
}

/** 把生成好的 HTML 当模板使用，注入当前 case 订单和默认素材屏。 */
export function buildArtifactTemplateDocument(
  template: ArtifactTemplateDescriptor,
  context: ArtifactTemplateContext = {},
) {
  const source = applyOrderContext(template.html, context.order);
  const styleEnd = source.indexOf("</style>") + "</style>".length;
  const head = source.slice(0, styleEnd);
  const body = source.slice(styleEnd);
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">${head}</head><body>${body}${initialViewScript(context.initialView)}${dataOverrideScript(context.data)}</body></html>`;
}
