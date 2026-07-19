import {
  BookOpenText,
  Buildings,
  DownloadSimple,
  Notebook,
  Robot,
  Wallet,
  X,
} from "@phosphor-icons/react";
import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type RefObject,
  type ReactNode,
} from "react";
import { naturalCaseSource } from "./scenarios";
import {
  experienceReturnsByPage,
  operatingModelForRuns,
  type ExperienceReturns,
} from "./simulation";
import type { V04GameState } from "./game";
import type { CaseRun, NotebookVersion } from "./types";

const PROGRESS = ["试运营", "扩张", "全量结算"] as const;

function currency(value: number): string {
  return `¥${value.toLocaleString("zh-CN")}`;
}

function progressIndex(game: V04GameState): number {
  if (game.stage === "final") {
    if (game.expansionMode !== null) return 2;
    return game.trialSettlement?.passed ? 1 : 0;
  }
  if (game.stage === "trial_settlement" || game.stage === "expansion") return 1;
  if (["full_one_review", "full_two_review"].includes(game.stage)) return 2;
  return 0;
}

function currentBudget(game: V04GameState): number {
  const fullContractActive =
    ["expansion", "full_one_review", "full_two_review"].includes(game.stage) ||
    (game.stage === "final" && game.expansionMode !== null);
  return fullContractActive
    ? game.fullBudgetRemaining
    : game.trialBudgetRemaining;
}

export function PrimaryButton({
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`v04-button v04-button-primary ${className}`.trim()}
      type="button"
      {...props}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`v04-button v04-button-secondary ${className}`.trim()}
      type="button"
      {...props}
    >
      {children}
    </button>
  );
}

