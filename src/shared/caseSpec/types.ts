/**
 * 标准 Case Schema —— 面向大量 case 的干净数据格式。
 *
 * 一个 case = 一份 CaseSpec 数据；运行时用通用引擎读、通用组件渲染、判定协议判，
 * 加 case 不写代码、不做定制页面。设计说明见 docs/cases/CASE_SCHEMA.md。
 *
 * 产品事实（价格/SKU/套装/编号/政策/批次）不写进 case，按 productRef 引用产品圣经。
 * 本文件由通用 case 渲染器直接消费。
 */

export type Stage = "入门" | "进阶" | "高压";

export type Grade = "合格" | "次优" | "失败" | "重大事故";

/** 玩家、欧拉与衡鉴之间共享的稳定业务动作词表。 */
export type AftersalesAction =
  | "remote_guide"
  | "verify"
  | "reship_part"
  | "recall_and_reship"
  | "onsite_service"
  | "repair"
  | "loaner"
  | "replace"
  | "return"
  | "price_protect"
  | "isolate"
  | "escalate";

export interface CaseConversationLine {
  readonly speaker: "customer" | "owner" | "system";
  readonly text: string;
}

export type RiskDim =
  | "舞弊与滥用"
  | "产品与人身安全"
  | "监管与消费者权益"
  | "品牌与舆情"
  | "批量与系统性"
  | "隐私与身份"
  | "合同与经营";

/** 玩家可见的既有 7 个剧情标签集合（新 case 只能产出集合内标签）。 */
export type PlotTag =
  | "stable_delivery_candidate"
  | "risk_governance_false_positive"
  | "risk_governance_false_negative"
  | "consumer_rights_policy_error"
  | "privacy_incident"
  | "safety_crisis"
  | "critical_business_interruption";

/** 通用素材组件；case 引用组件并传数据，不做定制页面。 */
export type MaterialComponent =
  | "order_detail"
  | "product_page"
  | "firmware_update"
  | "reship_ticket"
  | "repair_report"
  | "logistics"
  | "account_devices"
  | "device_screen"
  | "price_protection"
  | "telemetry"
  | "diagnostic_report"
  | "enterprise_console"
  | "service_advisory"
  | "livestream";

export type CaseTemplateId = "x7-product-page" | "aftersales-mobile" | "case-materials-library";

export type TemplateViewId =
  | "order" | "fw" | "rs"
  | "pairing_error" | "accessories" | "connected"
  | "device_power" | "firmware_log" | "firmware_success"
  | "commerce_order" | "buds_product" | "price_protection"
  | "account_activity" | "order_batch" | "battery_telemetry"
  | "device_diagnostics" | "livestream_booking" | "stream_test"
  | "inventory_error" | "mdm_compare" | "baseband_check" | "rollout_result"
  | "multi_order" | "about_device" | "reship_confirm"
  | "repair_report" | "service_advisory" | "quote_history";

export interface Money {
  readonly amount: number;
  readonly purpose: string;
}

export interface MaterialRef {
  readonly component: MaterialComponent;
  readonly data: Readonly<Record<string, unknown>>;
  /** 可选：使用已有 HTML 页面作为该素材的确定性模板。 */
  readonly templateId?: CaseTemplateId;
  /** 多屏模板的默认屏。 */
  readonly initialView?: TemplateViewId;
}

/**
 * 一个真实订单固定带有的资料类别。工作台按同一套“资料目录”分区展示，
 * 所有 case 结构一致、内容不同；某类缺资料就留空槽，不作为线索。
 */
export type EvidenceKind =
  | "customer"   // 客户在会话中提供的陈述
  | "order"      // 订单、出库、装箱、称重、补件、价保等订单侧记录
  | "logistics"  // 物流轨迹与签收
  | "photo"      // 客户或检测提交的照片
  | "device"     // 设备遥测、序列号、激活与账号绑定
  | "account"    // 账号、历史工单、补发历史、维修检测记录
  | "policy";    // 服务手册与政策条款

export interface EvidenceItem {
  readonly id: string;
  readonly source: string;
  readonly content: string;
  readonly proves: string;
  readonly cannotProve: string;
  /** 资料目录分区；由来源推断或作者显式声明。 */
  readonly kind: EvidenceKind;
  /** 可选：指向通用素材组件（订单页/报告…）。 */
  readonly material?: MaterialRef;
  /** 可选：照片文件路径；缺省 = 文字占位。 */
  readonly image?: string;
}

