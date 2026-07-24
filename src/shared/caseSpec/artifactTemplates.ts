import type { CaseSpec, MaterialComponent, MaterialRef, OrderDetail } from "./types";

export type ArtifactTemplateId = "product" | "order" | "record";

export interface ArtifactTemplateDescriptor {
  readonly id: ArtifactTemplateId;
  readonly title: string;
  readonly description: string;
  /** 无业务事实的通用渲染壳。 */
  readonly html: string;
}

export interface ArtifactTemplateBinding {
  readonly template: ArtifactTemplateDescriptor;
  readonly material: MaterialRef;
}

const GENERIC_STYLE = `<style>
:root{font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#172033;background:#eef1f6}
*{box-sizing:border-box}body{margin:0;padding:20px}.sheet{max-width:720px;margin:auto;background:#fff;border:1px solid #dfe4ec;border-radius:8px;overflow:hidden}
header{padding:18px 20px;border-bottom:1px solid #e7ebf1}header span{font-size:12px;color:#657084}h1{margin:4px 0 0;font-size:20px}
.status{display:inline-block;margin-top:10px;padding:3px 8px;border-radius:5px;background:#e8effe;color:#1e5ae0;font-size:12px;font-weight:700}
dl{margin:0;padding:8px 20px 20px}.row{display:grid;grid-template-columns:minmax(110px,.34fr) minmax(0,1fr);gap:16px;padding:11px 0;border-bottom:1px solid #edf0f4}.row:last-child{border-bottom:0}
dt{color:#657084;font-size:12px}dd{margin:0;text-align:right;overflow-wrap:anywhere;font-size:13px}footer{padding:12px 20px;background:#f6f8fb;color:#657084;font-size:11px}
</style>`;

const TEMPLATE_BY_ID: Readonly<Record<ArtifactTemplateId, ArtifactTemplateDescriptor>> = {
  product: { id: "product", title: "商品资料", description: "当前 case 提供的商品资料", html: GENERIC_STYLE },
  order: { id: "order", title: "订单资料", description: "当前 case 提供的订单与履约资料", html: GENERIC_STYLE },
  record: { id: "record", title: "业务资料", description: "当前 case 提供的结构化业务记录", html: GENERIC_STYLE },
};

const PRODUCT_COMPONENTS = new Set<MaterialComponent>(["product_page"]);
const ORDER_COMPONENTS = new Set<MaterialComponent>(["order_detail", "reship_ticket", "price_protection", "logistics"]);

function templateFor(material: MaterialRef): ArtifactTemplateDescriptor {
  if (PRODUCT_COMPONENTS.has(material.component)) return TEMPLATE_BY_ID.product;
  if (ORDER_COMPONENTS.has(material.component)) return TEMPLATE_BY_ID.order;
  return TEMPLATE_BY_ID.record;
}

export function artifactTemplateById(id: ArtifactTemplateId): ArtifactTemplateDescriptor {
  return TEMPLATE_BY_ID[id];
}

function configuredMaterials(caseSpec: CaseSpec): readonly MaterialRef[] {
  return [...caseSpec.opening.materials, ...caseSpec.evidence.flatMap(({ material }) => material ? [material] : [])];
}

export function templateBindingAppliesToOrder(binding: ArtifactTemplateBinding, order: OrderDetail): boolean {
  const orderNos = Array.isArray(binding.material.data.orderNos)
    ? binding.material.data.orderNos.filter((value): value is string => typeof value === "string")
    : [];
  if (orderNos.length) return orderNos.includes(order.orderNo);
  const productRef = binding.material.data.productRef;
  return typeof productRef !== "string" || productRef === order.productRef;
}

export function artifactTemplateBindingsForCase(caseSpec: CaseSpec): readonly ArtifactTemplateBinding[] {
  const seen = new Set<MaterialRef>();
  return configuredMaterials(caseSpec).flatMap((material) => {
    if (seen.has(material)) return [];
    seen.add(material);
    return [{ template: templateFor(material), material }];
  });
}

export function templateViewLabel(material: MaterialRef): string {
  return typeof material.data.title === "string" ? material.data.title : templateFor(material).title;
}

export interface ArtifactTemplateContext {
  readonly order?: OrderDetail;
  readonly data?: Readonly<Record<string, unknown>>;
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function printableValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(printableValue).join("、");
  if (value && typeof value === "object") return Object.entries(value as Record<string, unknown>)
    .map(([key, item]) => `${key}：${printableValue(item)}`).join("；");
  return "待更新";
}

function orderData(order?: OrderDetail): Readonly<Record<string, unknown>> {
  if (!order) return {};
  return {
    "订单号": order.orderNo,
    "商品": order.productName,
    "SKU 与颜色": [order.color, order.sku && `SKU ${order.sku}`].filter(Boolean).join(" · ") || "待更新",
    "序列号": order.serial ?? "待更新",
    "成交价": order.price === null ? "源材料未提供" : `¥${order.price.toLocaleString("zh-CN")}`,
    "套装": order.kit ?? "待更新",
    "渠道": order.channel ?? "待更新",
    "下单时间": order.orderedAt ?? "待更新",
    "签收时间": order.signedAt ?? "待更新",
    "收件人": order.recipientMasked ?? "待更新",
    "支付方式": order.payment ?? "待更新",
    "订单状态": order.status ?? "待更新",
  };
}

export function buildArtifactTemplateDocument(template: ArtifactTemplateDescriptor, context: ArtifactTemplateContext = {}) {
  const data = context.data ?? {};
  const title = typeof data.title === "string" ? data.title : template.title;
  const renderedOrder = template.id === "order" ? context.order : undefined;
  const status = typeof data.status === "string" ? data.status : renderedOrder?.status;
  const rows = Object.entries({ ...orderData(renderedOrder), ...data })
    .filter(([key]) => !["title", "status", "orderNos", "productRef"].includes(key))
    .map(([key, value]) => `<div class="row"><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(printableValue(value))}</dd></div>`)
    .join("");
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(template.title)}</title><meta name="viewport" content="width=device-width,initial-scale=1">${GENERIC_STYLE}</head><body><article class="sheet"><header><span>${escapeHtml(template.description)}</span><h1>${escapeHtml(title)}</h1>${status ? `<b class="status">${escapeHtml(status)}</b>` : ""}</header><dl>${rows}</dl><footer>本页只渲染当前 CaseSpec 提供的数据</footer></article></body></html>`;
}
