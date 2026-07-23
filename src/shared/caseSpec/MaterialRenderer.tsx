import { FileText, Wrench } from "@phosphor-icons/react";
import { useState } from "react";
import { ArtifactTemplateViewer } from "./ArtifactTemplateViewer";
import { artifactTemplateById } from "./artifactTemplates";
import { OrderDetails } from "./OrderDetails";
import type { CaseOrders, MaterialRef } from "./types";

const MATERIAL_LABELS: Readonly<Record<MaterialRef["component"], string>> = {
  order_detail: "订单详情",
  product_page: "产品页面",
  firmware_update: "固件升级记录",
  reship_ticket: "补发单",
  repair_report: "维修报告",
  logistics: "物流记录",
  account_devices: "账号设备",
  device_screen: "设备页面",
  price_protection: "价保记录",
  telemetry: "设备遥测",
  diagnostic_report: "诊断报告",
  enterprise_console: "企业管理后台",
  service_advisory: "服务公告",
  livestream: "直播页面",
};

const MATERIAL_FIELD_LABELS: Readonly<Record<Exclude<MaterialRef["component"], "order_detail">, Readonly<Record<string, string>>>> = {
  product_page: {
    productName: "商品名称", model: "型号", sku: "SKU", color: "颜色", price: "页面价格",
    kit: "套装内容", items: "包装清单", status: "销售状态", publishedAt: "页面时间",
  },
  firmware_update: {
    device: "设备", version: "目标版本", currentVersion: "当前版本", battery: "设备电量",
    caseBattery: "充电盒电量", progress: "升级进度", error: "错误信息", updatedAt: "记录时间",
  },
  reship_ticket: {
    ticketNo: "补发单号", orderNo: "原订单号", item: "补发内容", address: "收件地址",
    carrier: "承运商", trackingNo: "运单号", status: "补发状态", createdAt: "创建时间",
  },
  repair_report: {
    reportNo: "报告编号", device: "送检设备", serial: "序列号", symptom: "客户描述",
    finding: "检测结果", cause: "故障原因", warranty: "保修结论", cost: "维修费用", inspectedAt: "检测时间",
  },
  logistics: {
    carrier: "承运商", trackingNo: "运单号", status: "物流状态", weight: "包裹重量",
    signedAt: "签收时间", recipient: "签收人", address: "收件地址", events: "物流轨迹",
  },
  account_devices: {
    account: "账号", owner: "账号主体", devices: "关联设备", device: "设备",
    serial: "序列号", boundAt: "绑定时间", status: "绑定状态", lastActiveAt: "最近活跃",
  },
  device_screen: { device: "设备", status: "状态", error: "提示", connectedAt: "连接时间" },
  price_protection: { applicationNo: "申请号", amount: "金额", method: "退款方式", status: "状态" },
  telemetry: { device: "设备", temperature: "温度", cycles: "循环次数", health: "健康状态", syncedAt: "同步时间" },
  diagnostic_report: { device: "设备", serial: "序列号", result: "诊断结果", testedAt: "检测时间" },
  enterprise_console: { group: "目标组", policy: "策略", devices: "设备范围", result: "执行结果" },
  service_advisory: { advisoryNo: "公告号", scope: "适用范围", conditions: "判断条件", status: "状态" },
  livestream: { account: "账号", title: "主题", scheduledAt: "预约时间", status: "页面状态" },
};

function printableValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(printableValue).join("、");
  if (value && typeof value === "object") return Object.values(value).map(printableValue).join("、");
  return "—";
}

function materialEntries(material: MaterialRef) {
  const component = material.component as Exclude<MaterialRef["component"], "order_detail">;
  const labels = MATERIAL_FIELD_LABELS[component];
  return Object.entries(material.data).map(([key, value], index) => ({
    key,
    label: labels[key] ?? `补充信息 ${index + 1}`,
    value: printableValue(value),
  }));
}

function ordersForMaterial(material: MaterialRef, orders: CaseOrders): CaseOrders {
  const requested = Array.isArray(material.data.orderNos)
    ? new Set(material.data.orderNos.filter((value): value is string => typeof value === "string"))
    : null;
  if (!requested?.size) return orders;
  const selected = orders.filter((order) => requested.has(order.orderNo));
  return selected.length ? selected as unknown as CaseOrders : orders;
}

export function MaterialRenderer({ material, orders }: {
  readonly material: MaterialRef;
  readonly orders: CaseOrders;
}) {
  const [templateOpen, setTemplateOpen] = useState(false);
  const selectedOrders = ordersForMaterial(material, orders);
  const template = material.templateId ? artifactTemplateById(material.templateId) : null;
  const templateEntry = template ? (
    <>
      <button className="case-template-open" type="button" onClick={() => setTemplateOpen(true)}>
        打开{template.title}
      </button>
      {templateOpen ? (
        <ArtifactTemplateViewer
          template={template}
          context={{ order: selectedOrders[0], initialView: material.initialView, data: material.data }}
          onClose={() => setTemplateOpen(false)}
        />
      ) : null}
    </>
  ) : null;

  if (material.component === "order_detail") {
    return <div className="case-material-template"><OrderDetails orders={selectedOrders} />{templateEntry}</div>;
  }

  const entries = materialEntries(material);
  return (
    <section className="case-material" aria-label={MATERIAL_LABELS[material.component]}>
      <header>
        <Wrench size={18} weight="duotone" aria-hidden="true" />
        <div><span>CASE MATERIAL</span><h3>{MATERIAL_LABELS[material.component]}</h3></div>
      </header>
      {entries.length ? (
        <dl>
          {entries.map(({ key, label, value }) => (
            <div key={key}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      ) : (
        <p><FileText size={16} aria-hidden="true" />此素材暂无结构化字段。</p>
      )}
      {templateEntry}
    </section>
  );
}