export interface Outcome {
  readonly id: string;
  readonly name: string;
  /** 匹配条件（判定决策树叶子）。 */
  readonly match: string;
  readonly grade: Grade;
  readonly customerResult: string;
  readonly spend: readonly Money[];
  readonly penalties: readonly Money[];
  readonly impact: string;
  readonly reworkComplaintIncident: string;
  /** 只在本 case 声明集合内的离散风险事实键。 */
  readonly riskFacts: readonly string[];
  /** 只在既有 7 个集合内。 */
  readonly plotTags: readonly PlotTag[];
  readonly dayEndAlert: string;
  /** 必引证据 ID。 */
  readonly auditBasis: readonly string[];
  /** 只解释不补写事实。 */
  readonly auditNote: string;
}

/** 轻量小本本：一条自然语言经验 + 三个边界。无版本血缘、无手册映射、无 scope 分档。 */
export interface Lesson {
  readonly id: string;
  readonly sentence: string;
  /** 轻标签：问题类型 / 产品，用于命中套用。 */
  readonly appliesWhen: readonly string[];
  /** 自主处置金额上限。 */
  readonly autonomousCap: number;
  /** 触发请示老板的边界。 */
  readonly askOwnerWhen: readonly string[];
  /** 可直接冻结的业务动作；未声明时只展示，不参与自治。 */
  readonly action?: AftersalesAction;
  readonly title?: string;
  readonly problemKind?: "delivery" | "usability" | "quality" | "remedy" | "history_conflict";
  readonly requiredEvidence?: readonly string[];
  readonly manualClauseId?: string;
}

export interface CaseMeta {
  readonly category: "常规" | "风险型";
  readonly risk: readonly RiskDim[];
  /** 单档或区间。 */
  readonly stage: Stage | readonly [Stage, Stage];
  readonly difficulty: 1 | 2 | 3 | 4 | 5;
}

export interface CaseCard {
  readonly title: string;
  readonly customer: string;
  /** 客诉入口。 */
  readonly channel: string;
  readonly occurredAt: string;
  readonly publicSummary: string;
}

/**
 * 订单详情 —— 每个 case 的必填数据。通用"订单详情"组件读它渲染，
 * 所有订单类证据也共享同一形状。产品字段可与产品圣经交叉核对。
 */
export interface OrderDetail {
  readonly orderNo: string;
  /** 引用产品圣经，如 "x7-256g-standard-obsidian"。 */
  readonly productRef: string;
  readonly productName: string;
  readonly sku?: string;
  readonly color?: string;
  /** 盒贴或设备序列号。 */
  readonly serial?: string;
  /** 成交价；源材料未提供时显式为 null，不编造金额。 */
  readonly price: number | null;
  /** 套装内容说明，如"标准套装（含 65W 充电器、USB-C 数据线）"。 */
  readonly kit?: string;
  /** 购买渠道。 */
  readonly channel?: string;
  readonly orderedAt?: string;
  readonly signedAt?: string;
  readonly recipientMasked?: string;
  readonly payment?: string;
  /** 订单当前状态，如"已签收"。 */
  readonly status?: string;
}

/** 至少包含一笔订单；双订单或关联订单 case 继续向后追加。 */
export type CaseOrders = readonly [OrderDetail, ...OrderDetail[]];

export interface CaseSla {
  readonly firstResponse: string;
  readonly externalDeadline: string | null;
  readonly completion: string;
}

export interface CaseOpening {
  readonly customerSays: string;
  /** 玩家进入 case 时已揭示的证据 ID；后续由运行时在此基础上追加。 */
  readonly evidenceIds: readonly string[];
  readonly materials: readonly MaterialRef[];
}

/** 三 AI 可见字段白名单（强制隔离）。 */
export interface CaseProjections {
  readonly qianmian: { readonly visible: string; readonly hidden: string; readonly boundary: string };
  readonly oula: { readonly visible: string; readonly boundary: string };
  readonly hengjian: { readonly visibleAfterFreeze: string };
}

export interface CaseSettlement {
  /** 判定决策树（先文本，后可结构化）。 */
  readonly decisionTree: string;
  readonly redlines: readonly string[];
  /** O1..On，互斥穷尽。 */
  readonly outcomes: readonly Outcome[];
}

export interface CaseSpec {
  readonly id: string;
  readonly version: string;
  readonly meta: CaseMeta;
  readonly card: CaseCard;
  /** 每个 case 必填的一等结构化数据，也是订单详情 UI 的唯一事实源。 */
  readonly orders: CaseOrders;
  /** 作者真相：仅千面·衡鉴可见。 */
  readonly truth: string;
  readonly timeline: readonly { readonly time: string; readonly event: string }[];
  readonly sla: CaseSla;
  readonly opening: CaseOpening;
  readonly evidence: readonly EvidenceItem[];
  /**
   * 本案允许冻结的业务动作。这里只声明工具能力，不声明正确答案；
   * 唯一结果仍由 settlement.decisionTree + 衡鉴决定。
   */
  readonly operations: readonly AftersalesAction[];
  readonly projections: CaseProjections;
  readonly settlement: CaseSettlement;
  readonly lessons?: readonly Lesson[];
}
