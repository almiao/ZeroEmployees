/**
 * 《澜川售后服务手册》：甲方交给玩家公司的判断依据层。
 * 手册是作者化世界内容——条款编号、价目与公告全部确定，供核验桌面并排引用。
 */

export interface ManualClause {
  readonly id: string;
  readonly title: string;
  readonly text: string;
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
  brand: "澜川科技",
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
      name: "澜川 X7",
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
      name: "澜川 Air",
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
      name: "澜川 Buds",
      serialPrefix: "BD",
      standardItems: [
        { name: "耳机与充电盒", reshipPrice: null },
        { name: "备用耳塞套装", reshipPrice: 19 },
      ],
      deadPixelStandard: "不适用。",
      advisories: [],
    },
  ],
} satisfies ServiceManual);

const CLAUSES_BY_ID: ReadonlyMap<string, ManualClause> = new Map(
  SERVICE_MANUAL.chapters.flatMap(({ clauses }) => clauses.map((clause) => [clause.id, clause])),
);

export function clauseById(id: string): ManualClause | null {
  return CLAUSES_BY_ID.get(id) ?? null;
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
