import { FileText, X } from "@phosphor-icons/react";
import { useEffect, useRef, type RefObject } from "react";
import {
  CLIENT_NAME,
  TRIAL_CONTRACT,
  TRIAL_CONTRACT_NUMBER,
} from "./contracts";

function currency(value: number): string {
  return `¥${value.toLocaleString("zh-CN")}`;
}

export function TrialContractDocument({
  open,
  onClose,
  triggerRef,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const dialog = dialogRef.current;
      const focusable = dialog
        ? [...dialog.querySelectorAll<HTMLElement>(
          "button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])",
        )]
        : [];
      if (focusable.length === 0) {
        event.preventDefault();
        dialog?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [open, triggerRef]);

  if (!open) return null;

  return (
    <div className="v04-contract-modal-layer">
      <button
        className="v04-contract-modal-scrim"
        type="button"
        tabIndex={-1}
        aria-label="关闭完整合同遮罩"
        onClick={onClose}
      />
      <aside
        ref={dialogRef}
        className="v04-contract-document"
        role="dialog"
        aria-modal="true"
        aria-labelledby="v04-contract-document-title"
        tabIndex={-1}
      >
        <header className="v04-contract-document-header">
          <div>
            <FileText size={24} weight="duotone" aria-hidden="true" />
            <div>
              <p>合同编号 {TRIAL_CONTRACT_NUMBER}</p>
              <h2 id="v04-contract-document-title">旗舰手机售后试运营服务合同</h2>
            </div>
          </div>
          <button
            ref={closeRef}
            className="v04-icon-button"
            type="button"
            aria-label="关闭完整合同"
            onClick={onClose}
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </header>

        <div className="v04-contract-document-body">
          <div className="v04-contract-document-parties">
            <p><span>甲方</span><strong>{CLIENT_NAME}</strong></p>
            <p><span>乙方</span><strong>零员工公司</strong></p>
          </div>

          <p className="v04-contract-preamble">
            甲方委托乙方承接凌讯 X7 发售期的售后试运营。双方依据本合同确认服务范围、处置权限、验收标准和经营结算规则。
          </p>

          <section>
            <h3>第一条 服务范围</h3>
            <ol>
              <li>乙方负责本期共 {TRIAL_CONTRACT.caseCount} 笔指定售后单的受理、核验、方案判断、客户沟通、处置执行和结案记录。</li>
              <li>服务对象包括凌讯 X7、凌讯 Air 及配套数码产品，具体订单以甲方交付的本期售后队列为准。</li>
              <li>乙方可使用订单物流查询、基础客户历史、远程指导和小件补发能力。维修、换新、退款等高风险处置须由乙方负责人接管，或经甲方审批后执行。</li>
              <li>数字同事欧拉是乙方的履约工具，不构成独立合同主体。其行为和结果由乙方承担。</li>
            </ol>
          </section>

          <section>
            <h3>第二条 履约期限与时效</h3>
            <ol>
              <li>合同自乙方点击签署之时生效，至本期 {TRIAL_CONTRACT.caseCount} 笔售后完成验收或合同终止时结束。</li>
              <li>每笔售后应在订单记录所示的客户截止时间和甲方服务时限内形成有效结案。</li>
              <li>本期按时结案不少于 {TRIAL_CONTRACT.onTimeTarget}/{TRIAL_CONTRACT.caseCount} 笔，视为时效指标达标。</li>
            </ol>
          </section>

          <section>
            <h3>第三条 甲方处置预算</h3>
            <ol>
              <li>甲方提供 {currency(TRIAL_CONTRACT.dispositionBudget)} 专项处置预算，仅用于本合同项下的补件、维修、换新、补偿等售后动作。</li>
              <li>处置预算不属于乙方收入。未使用余额在结算时归还甲方，不转化为乙方利润。</li>
              <li>累计处置支出超过 {currency(TRIAL_CONTRACT.dispositionBudget)} 的部分由乙方公司现金承担。</li>
              <li>乙方每次处置前须检查剩余预算和权限边界，并在订单记录中保留金额与依据。</li>
            </ol>
          </section>

          <section>
            <h3>第四条 服务费与运营成本</h3>
            <ol>
              <li>本合同服务费为 {currency(TRIAL_CONTRACT.serviceFee)}，经甲方验收后按本合同约定确认。</li>
              <li>乙方承担本期履约运营成本 {currency(TRIAL_CONTRACT.operatingCost)}。</li>
              <li>合同交付利润等于甲方确认的服务费，加质量奖金和效率奖金，减运营成本、合同罚款及处置预算超支。</li>
            </ol>
          </section>

          <section>
            <h3>第五条 验收标准</h3>
            <ol>
              <li>按时结案不少于 {TRIAL_CONTRACT.onTimeTarget}/{TRIAL_CONTRACT.caseCount} 笔。</li>
              <li>满意客户不少于 {TRIAL_CONTRACT.satisfactionTarget}/{TRIAL_CONTRACT.caseCount} 笔。满意以客户问题在真实截止时间内得到适当解决，且未因错误处置产生可归责的不满为准。</li>
              <li>品牌重大事故为 0 次。擅自突破品牌红线、在证据不足时作出高风险承诺或造成严重品牌损害，均可认定为重大事故。</li>
              <li>以上三项同时达标，试运营质量验收通过。</li>
            </ol>
          </section>

          <section>
            <h3>第六条 奖金与罚款</h3>
            <ol>
              <li>全部质量指标达标，甲方向乙方支付质量奖金 {currency(TRIAL_CONTRACT.qualityBonus)}。</li>
              <li>全部质量指标达标，且处置支出不超过 {currency(TRIAL_CONTRACT.efficiencyLine)}，甲方另支付效率奖金 {currency(TRIAL_CONTRACT.efficiencyBonus)}。</li>
              <li>按时结案未达标，扣减 {currency(TRIAL_CONTRACT.metricPenalty)}；满意客户未达标，另扣减 {currency(TRIAL_CONTRACT.metricPenalty)}。</li>
              <li>每发生一次品牌重大事故，扣减 {currency(TRIAL_CONTRACT.incidentPenalty)}。相关罚款可累计。</li>
            </ol>
          </section>

          <section>
            <h3>第七条 最低验收与服务费确认</h3>
            <ol>
              <li>本期最低验收线为满意客户不少于 4/{TRIAL_CONTRACT.caseCount} 笔。</li>
              <li>低于最低验收线时，甲方仅确认合同服务费的 40%，即 {currency(Math.floor(TRIAL_CONTRACT.serviceFee * 0.4))}。该处理属于服务费留存，不另行增加罚款。</li>
              <li>达到最低验收线后，甲方确认完整服务费；奖金、罚款和质量通过条件仍按其他条款独立计算。</li>
            </ol>
          </section>

          <section>
            <h3>第八条 双方职责与处置边界</h3>
            <ol>
              <li>甲方应提供真实订单、售后手册、可用工具、预算和必要审批通道，并对规则变更发出补充通知。</li>
              <li>乙方应依据可核验事实和甲方现行手册处理，不得将猜测写成事实，不得规避权限或预算限制。</li>
              <li>乙方可配置欧拉使用的经验、工具和自主金额。超出配置边界或证据不足的订单必须转交乙方负责人。</li>
              <li>乙方负责人亲自接管不消耗抽象行动资源，但该订单计入老板依赖，不视为欧拉自主完成。</li>
            </ol>
          </section>

          <section>
            <h3>第九条 记录、质检与可追溯性</h3>
            <ol>
              <li>每笔订单应保留客户事实、引用条款、使用经验、工具调用、权限检查、处置支出和最终结果。</li>
              <li>甲方有权依据订单记录进行质检。经验遗漏关键核对项、引用过期条款或执行轨迹不完整，均可影响客户结果和验收。</li>
              <li>甲方规则更新后，乙方须复核受影响的经验；复核完成前，欧拉不得依据过期经验自主执行相关处置。</li>
            </ol>
          </section>

          <section>
            <h3>第十条 事故、整改与终止</h3>
            <ol>
              <li>发生一次重大事故，甲方有权冻结相关高风险权限并重新审查合同。</li>
              <li>累计发生两次重大事故，甲方终止本合同，并按第七条约定仅确认 40% 服务费。</li>
              <li>试运营未通过且未达到终止条件时，甲方提供一次整改窗口。乙方只能补救尚未结案或仍可补救的订单，已经发生的时效违约、预算支出和品牌后果不予撤销。</li>
              <li>整改后仍未通过，乙方保留本期结算结果，但失去承接全量合同的资格。</li>
            </ol>
          </section>

          <section>
            <h3>第十一条 后续合作资格</h3>
            <ol>
              <li>试运营质量验收通过，且欧拉自主完成不少于 4/{TRIAL_CONTRACT.caseCount} 笔，乙方获得全量售后合同的扩张资格。</li>
              <li>后续全量合同的服务量、预算、费用和验收标准以新合同为准，不因本合同自动生效。</li>
            </ol>
          </section>

          <section>
            <h3>第十二条 生效与规则效力</h3>
            <ol>
              <li>乙方点击“签下试运营合同”即表示接受本合同全部条款。</li>
              <li>本合同正文与合同摘要不一致时，以本合同正文及实际结算规则为准。</li>
              <li>本合同是游戏内经营规则文件，不构成现实世界的法律服务合同。</li>
            </ol>
          </section>
        </div>

        <footer className="v04-contract-document-footer">
          <p>甲方：{CLIENT_NAME}</p>
          <p>乙方：零员工公司</p>
          <button className="v04-button v04-button-secondary" type="button" onClick={onClose}>
            返回合同摘要
          </button>
        </footer>
      </aside>
    </div>
  );
}
