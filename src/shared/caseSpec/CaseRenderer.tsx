import { ChatCircleDots, Clock, FileText, FolderOpen, ShieldCheck } from "@phosphor-icons/react";
import { DOSSIER_SECTIONS } from "./dossier";
import { MaterialRenderer } from "./MaterialRenderer";
import { OrderDetails } from "./OrderDetails";
import type { CaseSpec, EvidenceItem } from "./types";

export interface CaseRendererProps {
  readonly caseSpec: CaseSpec;
  /**
   * 兼容旧接口：若提供，仅这些证据可见；默认展示订单本来就带的全部资料，
   * 玩家自己在各资料分区里翻查。
   */
  readonly visibleEvidenceIds?: readonly string[];
}

function EvidenceCard({ item, orders }: { readonly item: EvidenceItem; readonly orders: CaseSpec["orders"] }) {
  return (
    <details className="case-evidence-item">
      <summary>
        <FileText size={17} weight="duotone" aria-hidden="true" />
        <span><strong>{item.id}</strong>{item.source}</span>
      </summary>
      <div className="case-evidence-body">
        <p>{item.content}</p>
        <dl>
          <div><dt><ShieldCheck size={14} aria-hidden="true" />能证明</dt><dd>{item.proves}</dd></div>
          <div><dt>不能证明</dt><dd>{item.cannotProve}</dd></div>
        </dl>
        {item.image ? <img src={item.image} alt={`${item.id} 证据`} /> : null}
        {item.material ? <MaterialRenderer material={item.material} orders={orders} /> : null}
      </div>
    </details>
  );
}

export function CaseRenderer({ caseSpec, visibleEvidenceIds }: CaseRendererProps) {
  const available = visibleEvidenceIds
    ? caseSpec.evidence.filter((item) => visibleEvidenceIds.includes(item.id))
    : caseSpec.evidence;
  const kindOf = (item: EvidenceItem) => item.kind ?? "order";

  return (
    <main className="case-runtime-shell">
      <header className="case-runtime-header">
        <div>
          <span>凌讯售后 · CASE {caseSpec.id}</span>
          <strong>{caseSpec.card.channel}</strong>
        </div>
        <time>{caseSpec.card.occurredAt}</time>
      </header>

      <div className="case-runtime-layout">
        <section className="case-main-column">
          <article className="case-brief">
            <div className="case-id-chip">{caseSpec.id}</div>
            <div>
              <p>{caseSpec.card.customer}</p>
              <h1>{caseSpec.card.title}</h1>
              <strong>{caseSpec.card.publicSummary}</strong>
            </div>
          </article>

          <section className="case-customer-message" aria-label="客户首条消息">
            <ChatCircleDots size={22} weight="duotone" aria-hidden="true" />
            <div><span>客户留言</span><p>“{caseSpec.opening.customerSays}”</p></div>
          </section>

          <section className="case-dossier" aria-label="订单资料目录">
            <div className="case-section-heading">
              <div><span>ORDER DOSSIER</span><h2>订单资料</h2></div>
              <small>{available.length} 份材料 · 自行核对</small>
            </div>

            {DOSSIER_SECTIONS.map((sectionDef) => {
              const items = available.filter((item) => sectionDef.kinds.includes(kindOf(item)));
              const isOrder = sectionDef.id === "order";
              return (
                <section key={sectionDef.id} className="case-dossier-section" aria-label={sectionDef.label}>
                  <header>
                    <FolderOpen size={16} weight="duotone" aria-hidden="true" />
                    <strong>{sectionDef.label}</strong>
                    <span>{sectionDef.origin === "customer" ? "客户提供" : "工作台后台"}</span>
                  </header>
                  {isOrder ? <OrderDetails orders={caseSpec.orders} /> : null}
                  {items.length
                    ? items.map((item) => <EvidenceCard key={item.id} item={item} orders={caseSpec.orders} />)
                    : (isOrder ? null : <p className="case-empty-evidence">本单无此类资料。</p>)}
                </section>
              );
            })}
          </section>

          {caseSpec.opening.materials.map((material, index) => (
            <MaterialRenderer key={`${material.component}-${index}`} material={material} orders={caseSpec.orders} />
          ))}
        </section>

        <aside className="case-side-column">
          <section className="case-sla" aria-label="服务时限">
            <div className="case-section-heading">
              <div><span>SERVICE CLOCK</span><h2>服务时限</h2></div>
              <Clock size={21} weight="duotone" aria-hidden="true" />
            </div>
            <dl>
              <div><dt>首次有效判断</dt><dd>{caseSpec.sla.firstResponse}</dd></div>
              <div><dt>外部截止</dt><dd>{caseSpec.sla.externalDeadline ?? "无外部截止"}</dd></div>
              <div><dt>完成定义</dt><dd>{caseSpec.sla.completion}</dd></div>
            </dl>
          </section>
        </aside>
      </div>
    </main>
  );
}
