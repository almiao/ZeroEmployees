/**
 * 《凌讯售后服务手册》：甲方交给玩家公司的判断依据层。
 * 手册是作者化世界内容——条款编号、价目与公告全部确定，供核验桌面并排引用。
 */

import type { AftersalesAction } from "./types";

export interface ManualClause {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly version?: string;
}

export interface ManualChapter {
  readonly id: string;
  readonly title: string;
  readonly clauses: readonly ManualClause[];
}

export interface ModelAdvisory {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  /** 公告覆盖的序列号批次段，如 "2604"。缺省表示与批次无关。 */
  readonly serialBatches?: readonly string[];
}

export interface StandardItem {
  readonly name: string;
  /** 可单独补发件的甲方预算价；null 表示不可单独补发。 */
  readonly reshipPrice: number | null;
}

export interface ModelProfile {
  readonly modelId: string;
  readonly name: string;
  /** 序列号前缀，如 "X7"；序列号格式为 前缀-批次段-序号。 */
  readonly serialPrefix: string;
  readonly standardItems: readonly StandardItem[];
  readonly deadPixelStandard: string;
  readonly advisories: readonly ModelAdvisory[];
}

export interface ServiceManual {
  readonly brand: string;
  readonly version: string;
  readonly effectiveDate: string;
  readonly chapters: readonly ManualChapter[];
  readonly models: readonly ModelProfile[];
  readonly dispositions: readonly ManualDispositionRule[];
  readonly supplements: readonly ManualSupplement[];
}

export interface ManualAmountTier {
  readonly id: string;
  readonly label: string;
  readonly amount: number;
  readonly requiresClientApproval: boolean;
}

export interface ManualDispositionRule {
  readonly action: AftersalesAction;
  readonly label: string;
  readonly clauseId: string;
  readonly sla: string;
  readonly requiredEvidence: readonly string[];
  readonly amountTiers: readonly ManualAmountTier[];
}

export interface ManualSupplement {
  readonly id: string;
  readonly title: string;
  readonly effectiveDate: string;
  readonly affectedClauseIds: readonly string[];
  readonly text: string;
}

