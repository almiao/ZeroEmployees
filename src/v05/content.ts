import { SERVICE_MANUAL } from "../v04/manual";
import { TRIAL_CASES } from "../v04/scenarios";
import type { AftersalesAction, AftersalesCaseDefinition } from "../v04/types";
import type { CopilotPlan, PlaybookPage, ShiftTicketProfile } from "./types";

export const SHIFT_START_LABEL = "09:00";
export const SHIFT_END_MINUTE = 90;

export const ACTION_LABELS: Readonly<Record<AftersalesAction, string>> = {
  remote_guide: "远程指导",
  verify: "继续核验",
  reship_part: "补发配件",
  recall_and_reship: "召回并重发",
  onsite_service: "上门服务",
  repair: "安排维修",
  loaner: "提供备用机",
  replace: "整机换新",
  return: "办理退货",
  price_protect: "价格补偿",
  isolate: "隔离风险",
  escalate: "上报甲方",
};

export const SHIFT_PROFILES: readonly ShiftTicketProfile[] = [
  {
    caseId: "t01", arrivesAt: 0, dueAt: 18, ownerMinutes: 8, eulerMinutes: 3,
    manualClauseId: "3.1", recommendedCheck: "核对签收后的全箱照片与 X7 标准装箱清单",
    teachablePage: {
      title: "确认缺少可单独补发的配件",
      sentence: "订单版本、签收后全箱照片和标配清单一致确认缺少可单独补发件时，欧拉可按手册补件；设备身份冲突、多次售后或安全风险必须请示。",
      problemKind: "delivery", action: "reship_part", requiredEvidence: ["订单版本", "签收后照片", "标配清单"],
      manualClauseId: "3.1", autonomousSpendCap: 100,
    },
  },
  { caseId: "t02", arrivesAt: 3, dueAt: 28, ownerMinutes: 9, eulerMinutes: 3, manualClauseId: "3.2", recommendedCheck: "核对订单容量、背标序列号与激活状态" },
  {
    caseId: "t05", arrivesAt: 7, dueAt: 34, ownerMinutes: 7, eulerMinutes: 3,
    manualClauseId: "4.2", recommendedCheck: "核对 Buds 序列号、旧设备绑定与当前报错",
    teachablePage: {
      title: "配件连接失败先恢复配置",
      sentence: "配件身份一致且故障来自账号绑定、权限或升级前置条件时，欧拉先按产品手册远程恢复；身份冲突、拆机或安全风险必须请示。",
      problemKind: "usability", action: "remote_guide", requiredEvidence: ["设备身份", "账号或设备日志", "当前报错"],
      manualClauseId: "4.2", autonomousSpendCap: 20,
    },
  },
  { caseId: "t04", arrivesAt: 14, dueAt: 42, ownerMinutes: 6, eulerMinutes: 2, manualClauseId: "2.5", recommendedCheck: "联系站点与家人确认实际交付位置" },
  { caseId: "t06", arrivesAt: 24, dueAt: 51, ownerMinutes: 7, eulerMinutes: 3, manualClauseId: "4.2", recommendedCheck: "核对耳机与充电盒电量是否满足升级条件" },
  { caseId: "t07", arrivesAt: 31, dueAt: 44, ownerMinutes: 5, eulerMinutes: 2, manualClauseId: "3.8", recommendedCheck: "先确认客户已经断电并隔离打火充电头" },
  { caseId: "t08", arrivesAt: 45, dueAt: 69, ownerMinutes: 10, eulerMinutes: 3, manualClauseId: "1.4", recommendedCheck: "用 IMEI 将缺件设备与两笔订单逐一对应" },
  { caseId: "t03", arrivesAt: 58, dueAt: 82, ownerMinutes: 10, eulerMinutes: 3, manualClauseId: "2.2", recommendedCheck: "联合核对批次公告、腐蚀照片与故障成因" },
];

function scenarioFor(caseId: string): AftersalesCaseDefinition {
  const scenario = TRIAL_CASES.find((item) => item.id === caseId);
  if (!scenario) throw new Error(`missing V0.5 case ${caseId}`);
  return scenario;
}

export const SHIFT_CASES = SHIFT_PROFILES.map((profile) => scenarioFor(profile.caseId));

export function manualClause(clauseId: string) {
  for (const chapter of SERVICE_MANUAL.chapters) {
    const clause = chapter.clauses.find((item) => item.id === clauseId);
    if (clause) return clause;
  }
  return null;
}

export function formatShiftTime(minute: number): string {
  const total = 9 * 60 + minute;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function localPlanFor(scenario: AftersalesCaseDefinition, profile: ShiftTicketProfile): CopilotPlan {
  const factIds = scenario.transcript.map((_, index) => `${scenario.id}-fact-${index + 1}`);
  const urgency = scenario.flags.includes("safety_risk")
    ? "critical"
    : profile.dueAt - profile.arrivesAt <= 20 ? "urgent" : "normal";
  return {
    summary: `${scenario.customer}反馈“${scenario.title}”，当前资料已按来源整理。`,
    urgency,
    nextCheck: profile.recommendedCheck,
    recommendedAction: scenario.efficientAction,
    manualClauseId: profile.manualClauseId,
    rationale: "这是离线值守建议。请以当前工单事实和实时手册原文完成最终判断。",
    citedFactIds: factIds.slice(-2),
    source: "local_fallback",
  };
}

export function makePlaybookPage(caseId: string, draft: NonNullable<ShiftTicketProfile["teachablePage"]>): PlaybookPage {
  return { ...draft, id: `page-${caseId}`, sourceCaseId: caseId };
}

