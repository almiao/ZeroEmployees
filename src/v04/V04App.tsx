import { ArrowRight, ChatCenteredText, ClipboardText } from "@phosphor-icons/react";
import { useReducer, useState, type Dispatch } from "react";
import { TRIAL_CONTRACT } from "./contracts";
import { AppFrame, Ledger, PrimaryButton } from "./components";
import { createGame, gameReducer, type GameAction, type V04GameState } from "./game";
import { TRIAL_CASES } from "./scenarios";
import "./styles.css";

function money(value: number): string {
  return `¥${value.toLocaleString("zh-CN")}`;
}

function createSessionId(): string {
  return crypto.randomUUID();
}

function Welcome({ onStart }: { readonly onStart: () => void }) {
  return (
    <section className="v04-welcome" aria-labelledby="v04-welcome-title">
      <div className="v04-contract-brief">
        <p className="v04-kicker">
          <ClipboardText size={18} weight="duotone" aria-hidden="true" />
          8 笔售后 · 试运营委托
        </p>
        <h1 id="v04-welcome-title">松岚家电数码把试运营交给了你</h1>
        <p className="v04-contract-lead">
          甲方希望你接住商品交付后的使用问题：先让客户恢复正常使用，再守住时效、满意度和品牌口碑。
        </p>
        <div className="v04-contract-parties" aria-label="合同双方">
          <div>
            <span>委托方</span>
            <strong>松岚家电数码</strong>
          </div>
          <div>
            <span>承接方</span>
            <strong>零员工公司</strong>
          </div>
          <div>
            <span>数字同事</span>
            <strong>欧拉</strong>
          </div>
        </div>
        <PrimaryButton className="v04-sign-button" onClick={onStart}>
          签下试运营合同
          <ArrowRight size={19} weight="bold" aria-hidden="true" />
        </PrimaryButton>
      </div>

      <section className="v04-contract-terms" aria-labelledby="v04-contract-terms-title">
        <div className="v04-section-heading">
          <span>SL-T-001</span>
          <h2 id="v04-contract-terms-title">本期合同账本</h2>
        </div>
        <Ledger
          caption="试运营合同金额"
          rows={[
            {
              label: "甲方处置预算",
              value: money(TRIAL_CONTRACT.dispositionBudget),
              note: "专款用于补件、换新、维修等售后处置，不计入公司收入。",
            },
            {
              label: "合同服务费",
              value: money(TRIAL_CONTRACT.serviceFee),
              note: "完成本期交付后确认，是零员工公司的经营收入。",
              tone: "healthy",
            },
            {
              label: "履约运营成本",
              value: money(TRIAL_CONTRACT.operatingCost),
              note: "由公司承担，结算时计入本期经营结果。",
            },
          ]}
        />
        <dl className="v04-contract-targets">
          <div>
            <dt>按时结案</dt>
            <dd>{TRIAL_CONTRACT.onTimeTarget}/{TRIAL_CONTRACT.caseCount}</dd>
          </div>
          <div>
            <dt>满意客户</dt>
            <dd>{TRIAL_CONTRACT.satisfactionTarget}/{TRIAL_CONTRACT.caseCount}</dd>
          </div>
          <div>
            <dt>重大事故</dt>
            <dd>0 次</dd>
          </div>
        </dl>
      </section>
    </section>
  );
}

function TeachingHandoff() {
  const firstCase = TRIAL_CASES[0];
  return (
    <section className="v04-teaching-handoff" aria-labelledby="v04-case-title">
      <header>
        <div>
          <p className="v04-kicker">
            <ChatCenteredText size={18} weight="duotone" aria-hidden="true" />
            试运营 1/8
          </p>
          <h1 id="v04-case-title">{firstCase.customer} · {firstCase.title}</h1>
        </div>
        <span className="v04-case-status">等待你的判断</span>
      </header>
      <div className="v04-case-handoff">
        <section aria-labelledby="v04-customer-message">
          <h2 id="v04-customer-message">客户现在遇到的问题</h2>
          <blockquote>{firstCase.transcript[0].text}</blockquote>
        </section>
        <section aria-labelledby="v04-known-evidence">
          <h2 id="v04-known-evidence">欧拉已经核对到</h2>
          <ul>
            {firstCase.transcript.slice(1).map((line) => (
              <li key={`${line.speaker}-${line.text}`}>{line.text}</li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}

function renderStage(game: V04GameState, dispatch: Dispatch<GameAction>) {
  switch (game.stage) {
    case "welcome":
      return <Welcome onStart={() => dispatch({ type: "start" })} />;
    case "teaching":
      return <TeachingHandoff />;
    default:
      throw new Error(`V0.4 暂不支持阶段 ${game.stage}`);
  }
}

export function V04App() {
  const [game, dispatch] = useReducer(
    gameReducer,
    undefined,
    () => createGame(createSessionId()),
  );
  const [notebookOpen, setNotebookOpen] = useState(false);

  return (
    <AppFrame
      game={game}
      notebookOpen={notebookOpen}
      onToggleNotebook={() => setNotebookOpen((open) => !open)}
    >
      {renderStage(game, dispatch)}
    </AppFrame>
  );
}
