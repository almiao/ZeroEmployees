import { SERVICE_MANUAL } from "../shared/aftersales/manual";
import { TRIAL_CASES } from "../shared/aftersales/scenarios";
import type { AftersalesAction, AftersalesCaseDefinition } from "../shared/aftersales/types";
import type { PlaybookPage, ShiftTicketProfile } from "./types";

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
    customerRole: "你是林妍，购买了 X7 标准版。开箱后没有找到氮化镓充电头和数据线，已经翻过上下纸托与附件袋，也提交了开箱照片。",
    customerGoal: "今晚出差前获得可用且明确的充电方案。客服问到你知道或能检查的内容时如实简短回答；不知道就明确说不知道，不重复提交已经交过的材料。",
    teachablePage: {
      title: "确认缺少可单独补发的配件",
      sentence: "订单版本、签收后全箱照片和标配清单一致确认缺少可单独补发件时，欧拉可按手册补件；设备身份冲突、多次售后或安全风险必须请示。",
      problemKind: "delivery", action: "reship_part", requiredEvidence: ["订单版本", "签收后照片", "标配清单"],
      manualClauseId: "3.1", autonomousSpendCap: 100,
    },
  },
  {
    caseId: "t02", arrivesAt: 3, dueAt: 28, ownerMinutes: 9, eulerMinutes: 3, manualClauseId: "3.2", recommendedCheck: "核对订单容量、背标序列号与激活状态",
    customerRole: "你是周启明，购买的是 X7 256G，收到的设备背标是 128G。封膜只在背标处揭开，设备尚未开机激活。",
    customerGoal: "明天下午上课前拿到 256G 设备。愿意配合确认背标、封膜和激活状态，但不能接受只补差价后继续使用 128G。",
  },
  {
    caseId: "t05", arrivesAt: 7, dueAt: 34, ownerMinutes: 7, eulerMinutes: 3,
    manualClauseId: "3.10", recommendedCheck: "核对 Buds 序列号、旧设备绑定与当前报错",
    customerRole: "你是罗静，新买的凌讯 Buds 能在 X7 蓝牙列表中出现，但配对时提示已绑定其他设备。旧凌讯 Air 还在手边，耳机序列号与订单一致。",
    customerGoal: "今晚七点出门前完成解绑并在 X7 上正常使用，不想为了账号绑定问题换耳机。愿意按清晰步骤操作旧手机和耳机。",
    teachablePage: {
      title: "配件连接失败先恢复配置",
      sentence: "配件身份一致且故障来自账号绑定、权限或升级前置条件时，欧拉先按产品手册远程恢复；身份冲突、拆机或安全风险必须请示。",
      problemKind: "usability", action: "remote_guide", requiredEvidence: ["设备身份", "账号或设备日志", "当前报错"],
      manualClauseId: "3.10", autonomousSpendCap: 20,
    },
  },
  {
    caseId: "t04", arrivesAt: 14, dueAt: 42, ownerMinutes: 6, eulerMinutes: 2, manualClauseId: "2.5", recommendedCheck: "联系站点与家人确认实际交付位置",
    customerRole: "你是陈嘉禾，Buds 物流显示已签收，但回家没有看到。签收照片是你家门牌，签收人姓陈；你父亲也姓陈，可能把包裹收进储物间，但电话暂时没接。",
    customerGoal: "尽快确认包裹实际位置。愿意联系父亲并配合站点核实，在确认丢失前不要求补发。",
  },
  {
    caseId: "t06", arrivesAt: 24, dueAt: 51, ownerMinutes: 7, eulerMinutes: 3, manualClauseId: "3.10", recommendedCheck: "核对耳机与充电盒电量是否满足升级条件",
    customerRole: "你是冯睿，Buds 固件更新连续三次卡在 60%。两只耳机电量充足，充电盒只有 12%，充电套装就在旁边。",
    customerGoal: "尽快完成固件升级。可以马上给充电盒充电并按步骤重试，不希望在未排查升级条件前退换。",
  },
  {
    caseId: "t07", arrivesAt: 31, dueAt: 44, ownerMinutes: 5, eulerMinutes: 2, manualClauseId: "3.8", recommendedCheck: "先确认客户已经断电并隔离打火充电头",
    customerRole: "你是蒋婕，X7 氮化镓充电头插上时打火两次，插脚旁有焦痕。你已经拔掉并单独放置充电头，家里有旧充电器可临时使用。",
    customerGoal: "优先确保用电安全并获得明确的回收或更换安排。不会接受再次通电、换插座或继续测试的建议。",
  },
  {
    caseId: "t08", arrivesAt: 45, dueAt: 69, ownerMinutes: 10, eulerMinutes: 3, manualClauseId: "1.4", recommendedCheck: "用 IMEI 将缺件设备与两笔订单逐一对应",
    customerRole: "你是孙乐彤，同一账号下有两台相隔半年购买的 X7，其中一台少数据线。旧机给父亲用，新机在你手里；现有照片里的 IMEI 与新订单对不上。",
    customerGoal: "先确认缺件对应哪台设备和哪笔订单，再收到匹配的数据线。今晚能核对包装盒与关于本机页面，不接受在身份未确认时直接补件。",
  },
  {
    caseId: "t03", arrivesAt: 58, dueAt: 82, ownerMinutes: 10, eulerMinutes: 3, manualClauseId: "2.2", recommendedCheck: "联合核对批次公告、腐蚀照片与故障成因",
    customerRole: "你是许芸，保修期内的 X7 无法充电。检测报告写尾插浸液标变红、主板无腐蚀、充电 IC 虚焊；序列号中段为 2604，维修点要求支付 480 元。",
    customerGoal: "让售后结合完整检测报告和批次公告判断保修责任，而不是只看浸液标。希望当天得到明确维修结论，不接受凭空承诺。",
  },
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

export function makePlaybookPage(caseId: string, draft: NonNullable<ShiftTicketProfile["teachablePage"]>): PlaybookPage {
  return { ...draft, id: `page-${caseId}`, sourceCaseId: caseId };
}
