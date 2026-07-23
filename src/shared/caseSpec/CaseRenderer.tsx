import { ChatCircleDots, Clock, FileText, ShieldCheck } from "@phosphor-icons/react";
import { MaterialRenderer } from "./MaterialRenderer";
import { OrderDetails } from "./OrderDetails";
import type { CaseSpec } from "./types";

export interface CaseRendererProps {
  readonly caseSpec: CaseSpec;
  /** 由运行时决定已揭示证据；省略时只展示 case 声明的初始证据。 */
  readonly visibleEvidenceIds?: readonly string[];
}

export function CaseRenderer({ caseSpec, visibleEvidenceIds }: CaseRendererProps) {
  const visible = new Set(visibleEvidenceIds ?? caseSpec.opening.evidenceIds);
  const evidence = caseSpec.evidence.filter((item) => visible.has(item.id));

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

          <OrderDetails orders={caseSpec.orders} />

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

          <section className="case-evidence" aria-label="已揭示证据">
            <div className="case-section-heading">
              <div><span>EVIDENCE DESK</span><h2>已揭示证据</h2></div>
              <small>{evidence.length} / {caseSpec.evidence.length}</small>
            </div>
            {evidence.length ? evidence.map((item) => (
              <details key={item.id} className="case-evidence-item">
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
                  {item.material ? <MaterialRenderer material={item.material} orders={caseSpec.orders} /> : null}
                </div>
              </details>
            )) : <p className="case-empty-evidence">本轮还没有揭示证据。</p>}
          </section>
        </aside>
      </div>
    </main>
  );
}