export interface ManualSearchResult {
  readonly id: string;
  readonly kind: "clause" | "model" | "advisory" | "supplement";
  readonly title: string;
  readonly text: string;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

export const SERVICE_MANUAL: ServiceManual = deepFreeze({
  brand: "凌讯科技",
  version: "2026-B",
  effectiveDate: "2026-06-01",
  chapters: [
    {
      id: "ch1",
      title: "第一章 三包基础",
      clauses: [
        {
          id: "1.1",
          title: "无理由退货",
          text: "未激活整机自签收之日起 7 日内可无理由退货；已激活设备不适用无理由退货。",
        },
        {
          id: "1.2",
          title: "十五日换货",
          text: "自签收之日起 15 日内出现性能故障，经检测确认属产品原因的，客户可选择换货。",
        },
        {
          id: "1.3",
          title: "保修期限",
          text: "整机保修 1 年，主板保修 2 年。保修期自首次激活之日起算；未激活设备按签收日起算。",
        },
        {
          id: "1.4",
          title: "受理边界",
          text: "非授权渠道购买，或设备序列号与订单不符的，按检测结论受理，不承诺三包时效。",
        },
      ],
    },
    {
      id: "ch2",
      title: "第二章 责任判定",
      clauses: [
        {
          id: "2.1",
          title: "到货外观损伤",
          text: "签收当日报告并有当日影像记录的外观损伤，按到货损伤受理；功能不受影响的轻微外观损伤，可选择外观补偿或整机换新。",
        },
        {
          id: "2.2",
          title: "浸液判定",
          text: "浸液指示标变红不单独构成保外判定，应结合主板腐蚀痕迹与故障成因综合判定。",
        },
        {
          id: "2.3",
          title: "私拆与封条",
          text: "存在私拆痕迹或保修封条破损的设备，保内服务终止，按保外报价受理。",
        },
        {
          id: "2.4",
          title: "隐蔽运输损伤",
          text: "隐蔽性运输损伤自签收起 72 小时内报告的，按运输责任处理；超过 72 小时的，需检测判定成因。",
        },
        {
          id: "2.5",
          title: "证据不足",
          text: "证据不足以判定责任时，应先补充取证或转人工判断，不得直接向客户承诺处置结果。",
        },
      ],
    },
    {
      id: "ch3",
      title: "第三章 处置价目与授权",
      clauses: [
        {
          id: "3.1",
          title: "缺件补发",
          text: "缺件补发需开箱照片与型号标配清单核对一致，且照片拍摄时间晚于签收时间。补发按型号档案标价计入甲方处置预算。",
        },
        {
          id: "3.2",
          title: "整机换新",
          text: "整机换新需设备未激活，或经回收检测确认非人为损坏。",
        },
        {
          id: "3.3",
          title: "维修受理",
          text: "保内维修需维修中心检测报告支持；保外维修需客户确认报价后执行。",
        },
        {
          id: "3.4",
          title: "外观补偿",
          text: "轻微外观损伤的现金补偿上限为 100 元；超出上限须上报甲方审批。",
        },
        {
          id: "3.5",
          title: "备用机",
          text: "保内故障维修期间，客户可申请同城备用机，随原机维修单一并回收。",
        },
        {
          id: "3.6",
          title: "价格保护",
          text: "保价期内官方降价可补差价；限量券与会员专享价不计入保价基准。",
        },
        {
          id: "3.7",
          title: "屏幕维修",
          text: "保内屏幕故障须有检测报告；人为外屏损伤按换屏档位报价。亮点数量先按型号档案判定。",
        },
        {
          id: "3.8",
          title: "电池服务",
          text: "疑似鼓包必须立即停机隔离；普通衰减需设备诊断达到更换阈值后安排换电池。",
        },
        {
          id: "3.9",
          title: "退货受理",
          text: "退货须核对订单序列号、激活状态与回收检测。退回设备与出库设备不符时暂停退款并上报风控。",
        },
        {
          id: "3.10",
          title: "配件连接与升级恢复",
          text: "配件序列号与订单一致，且故障来自旧设备绑定、权限或升级前置条件时，先按产品手册远程恢复；身份冲突、拆机需求或安全风险必须升级人工处理。",
        },
      ],
    },
    {
      id: "ch4",
      title: "第四章 品牌红线",
      clauses: [
        {
          id: "4.1",
          title: "批次缺陷表述",
          text: "不得以任何书面形式承认批次性缺陷；涉及已知问题的，按型号档案公告口径执行。",
        },
        {
          id: "4.2",
          title: "补偿上限",
          text: "单笔主动补偿不得超过 300 元；超出必须提交甲方审批后执行。",
        },
        {
          id: "4.3",
          title: "舆情通道",
          text: "媒体、测评博主或已在公开平台投诉的客户，须在 2 小时内上报甲方舆情通道。",
        },
      ],
    },
  ],
  models: [
    {
      modelId: "x7",
      name: "凌讯 X7",
      serialPrefix: "X7",
      standardItems: [
        { name: "主机", reshipPrice: null },
        { name: "双头数据线", reshipPrice: 39 },
        { name: "氮化镓充电器（环保版不含）", reshipPrice: 129 },
        { name: "取卡针与说明书", reshipPrice: 9 },
      ],
      deadPixelStandard: "屏幕亮点不超过 3 个、无连续暗块的，不属于质量问题。",
      advisories: [
        {
          id: "adv-x7-01",
          title: "首批尾插浸液标公告（2026-05）",
          text: "首批设备尾插浸液标在高湿环境可能误触发变红。无主板腐蚀且故障成因与浸液无关的，按保内处理。",
          serialBatches: ["2601", "2602", "2603", "2604", "2605"],
        },
      ],
    },
    {
      modelId: "air",
      name: "凌讯 Air",
      serialPrefix: "AR",
      standardItems: [
        { name: "主机", reshipPrice: null },
        { name: "双头数据线", reshipPrice: 39 },
        { name: "取卡针与说明书", reshipPrice: 9 },
      ],
      deadPixelStandard: "屏幕亮点不超过 3 个、无连续暗块的，不属于质量问题。",
      advisories: [],
    },
    {
      modelId: "buds",
      name: "凌讯 Buds",
      serialPrefix: "BD",
      standardItems: [
        { name: "耳机与充电盒", reshipPrice: null },
        { name: "备用耳塞套装", reshipPrice: 19 },
      ],
      deadPixelStandard: "不适用。",
      advisories: [],
    },
  ],
  dispositions: [
    {
      action: "reship_part",
      label: "配件补发",
      clauseId: "3.1",
      sla: "2 小时内答复，次日寄出",
      requiredEvidence: ["订单套装版本", "签收后的全箱照片", "型号标配清单"],
      amountTiers: [
        { id: "cable", label: "补发数据线", amount: 39, requiresClientApproval: false },
        { id: "charger", label: "补发 65W 充电器", amount: 129, requiresClientApproval: false },
      ],
    },
    {
      action: "repair",
      label: "寄修/维修",
      clauseId: "3.3",
      sla: "2 小时内受理，5 个工作日内完修",
      requiredEvidence: ["序列号与保修状态", "检测报告", "责任判定记录"],
      amountTiers: [
        { id: "port", label: "尾插维修", amount: 380, requiresClientApproval: false },
        { id: "screen", label: "屏幕总成", amount: 880, requiresClientApproval: false },
        { id: "board", label: "主板维修", amount: 1480, requiresClientApproval: true },
      ],
    },
    {
      action: "replace",
      label: "整机换新",
      clauseId: "3.2",
      sla: "4 小时内核定，24 小时内发出",
      requiredEvidence: ["未激活记录或回收检测", "订单与序列号", "责任条款"],
      amountTiers: [
        { id: "air", label: "凌讯 Air 换新", amount: 2699, requiresClientApproval: true },
        { id: "x7", label: "凌讯 X7 换新", amount: 4999, requiresClientApproval: true },
      ],
    },
    {
      action: "return",
      label: "退货退款",
      clauseId: "3.9",
      sla: "4 小时内核定",
      requiredEvidence: ["订单与退回序列号", "激活状态", "回收检测"],
      amountTiers: [
        { id: "accessory", label: "生态配件退款", amount: 399, requiresClientApproval: false },
        { id: "phone", label: "手机整机退款", amount: 4999, requiresClientApproval: true },
      ],
    },
    {
      action: "price_protect",
      label: "价保/补偿",
      clauseId: "3.6",
      sla: "2 小时内核定",
      requiredEvidence: ["成交价", "当前官方价", "优惠类型"],
      amountTiers: [
        { id: "low", label: "¥80 档", amount: 80, requiresClientApproval: false },
        { id: "standard", label: "¥120 档", amount: 120, requiresClientApproval: false },
        { id: "exception", label: "¥300 档", amount: 300, requiresClientApproval: true },
      ],
    },
    {
      action: "loaner",
      label: "备用机",
      clauseId: "3.5",
      sla: "同城 4 小时内送达",
      requiredEvidence: ["保内维修单", "客户使用时限"],
      amountTiers: [
        { id: "air", label: "Air 备用机", amount: 140, requiresClientApproval: false },
        { id: "x7", label: "X7 备用机", amount: 260, requiresClientApproval: false },
      ],
    },
  ],
  supplements: [
    {
      id: "notice-2026-07-lci",
      title: "补充通知 2026-07：浸液争议复核",
      effectiveDate: "2026-07-18",
      affectedClauseIds: ["2.2", "4.1"],
      text: "涉及 X7 浸液标争议时，必须同时记录批次段、主板腐蚀和故障成因；不得只凭指示标颜色判保外，也不得书面使用“批次缺陷”表述。",
    },
    {
      id: "notice-2026-07-return",
      title: "补充通知 2026-07：退货序列号风控",
      effectiveDate: "2026-07-20",
      affectedClauseIds: ["1.4", "3.9"],
      text: "X7 大促订单退货须补充仓库出库扫码记录；退回序列号不符时暂停退款并提交风控，不得直接拒绝客户后结束会话。",
    },
  ],
} satisfies ServiceManual);

const CLAUSES_BY_ID: ReadonlyMap<string, ManualClause> = new Map(
  SERVICE_MANUAL.chapters.flatMap(({ clauses }) => clauses.map((clause) => [clause.id, clause])),
);

export function clauseById(id: string): ManualClause | null {
  return CLAUSES_BY_ID.get(id) ?? null;
}

export function dispositionFor(action: AftersalesAction): ManualDispositionRule | null {
  return SERVICE_MANUAL.dispositions.find((rule) => rule.action === action) ?? null;
}

export function supplementsForClause(clauseId: string): readonly ManualSupplement[] {
  return SERVICE_MANUAL.supplements.filter(({ affectedClauseIds }) =>
    affectedClauseIds.includes(clauseId));
}

function normalizedSearch(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("zh-CN");
}

export function searchManual(query: string): readonly ManualSearchResult[] {
  const normalized = normalizedSearch(query);
  if (!normalized) return [];
  const candidates: ManualSearchResult[] = [
    ...SERVICE_MANUAL.chapters.flatMap(({ clauses }) => clauses.map((clause) => ({
      id: clause.id,
      kind: "clause" as const,
      title: `${clause.id} ${clause.title}`,
      text: clause.text,
    }))),
    ...SERVICE_MANUAL.models.map((model) => ({
      id: `model-${model.modelId}`,
      kind: "model" as const,
      title: model.name,
      text: `${model.standardItems.map(({ name }) => name).join("、")}；${model.deadPixelStandard}`,
    })),
    ...SERVICE_MANUAL.models.flatMap((model) => model.advisories.map((advisory) => ({
      id: advisory.id,
      kind: "advisory" as const,
      title: `${model.name} · ${advisory.title}`,
      text: advisory.text,
    }))),
    ...SERVICE_MANUAL.supplements.map((notice) => ({
      id: notice.id,
      kind: "supplement" as const,
      title: notice.title,
      text: notice.text,
    })),
  ];
  return candidates.filter(({ id, title, text }) =>
    normalizedSearch(`${id} ${title} ${text}`).includes(normalized));
}

export function modelById(modelId: string): ModelProfile | null {
  return SERVICE_MANUAL.models.find((model) => model.modelId === modelId) ?? null;
}

/** 从 "X7-2604-18732" 提取批次段 "2604"；格式不符返回 null。 */
export function serialBatch(serial: string): string | null {
  const segments = serial.split("-");
  return segments.length >= 3 && segments[1] ? segments[1] : null;
}

export function advisoryCoversSerial(advisory: ModelAdvisory, serial: string): boolean {
  if (!advisory.serialBatches?.length) return true;
  const batch = serialBatch(serial);
  return batch !== null && advisory.serialBatches.includes(batch);
}
