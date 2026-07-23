import { CreditCard, Package, UserCircle } from "@phosphor-icons/react";
import type { CaseOrders, OrderDetail } from "./types";

function formatPrice(price: number | null) {
  if (price === null) return "源材料未提供";
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2,
  }).format(price);
}

function Fact({ label, value }: { readonly label: string; readonly value?: string }) {
  if (!value) return null;
  return (
    <div className="case-order-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function OrderCard({ order, index, count }: {
  readonly order: OrderDetail;
  readonly index: number;
  readonly count: number;
}) {
  return (
    <article className="case-order-card">
      <header>
        <div className="case-order-product-icon" aria-hidden="true"><Package size={21} weight="duotone" /></div>
        <div>
          <span>{count > 1 ? `关联订单 ${index + 1}` : "本案订单"}</span>
          <h3>{order.productName}</h3>
          <p>{order.orderNo}</p>
        </div>
        <strong>{order.status ?? "状态未标注"}</strong>
      </header>

      <div className="case-order-price">
        <span>实付金额</span>
        <strong>{formatPrice(order.price)}</strong>
        <small>{order.payment ?? "支付方式未标注"}</small>
      </div>

      <dl className="case-order-facts">
        <Fact label="SKU" value={order.sku} />
        <Fact label="颜色" value={order.color} />
        <Fact label="设备 / 盒贴序列号" value={order.serial} />
        <Fact label="下单时间" value={order.orderedAt} />
        <Fact label="签收时间" value={order.signedAt} />
        <Fact label="购买渠道" value={order.channel} />
      </dl>

      {order.kit ? (
        <div className="case-order-kit">
          <Package size={16} weight="duotone" aria-hidden="true" />
          <div><span>订单套装内容</span><strong>{order.kit}</strong></div>
        </div>
      ) : null}

      {order.recipientMasked ? (
        <footer>
          <UserCircle size={16} aria-hidden="true" />
          <span>收件人</span>
          <strong>{order.recipientMasked}</strong>
          <CreditCard size={16} aria-hidden="true" />
          <span>产品引用</span>
          <code>{order.productRef}</code>
        </footer>
      ) : (
        <footer>
          <CreditCard size={16} aria-hidden="true" />
          <span>产品引用</span>
          <code>{order.productRef}</code>
        </footer>
      )}
    </article>
  );
}

export function OrderDetails({ orders }: { readonly orders: CaseOrders }) {
  return (
    <section className="case-order-section" aria-label="订单详情">
      <div className="case-section-heading">
        <div><span>ORDER RECORD</span><h2>订单详情</h2></div>
        <small>{orders.length} 笔关联订单</small>
      </div>
      <div className="case-order-list">
        {orders.map((order, index) => (
          <OrderCard key={order.orderNo} order={order} index={index} count={orders.length} />
        ))}
      </div>
    </section>
  );
}
