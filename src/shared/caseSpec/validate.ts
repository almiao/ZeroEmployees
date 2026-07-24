import type { CaseSpec, OrderDetail } from "./types";
import { artifactTemplateById } from "./artifactTemplates";

function requireText(value: string, path: string) {
  if (!value.trim()) throw new Error(`${path} 不能为空`);
}

function validateOrder(order: OrderDetail, index: number) {
  const path = `orders[${index}]`;
  requireText(order.orderNo, `${path}.orderNo`);
  requireText(order.productRef, `${path}.productRef`);
  requireText(order.productName, `${path}.productName`);
  if (order.price !== null && (!Number.isFinite(order.price) || order.price < 0)) {
    throw new Error(`${path}.price 必须是 null 或大于等于 0 的有限数字`);
  }
}

/**
 * TS 数据和未来从 JSON 载入的数据共用的入口校验。
 * 返回原对象，便于 case 文件直接 `defineCaseSpec({ ... })`。
 */
export function defineCaseSpec<const T extends CaseSpec>(spec: T): T {
  requireText(spec.id, "id");
  requireText(spec.version, "version");
  requireText(spec.card.title, "card.title");
  if (!spec.orders.length) throw new Error(`${spec.id}.orders 至少需要一笔订单`);

  const orderNos = new Set<string>();
  spec.orders.forEach((order, index) => {
    validateOrder(order, index);
    if (orderNos.has(order.orderNo)) throw new Error(`${spec.id}.orders 存在重复订单号：${order.orderNo}`);
    orderNos.add(order.orderNo);
  });

  const evidenceIds = new Set<string>();
  spec.evidence.forEach((item) => {
    requireText(item.id, "evidence[].id");
    if (evidenceIds.has(item.id)) throw new Error(`${spec.id}.evidence 存在重复 ID：${item.id}`);
    evidenceIds.add(item.id);
  });
  spec.opening.evidenceIds.forEach((id) => {
    if (!evidenceIds.has(id)) throw new Error(`${spec.id}.opening.evidenceIds 引用了不存在的证据：${id}`);
  });

  if (!spec.operations.length) throw new Error(`${spec.id}.operations 至少需要一项业务动作`);
  const operations = new Set<string>();
  spec.operations.forEach((action) => {
    if (operations.has(action)) throw new Error(`${spec.id}.operations 存在重复动作：${action}`);
    operations.add(action);
  });

  const materials = [
    ...spec.opening.materials,
    ...spec.evidence.flatMap(({ material }) => material ? [material] : []),
  ];
  materials.forEach((material) => {
    if (!material.templateId) return;
    const template = artifactTemplateById(material.templateId);
    if (material.initialView && !template.views.includes(material.initialView)) {
      throw new Error(`${spec.id}.material.initialView ${material.initialView} 不属于模板 ${material.templateId}`);
    }
  });

  return spec;
}
