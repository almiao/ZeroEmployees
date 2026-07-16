import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Eye, HandPalm, Play } from "@phosphor-icons/react";
import { ACTION_LABELS } from "../game/engine";
import { renderReflection, renderSuggestion } from "../game/dialogue";
import type {
  CaseAction,
  CaseField,
  CaseResolution,
  CoworkerVersion,
  Permission,
  SupportCase,
} from "../game/types";

interface CaseDeskProps {
  item: SupportCase;
  version: CoworkerVersion;
  permission: Permission;
  inspectionBudget: number;
  canTakeOver: boolean;
  resolution?: CaseResolution;
  timeLimit: number;
  onInspect: (field: CaseField, order: number) => void;
  onResolve: (takeoverAction: CaseAction | undefined, timedOut: boolean) => void;
  onContinue: () => void;
}

const ACTION_ORDER: CaseAction[] = ["replace_part", "replace_unit", "refund", "verify", "safety", "deny"];

function Delta({ label, value }: { label: string; value: number }) {
  const display = value > 0 ? `+${value}` : `${value}`;
  return (
    <span className="delta">
      <span>{label}</span>
      <strong>{display}</strong>
    </span>
  );
}

export function CaseDesk({
  item,
  version,
  permission,
  inspectionBudget,
  canTakeOver,
  resolution,
  timeLimit,
  onInspect,
  onResolve,
  onContinue,
}: CaseDeskProps) {
  const [opened, setOpened] = useState<CaseField["id"][]>([]);
  const [takeoverMode, setTakeoverMode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(timeLimit);
  const deadline = useRef(performance.now() + timeLimit * 1000);
  const settlementStarted = useRef(false);
  const onResolveRef = useRef(onResolve);
  const suggestion = useMemo(() => renderSuggestion(item, version), [item, version]);

  useEffect(() => {
    onResolveRef.current = onResolve;
  }, [onResolve]);

  useEffect(() => {
    setOpened([]);
    setTakeoverMode(false);
    setSecondsLeft(timeLimit);
    deadline.current = performance.now() + timeLimit * 1000;
    settlementStarted.current = false;
  }, [item.id, timeLimit]);

  useEffect(() => {
    if (resolution) return undefined;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000));
      setSecondsLeft(remaining);
    }, 250);
    return () => window.clearInterval(timer);
  }, [item.id, resolution, timeLimit]);

  useEffect(() => {
    if (secondsLeft !== 0 || resolution || settlementStarted.current) return;
    settlementStarted.current = true;
    onResolveRef.current(undefined, true);
  }, [resolution, secondsLeft]);

  const resolve = (takeoverAction: CaseAction | undefined, timedOut: boolean) => {
    if (settlementStarted.current) return;
    settlementStarted.current = true;
    onResolve(takeoverAction, timedOut);
  };

  const reveal = (field: CaseField) => {
    if (opened.includes(field.id) || opened.length >= 2 || inspectionBudget <= 0 || resolution) return;
    const next = [...opened, field.id];
    setOpened(next);
    onInspect(field, next.length);
  };

  if (resolution) {
    return (
      <section className="case-outcome" aria-live="polite">
        <div className="outcome-heading">
          <div className="customer-avatar" aria-hidden="true">{item.initials}</div>
          <div>
            <p className="overline">处理已经落地</p>
            <h2>{item.customer}后来怎么样</h2>
          </div>
        </div>

        <p className="outcome-copy">{resolution.outcome}</p>

        <div className="delta-row" aria-label="本单资源变化">
          <Delta label="现金" value={resolution.delta.cash} />
          <Delta label="口碑" value={resolution.delta.reputation} />
          <Delta label="精力" value={resolution.delta.energy} />
          <Delta label="积压" value={resolution.delta.backlog} />
        </div>

        {resolution.permissionGated ? (
          <p className="system-note">退款章限制了自动执行。这笔被转入人工队列。</p>
        ) : null}

        <blockquote className="vera-quote">
          <span>欧拉</span>
          <p>{renderReflection(resolution)}</p>
        </blockquote>

        <button className="button primary" type="button" onClick={onContinue}>
          继续值班
        </button>
      </section>
    );
  }

  return (
    <section className="case-desk">
      <div className="case-heading">
        <div className="customer-avatar" aria-hidden="true">{item.initials}</div>
        <div className="case-heading-copy">
          <p className="overline">{item.customer} · ¥{item.amount}</p>
          <h2>{item.title}</h2>
        </div>
        <div className={`timer ${secondsLeft <= 10 ? "urgent" : ""}`} aria-label={`剩余 ${secondsLeft} 秒`}>
          <Clock size={18} weight="bold" />
          <span>{secondsLeft}s</span>
        </div>
      </div>

      <div className="customer-message">
        <span>{item.customer}</span>
        <p>“{item.message}”</p>
      </div>

      <div className="vera-suggestion">
        <div className="vera-mark" aria-hidden="true">欧</div>
        <div>
          <span>{version.shortName}建议</span>
          <p>{suggestion}</p>
        </div>
      </div>

      <div className="evidence-section">
        <div className="section-line">
          <div>
            <h3>你先看什么</h3>
            <p>本单最多翻开两格。整波还剩 {inspectionBudget} 次抽查。</p>
          </div>
          <Eye size={21} aria-hidden="true" />
        </div>

        <div className="evidence-grid">
          {item.fields.map((field) => {
            const isOpen = opened.includes(field.id);
            const disabled = !isOpen && (opened.length >= 2 || inspectionBudget <= 0);
            return (
              <button
                className={`evidence-cell ${isOpen ? "open" : ""}`}
                type="button"
                key={field.id}
                onClick={() => reveal(field)}
                disabled={disabled}
                aria-expanded={isOpen}
              >
                <span>{field.label}</span>
                <strong>{isOpen ? field.value : "内容未展开"}</strong>
                <small>{isOpen ? "已查看" : disabled ? "本单不再查看" : "点击翻开"}</small>
              </button>
            );
          })}
        </div>
      </div>

      <div className="decision-zone">
        {!takeoverMode ? (
          <>
            <button className="button primary" type="button" onClick={() => resolve(undefined, false)}>
              <Play size={18} weight="fill" />
              让她执行
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() => setTakeoverMode(true)}
              disabled={!canTakeOver}
            >
              <HandPalm size={19} weight="bold" />
              {canTakeOver ? "我来处理" : "接管机会已用"}
            </button>
          </>
        ) : (
          <div className="takeover-panel">
            <div>
              <h3>你准备怎么处理</h3>
              <p>接管会消耗 1 点精力。没有预先标出的正确答案。</p>
            </div>
            <div className="action-grid">
              {ACTION_ORDER.map((action) => (
                <button type="button" key={action} onClick={() => resolve(action, false)}>
                  {ACTION_LABELS[action]}
                </button>
              ))}
            </div>
            <button className="text-button" type="button" onClick={() => setTakeoverMode(false)}>
              先不接管
            </button>
          </div>
        )}
      </div>

      <p className="permission-note">
        当前权限：{permission === "full" ? "全额退款可自动执行" : "大额退款和换货必须转人工"}
      </p>
    </section>
  );
}