export function Metric({
  label,
  value,
  icon,
  tone = "default",
}: {
  readonly label: string;
  readonly value: ReactNode;
  readonly icon?: ReactNode;
  readonly tone?: "default" | "healthy" | "risk";
}) {
  return (
    <div className={`v04-metric ${tone}`}>
      {icon ? <span className="v04-metric-icon" aria-hidden="true">{icon}</span> : null}
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export interface LedgerRow {
  readonly label: string;
  readonly value: ReactNode;
  readonly note?: string;
  readonly tone?: "default" | "healthy" | "risk";
}

export function Ledger({
  caption,
  rows,
}: {
  readonly caption: string;
  readonly rows: readonly LedgerRow[];
}) {
  return (
    <table className="v04-ledger">
      <caption>{caption}</caption>
      <tbody>
        {rows.map((row) => (
          <tr className={row.tone ?? "default"} key={row.label}>
            <th scope="row">
              {row.label}
              {row.note ? <small>{row.note}</small> : null}
            </th>
            <td>{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ContractDashboard({
  game,
  liveProcessing = false,
}: {
  readonly game: V04GameState;
  readonly liveProcessing?: boolean;
}) {
  const operating = operatingModelForRuns([
    ...game.trialRuns,
    ...game.fullOneRuns,
    ...game.fullTwoRuns,
  ]);
  return (
    <dl className="v04-dashboard" aria-label="公司经营状态">
      <Metric
        icon={<Buildings size={18} weight="duotone" />}
        label="公司现金"
        value={currency(game.company.cash)}
        tone="healthy"
      />
      <Metric
        icon={<Robot size={18} weight="duotone" />}
        label="欧拉自主完成"
        value={liveProcessing ? "逐单更新中" : `${operating.autonomousCount} 笔`}
      />
      <Metric
        icon={<Wallet size={18} weight="duotone" />}
        label="甲方预算余额"
        value={liveProcessing ? "逐单更新中" : `${currentBudget(game).toLocaleString("zh-CN")} 元`}
      />
    </dl>
  );
}

function Progress({ game }: { readonly game: V04GameState }) {
  const current = progressIndex(game);
  return (
    <nav className="v04-progress" aria-label="合同进度">
      <ol>
        {PROGRESS.map((label, index) => (
          <li
            className={index === current ? "current" : index < current ? "complete" : "pending"}
            aria-current={index === current ? "step" : undefined}
            key={label}
          >
            <span aria-hidden="true">{index + 1}</span>
            <strong>{label}</strong>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function notebookSource(sourceCaseIds: readonly string[]): string {
  return sourceCaseIds.map(naturalCaseSource).join("；");
}

function pageReturnsText(returns: ExperienceReturns | undefined): string {
  if (!returns) return "还没有订单用到这页经验。";
  const parts = [
    `这页经验帮欧拉自主完成 ${returns.autonomousCount} 笔（客户满意 ${returns.satisfiedCount} 笔），共用甲方预算 ¥${returns.dispositionSpend.toLocaleString("zh-CN")}。`,
  ];
  if (returns.repeatCaseCount > 0) {
    parts.push(`其中 ${returns.repeatCaseCount} 笔产生二次售后。`);
  }
  if (returns.majorIncidentCount > 0) {
    parts.push(`其中 ${returns.majorIncidentCount} 笔造成品牌重大事故。`);
  }
  return parts.join("");
}

export function NotebookDrawer({
  open,
  book,
  runs,
  onClose,
  triggerRef,
}: {
  readonly open: boolean;
  readonly book: NotebookVersion;
  readonly runs: readonly CaseRun[];
  readonly onClose: () => void;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const drawer = drawerRef.current;
    closeRef.current?.focus();

    const focusableElements = () => {
      if (!drawer) return [];
      return [...drawer.querySelectorAll<HTMLElement>(
        "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      )].filter((element) => !element.hasAttribute("hidden"));
    };

    const containFocus = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = focusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        drawer?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (focusable.length === 1 || !drawer?.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", containFocus);
    return () => {
      document.removeEventListener("keydown", containFocus);
      if (trigger?.isConnected) trigger.focus();
    };
  }, [open, triggerRef]);

  if (!open) return null;
  const pages = book.activePageIds
    .map((pageId) => book.pagesById[pageId])
    .filter((page) => page !== undefined);
  const returnsByPage = experienceReturnsByPage(runs);

  return (
    <div className="v04-modal-layer">
      <button
        className="v04-drawer-scrim"
        type="button"
        tabIndex={-1}
        aria-label="关闭小本本遮罩"
        onClick={onClose}
      />
      <aside
        id="v04-notebook-drawer"
        className="v04-notebook-drawer"
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="v04-notebook-title"
        tabIndex={-1}
      >
        <div className="v04-notebook-header">
          <div>
            <Notebook size={22} weight="duotone" aria-hidden="true" />
            <div>
              <h2 id="v04-notebook-title">欧拉的小本本</h2>
              <p>{pages.length} 页在用经验</p>
            </div>
          </div>
          <button
            className="v04-icon-button"
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="关闭欧拉的小本本"
            title="关闭"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>
        <div className="v04-notebook-pages">
          {pages.length === 0 ? (
            <div className="v04-notebook-blank">
              <BookOpenText size={32} weight="duotone" aria-hidden="true" />
              <strong>这里还没有经验</strong>
              <p>处理完售后，欧拉会把值得复用的判断写在这里。</p>
            </div>
          ) : (
            <ol>
              {pages.map((page) => (
                <li key={page.id}>
                  <p>{page.sentence}</p>
                  <small>来自 {notebookSource(page.sourceCaseIds)}</small>
                  <small className="v04-page-returns">
                    {pageReturnsText(returnsByPage.get(page.id))}
                  </small>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  );
}

export function AppFrame({
  game,
  notebookOpen,
  onToggleNotebook,
  exportStatus = null,
  onExport = () => undefined,
  liveProcessing = false,
  children,
}: {
  readonly game: V04GameState;
  readonly notebookOpen: boolean;
  readonly onToggleNotebook: () => void;
  readonly exportStatus?:
    | { readonly kind: "success"; readonly filename: string; readonly exportedAt: string }
    | { readonly kind: "error" }
    | null;
  readonly onExport?: () => void;
  readonly liveProcessing?: boolean;
  readonly children: ReactNode;
}) {
  const notebookTriggerRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="v04-shell">
      <header className="v04-header">
        <div className="v04-brand">
          <span>零员工公司</span>
          <strong>松岚售后运营</strong>
        </div>
        <ContractDashboard game={game} liveProcessing={liveProcessing} />
        <div className="v04-header-actions">
          <button
            className="v04-export-button"
            type="button"
            onClick={onExport}
            title="导出经营记录"
          >
            <DownloadSimple size={19} weight="bold" aria-hidden="true" />
            导出经营记录
          </button>
          <button
            className="v04-notebook-toggle"
            ref={notebookTriggerRef}
            type="button"
            onClick={onToggleNotebook}
            aria-expanded={notebookOpen}
            aria-controls="v04-notebook-drawer"
          >
            <Notebook size={19} weight="duotone" aria-hidden="true" />
            欧拉的小本本
          </button>
        </div>
      </header>
      {exportStatus ? (
        <div
          className={`v04-export-status ${exportStatus.kind}`}
          role="status"
          aria-live="polite"
        >
          {exportStatus.kind === "success" ? (
            <>
              <span>经营记录已导出</span>
              <strong>{exportStatus.filename}</strong>
              <time dateTime={exportStatus.exportedAt}>
                {new Intl.DateTimeFormat("zh-CN", {
                  dateStyle: "medium",
                  timeStyle: "medium",
                }).format(new Date(exportStatus.exportedAt))}
              </time>
              <button type="button" onClick={onExport}>再次导出</button>
            </>
          ) : (
            <span>这次没能导出经营记录，请稍后再试。</span>
          )}
        </div>
      ) : null}
      <Progress game={game} />
      <main className="v04-main">{children}</main>
      <NotebookDrawer
        open={notebookOpen}
        book={game.notebook}
        runs={[...game.trialRuns, ...game.fullOneRuns, ...game.fullTwoRuns]}
        onClose={onToggleNotebook}
        triggerRef={notebookTriggerRef}
      />
    </div>
  );
}
