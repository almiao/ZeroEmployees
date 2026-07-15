import type { ReactNode } from "react";
import { Archive, Gauge, Heart, Stack, Wallet } from "@phosphor-icons/react";
import type { CoworkerVersion, Resources, Stage } from "../game/types";

const STAGE_GROUPS: Array<{ label: string; stages: Stage[] }> = [
  { label: "接单", stages: ["welcome", "opening"] },
  { label: "值班", stages: ["wave1"] },
  { label: "追查", stages: ["hypothesis", "trace"] },
  { label: "教学", stages: ["teach", "paraphrase"] },
  { label: "试跑", stages: ["compare", "deploy"] },
  { label: "生产", stages: ["wave2"] },
  { label: "复盘", stages: ["review", "reflection", "end"] },
];

function groupIndex(stage: Stage) {
  return STAGE_GROUPS.findIndex((group) => group.stages.includes(stage));
}

export function ResourceStrip({ resources }: { resources: Resources }) {
  const items = [
    { label: "现金", value: `¥${resources.cash}`, icon: Wallet },
    { label: "口碑", value: resources.reputation, icon: Heart },
    { label: "精力", value: resources.energy, icon: Gauge },
    { label: "积压", value: resources.backlog, icon: Stack },
  ];
  return (
    <div className="resource-strip" aria-label="公司状态">
      {items.map(({ label, value, icon: Icon }) => (
        <div className="resource-item" key={label}>
          <Icon size={17} weight="bold" aria-hidden="true" />
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

export function StageRail({ stage }: { stage: Stage }) {
  const activeIndex = groupIndex(stage);
  return (
    <nav className="stage-rail" aria-label="今天的流程">
      <p>今天的工作</p>
      <ol>
        {STAGE_GROUPS.map((group, index) => (
          <li
            key={group.label}
            className={index === activeIndex ? "active" : index < activeIndex ? "done" : ""}
            aria-current={index === activeIndex ? "step" : undefined}
          >
            <span>{index + 1}</span>
            {group.label}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function VeraAside({
  version,
  showRisk = false,
  children,
}: {
  version: CoworkerVersion;
  showRisk?: boolean;
  children?: ReactNode;
}) {
  return (
    <aside className="vera-aside">
      <div className="vera-identity">
        <div className="vera-portrait" aria-hidden="true">薇</div>
        <div>
          <span>数字同事</span>
          <h2>薇拉</h2>
        </div>
      </div>
      <div className="version-stamp">
        <Archive size={18} weight="bold" aria-hidden="true" />
        <div>
          <span>当前观察对象</span>
          <strong>{version.name}</strong>
        </div>
      </div>
      <p className="vera-summary">{version.summary}</p>
      {showRisk ? (
        <div className="risk-copy">
          <span>生产中已经暴露的风险</span>
          <p>{version.risk}</p>
        </div>
      ) : (
        <div className="risk-copy risk-copy-neutral">
          <span>工作习惯尚未确认</span>
          <p>先看她怎么处理具体的人，再下结论。</p>
        </div>
      )}
      {children}
    </aside>
  );
}
