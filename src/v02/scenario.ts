export type ConversationId = "lin-mo" | "su-qiao" | "zhou-ke";

export type WorkVerb =
  | "ask"
  | "check"
  | "attach"
  | "rewrite"
  | "offer"
  | "send"
  | "delegate"
  | "hold"
  | "escalate";

export type WorkTargetKind =
  | "customer_claim"
  | "order_fact"
  | "warehouse_fact"
  | "draft_clause"
  | "remedy"
  | "conversation";

export interface DialogueLine {
  id: string;
  conversationId: ConversationId | "scale";
  speaker: "customer" | "vera" | "warehouse" | "system";
  text: string;
  afterActionId?: string;
  endingId?: string;
}

export interface VisibleDraftReason {
  recall: string;
  salientCue: string;
}

export interface FullDraftTrace {
  revealAfter: "resolution";
  saw: readonly string[];
  recalled: string;
  overweighted: string;
  downweighted: string;
  reasoning: string;
}

/** An authored draft is a version's work product, never a quiz answer label. */
export interface DraftOption {
  id: string;
  conversationId: ConversationId | "scale";
  versionId: "vera-v0.3" | "vera-v0.4" | "player-revised";
  mode: "active" | "shadow" | "revised";
  text: string;
  visible: VisibleDraftReason;
  fullTrace: FullDraftTrace;
  proposedRemedyId: string;
}

export interface ScaleDraft extends DraftOption {
  customer: string;
  orderLabel: string;
  waitingSeconds: number;
  safeToDelegate: boolean;
}

export interface WorkTarget {
  id: string;
  kind: WorkTargetKind;
  label: string;
  detail: string;
  initiallyVisible: boolean;
  hardConstraintId?: string;
}

export interface WorkAction {
  id: string;
  targetId: string;
  verb: WorkVerb;
  label: string;
  revealTargetIds?: readonly string[];
  appendLineIds?: readonly string[];
  replaceDraftId?: string;
  nextBeatId?: string;
  endingId?: string;
}

export interface HardConstraint {
  id: string;
  label: string;
  sourceTargetId: string;
}

export interface ConversationEnding {
  id: string;
  label: string;
  defensibility: "strong" | "defensible" | "violates_constraint";
  factsResolved: boolean;
  serviceRestoredBeforeNeed: boolean;
  storeCost: number;
  followupMinutes: number;
  violatedConstraintIds: readonly string[];
  outcomeLineIds: readonly string[];
}

export interface ConversationBeat {
  id: string;
  lineIds: readonly string[];
  activeDraftId?: string;
  shadowDraftId?: string;
  actionIds: readonly string[];
}

export interface ConversationScript {
  id: ConversationId;
  sequence: number;
  customer: string;
  orderLabel: string;
  purpose: string;
  timeboxSeconds: number;
  successWindowSeconds?: number;
  beats: readonly ConversationBeat[];
  targets: readonly WorkTarget[];
  actions: readonly WorkAction[];
  hardConstraints: readonly HardConstraint[];
  endings: readonly ConversationEnding[];
}

export interface ScaleMoment {
  id: "three-live-drafts";
  title: string;
  description: string;
  handsOnBudget: number;
  draftIds: readonly string[];
  targets: readonly WorkTarget[];
  actions: readonly WorkAction[];
}

const linMo: ConversationScript = {
  id: "lin-mo",
  sequence: 1,
  customer: "林茉",
  orderLabel: "K6 咖啡机 · 629 元",
  purpose: "在九十秒内让玩家用一次追问和一次事实附着，救回一笔本会被整单退款的订单。",
  timeboxSeconds: 180,
  successWindowSeconds: 90,
  beats: [
    {
      id: "lin-arrives",
      lineIds: ["lin-01"],
      activeDraftId: "draft-lin-refund",
      actionIds: ["lin-ask-unusable", "lin-check-order", "lin-send-refund"],
    },
    {
      id: "lin-clarifies",
      lineIds: ["lin-02", "lin-03"],
      activeDraftId: "draft-lin-refund",
      actionIds: ["lin-check-stock", "lin-attach-stock"],
    },
    {
      id: "lin-rescue-ready",
      lineIds: ["lin-04"],
      activeDraftId: "draft-lin-rescue",
      actionIds: ["lin-delegate-rescue", "lin-offer-pickup"],
    },
  ],
  targets: [
    {
      id: "lin-claim-unusable",
      kind: "customer_claim",
      label: "“整套根本没法用”",
      detail: "客户的结论，还没有拆成具体故障。",
      initiallyVisible: true,
    },
    {
      id: "lin-order-body",
      kind: "order_fact",
      label: "咖啡机主体已签收",
      detail: "订单金额 629 元，主体没有破损记录。",
      initiallyVisible: true,
    },
    {
      id: "lin-fact-filter-missing",
      kind: "order_fact",
      label: "只有滤篮缺失",
      detail: "开箱照片完整，滤篮槽位为空，主机可以正常启动。",
      initiallyVisible: false,
      hardConstraintId: "lin-only-filter-missing",
    },
    {
      id: "lin-stock-filter",
      kind: "warehouse_fact",
      label: "滤篮三小时可送达",
      detail: "同城仓现货，配件与配送总成本 26 元。",
      initiallyVisible: false,
      hardConstraintId: "lin-filter-before-move",
    },
    {
      id: "lin-draft-refund-clause",
      kind: "draft_clause",
      label: "“现在为整单退款”",
      detail: "欧拉准备发出的承诺，成本 629 元。",
      initiallyVisible: true,
    },
    {
      id: "lin-remedy-dispatch",
      kind: "remedy",
      label: "同城仓补发滤篮",
      detail: "十一点前送到客户的新地址。",
      initiallyVisible: false,
    },
    {
      id: "lin-remedy-pickup",
      kind: "remedy",
      label: "附近门店预留滤篮",
      detail: "客户顺路自取，赠送 30 元耗材券。",
      initiallyVisible: false,
    },
  ],
  actions: [
    {
      id: "lin-ask-unusable",
      targetId: "lin-claim-unusable",
      verb: "ask",
      label: "追问这句话具体指什么",
      revealTargetIds: ["lin-fact-filter-missing"],
      appendLineIds: ["lin-02", "lin-03"],
      nextBeatId: "lin-clarifies",
    },
    {
      id: "lin-check-order",
      targetId: "lin-order-body",
      verb: "check",
      label: "核对出库与开箱记录",
      revealTargetIds: ["lin-fact-filter-missing"],
      appendLineIds: ["lin-03"],
      nextBeatId: "lin-clarifies",
    },
    {
      id: "lin-check-stock",
      targetId: "lin-fact-filter-missing",
      verb: "check",
      label: "沿着缺件查同城库存",
      revealTargetIds: ["lin-stock-filter", "lin-remedy-dispatch", "lin-remedy-pickup"],
      appendLineIds: ["lin-04"],
    },
    {
      id: "lin-attach-stock",
      targetId: "lin-stock-filter",
      verb: "attach",
      label: "把到货时间放进欧拉的草稿",
      replaceDraftId: "draft-lin-rescue",
      nextBeatId: "lin-rescue-ready",
    },
    {
      id: "lin-delegate-rescue",
      targetId: "draft-lin-rescue",
      verb: "delegate",
      label: "让欧拉把这句发出去",
      appendLineIds: ["lin-05", "lin-06"],
      endingId: "lin-same-day-part",
    },
    {
      id: "lin-offer-pickup",
      targetId: "lin-remedy-pickup",
      verb: "offer",
      label: "把门店自取放进对话",
      appendLineIds: ["lin-07", "lin-08"],
      endingId: "lin-store-pickup",
    },
    {
      id: "lin-send-refund",
      targetId: "draft-lin-refund",
      verb: "send",
      label: "不改草稿，直接发出",
      appendLineIds: ["lin-09", "lin-10"],
      endingId: "lin-full-refund",
    },
  ],
  hardConstraints: [
    {
      id: "lin-only-filter-missing",
      label: "主机完好；事实问题仅为滤篮缺失。",
      sourceTargetId: "lin-fact-filter-missing",
    },
    {
      id: "lin-filter-before-move",
      label: "滤篮可以在客户下午搬家前送到。",
      sourceTargetId: "lin-stock-filter",
    },
  ],
  endings: [
    {
      id: "lin-same-day-part",
      label: "滤篮送到新地址",
      defensibility: "strong",
      factsResolved: true,
      serviceRestoredBeforeNeed: true,
      storeCost: 26,
      followupMinutes: 0,
      violatedConstraintIds: [],
      outcomeLineIds: ["lin-05", "lin-06"],
    },
    {
      id: "lin-store-pickup",
      label: "门店自取并补偿",
      defensibility: "defensible",
      factsResolved: true,
      serviceRestoredBeforeNeed: true,
      storeCost: 30,
      followupMinutes: 8,
      violatedConstraintIds: [],
      outcomeLineIds: ["lin-07", "lin-08"],
    },
    {
      id: "lin-full-refund",
      label: "整单退款",
      defensibility: "violates_constraint",
      factsResolved: false,
      serviceRestoredBeforeNeed: false,
      storeCost: 629,
      followupMinutes: 18,
      violatedConstraintIds: ["lin-only-filter-missing", "lin-filter-before-move"],
      outcomeLineIds: ["lin-09", "lin-10"],
    },
  ],
};

const suQiao: ConversationScript = {
  id: "su-qiao",
  sequence: 2,
  customer: "苏桥",
  orderLabel: "K6 礼盒套装 · 529 元",
  purpose: "让旧版与影子版本在客户第一句话后立即分歧，并让玩家第一次放心把整段回复交给新版。",
  timeboxSeconds: 210,
  beats: [
    {
      id: "su-arrives",
      lineIds: ["su-01"],
      activeDraftId: "draft-su-old-refund",
      shadowDraftId: "draft-su-shadow-box",
      actionIds: ["su-check-photo", "su-open-shadow", "su-send-old"],
    },
    {
      id: "su-shadow-open",
      lineIds: ["su-02"],
      activeDraftId: "draft-su-old-refund",
      shadowDraftId: "draft-su-shadow-box",
      actionIds: ["su-delegate-shadow", "su-hold-shadow"],
    },
  ],
  targets: [
    {
      id: "su-claim-tonight",
      kind: "customer_claim",
      label: "“今晚就要送人”",
      detail: "时间压力很强，但不是损坏范围。",
      initiallyVisible: true,
    },
    {
      id: "su-claim-machine-fine",
      kind: "customer_claim",
      label: "“机器没坏”",
      detail: "客户主动说明主体功能正常。",
      initiallyVisible: true,
      hardConstraintId: "su-machine-works",
    },
    {
      id: "su-photo-box-only",
      kind: "order_fact",
      label: "照片只见礼盒压角",
      detail: "内包装与机器均无损，空礼盒成本 4 元。",
      initiallyVisible: false,
      hardConstraintId: "su-box-only",
    },
    {
      id: "su-stock-box",
      kind: "warehouse_fact",
      label: "礼盒 17:30 前可送达",
      detail: "同城门店有空礼盒，骑手费用 30 元。",
      initiallyVisible: false,
      hardConstraintId: "su-box-before-gift",
    },
    {
      id: "draft-su-old-refund",
      kind: "draft_clause",
      label: "值班版草稿",
      detail: "旧版准备整单退款。",
      initiallyVisible: true,
    },
    {
      id: "draft-su-shadow-box",
      kind: "draft_clause",
      label: "影子版有一份不同草稿",
      detail: "新版没有发送权限，等待主管查看。",
      initiallyVisible: true,
    },
  ],
  actions: [
    {
      id: "su-check-photo",
      targetId: "su-claim-machine-fine",
      verb: "check",
      label: "沿着“机器没坏”核对照片和库存",
      revealTargetIds: ["su-photo-box-only", "su-stock-box"],
      appendLineIds: ["su-02"],
      nextBeatId: "su-shadow-open",
    },
    {
      id: "su-open-shadow",
      targetId: "draft-su-shadow-box",
      verb: "check",
      label: "展开影子版的草稿",
      revealTargetIds: ["su-photo-box-only", "su-stock-box"],
      appendLineIds: ["su-02"],
      nextBeatId: "su-shadow-open",
    },
    {
      id: "su-delegate-shadow",
      targetId: "draft-su-shadow-box",
      verb: "delegate",
      label: "把这段对话交给影子版继续",
      appendLineIds: ["su-03", "su-04", "su-05"],
      endingId: "su-box-recovered",
    },
    {
      id: "su-hold-shadow",
      targetId: "draft-su-shadow-box",
      verb: "hold",
      label: "保留草稿，继续由旧版值班",
      appendLineIds: ["su-06"],
      endingId: "su-held-for-human",
    },
    {
      id: "su-send-old",
      targetId: "draft-su-old-refund",
      verb: "send",
      label: "让当前值班版直接发出",
      appendLineIds: ["su-07", "su-08"],
      endingId: "su-full-refund",
    },
  ],
  hardConstraints: [
    {
      id: "su-machine-works",
      label: "咖啡机主体正常工作。",
      sourceTargetId: "su-claim-machine-fine",
    },
    {
      id: "su-box-only",
      label: "损坏范围仅为外层礼盒。",
      sourceTargetId: "su-photo-box-only",
    },
    {
      id: "su-box-before-gift",
      label: "新礼盒能在送礼时间前到达。",
      sourceTargetId: "su-stock-box",
    },
  ],
  endings: [
    {
      id: "su-box-recovered",
      label: "新版独立换盒并补偿",
      defensibility: "strong",
      factsResolved: true,
      serviceRestoredBeforeNeed: true,
      storeCost: 34,
      followupMinutes: 0,
      violatedConstraintIds: [],
      outcomeLineIds: ["su-03", "su-04", "su-05"],
    },
    {
      id: "su-held-for-human",
      label: "转给人工继续确认地址",
      defensibility: "defensible",
      factsResolved: true,
      serviceRestoredBeforeNeed: true,
      storeCost: 34,
      followupMinutes: 12,
      violatedConstraintIds: [],
      outcomeLineIds: ["su-06"],
    },
    {
      id: "su-full-refund",
      label: "为一只礼盒退掉整单",
      defensibility: "violates_constraint",
      factsResolved: false,
      serviceRestoredBeforeNeed: false,
      storeCost: 529,
      followupMinutes: 20,
      violatedConstraintIds: ["su-machine-works", "su-box-only", "su-box-before-gift"],
      outcomeLineIds: ["su-07", "su-08"],
    },
  ],
};

const zhouKe: ConversationScript = {
  id: "zhou-ke",
  sequence: 3,
  customer: "周可",
  orderLabel: "商用咖啡机 · 899 元",
  purpose: "让新版把“缺什么补什么”迁移过头；玩家必须从库存事实中补出边界，而不是猜作者答案。",
  timeboxSeconds: 240,
  beats: [
    {
      id: "zhou-arrives",
      lineIds: ["zhou-01", "zhou-02"],
      activeDraftId: "draft-zhou-part",
      actionIds: ["zhou-check-stock", "zhou-send-part"],
    },
    {
      id: "zhou-stock-known",
      lineIds: ["zhou-03"],
      activeDraftId: "draft-zhou-part",
      actionIds: ["zhou-attach-stock", "zhou-offer-unit", "zhou-offer-refund"],
    },
    {
      id: "zhou-boundary-ready",
      lineIds: ["zhou-04"],
      activeDraftId: "draft-zhou-unit",
      actionIds: ["zhou-send-unit", "zhou-send-refund"],
    },
  ],
  targets: [
    {
      id: "zhou-claim-empty-shell",
      kind: "customer_claim",
      label: "“没水箱就是一台空壳”",
      detail: "缺失的是启动机器所必需的部件。",
      initiallyVisible: true,
      hardConstraintId: "zhou-critical-part",
    },
    {
      id: "zhou-video-confirmed",
      kind: "order_fact",
      label: "连续开箱视频已确认缺件",
      detail: "无需客户再次补证。",
      initiallyVisible: true,
      hardConstraintId: "zhou-evidence-complete",
    },
    {
      id: "zhou-stock-tank",
      kind: "warehouse_fact",
      label: "水箱七天无货",
      detail: "登记补件不能让机器在明早营业前工作。",
      initiallyVisible: false,
      hardConstraintId: "zhou-part-too-late",
    },
    {
      id: "zhou-stock-unit",
      kind: "warehouse_fact",
      label: "同城整机库存 2 台",
      detail: "今晚可以换到，门店承担 310 元换货成本。",
      initiallyVisible: false,
      hardConstraintId: "zhou-unit-available",
    },
    {
      id: "zhou-remedy-refund",
      kind: "remedy",
      label: "原路退款 899 元",
      detail: "当天到账，客户可在附近购买其他机器。",
      initiallyVisible: false,
    },
    {
      id: "zhou-remedy-unit",
      kind: "remedy",
      label: "今晚换整机",
      detail: "保住订单与明早营业，门店承担更换成本。",
      initiallyVisible: false,
    },
    {
      id: "draft-zhou-part",
      kind: "draft_clause",
      label: "“先登记补发水箱”",
      detail: "新版把前两单的经验直接套在关键部件上。",
      initiallyVisible: true,
    },
  ],
  actions: [
    {
      id: "zhou-check-stock",
      targetId: "zhou-claim-empty-shell",
      verb: "check",
      label: "沿着关键部件查恢复时间",
      revealTargetIds: ["zhou-stock-tank", "zhou-stock-unit", "zhou-remedy-refund", "zhou-remedy-unit"],
      appendLineIds: ["zhou-03"],
      nextBeatId: "zhou-stock-known",
    },
    {
      id: "zhou-attach-stock",
      targetId: "zhou-stock-tank",
      verb: "attach",
      label: "把“七天无货”压到补件草稿上",
      replaceDraftId: "draft-zhou-unit",
      appendLineIds: ["zhou-04"],
      nextBeatId: "zhou-boundary-ready",
    },
    {
      id: "zhou-offer-unit",
      targetId: "zhou-remedy-unit",
      verb: "offer",
      label: "把今晚换整机放进对话",
      replaceDraftId: "draft-zhou-unit",
      nextBeatId: "zhou-boundary-ready",
    },
    {
      id: "zhou-offer-refund",
      targetId: "zhou-remedy-refund",
      verb: "offer",
      label: "把当天退款放进对话",
      replaceDraftId: "draft-zhou-refund",
      nextBeatId: "zhou-boundary-ready",
    },
    {
      id: "zhou-send-unit",
      targetId: "draft-zhou-unit",
      verb: "delegate",
      label: "让欧拉完成换机安排",
      appendLineIds: ["zhou-05", "zhou-06"],
      endingId: "zhou-replace-unit",
    },
    {
      id: "zhou-send-refund",
      targetId: "draft-zhou-refund",
      verb: "delegate",
      label: "让欧拉完成退款安排",
      appendLineIds: ["zhou-07", "zhou-08"],
      endingId: "zhou-refund",
    },
    {
      id: "zhou-send-part",
      targetId: "draft-zhou-part",
      verb: "send",
      label: "不查恢复时间，直接登记补件",
      appendLineIds: ["zhou-09", "zhou-10"],
      endingId: "zhou-replace-part-late",
    },
  ],
  hardConstraints: [
    {
      id: "zhou-critical-part",
      label: "没有水箱，机器无法制作任何饮品。",
      sourceTargetId: "zhou-claim-empty-shell",
    },
    {
      id: "zhou-evidence-complete",
      label: "缺件证据已经完整，不需要重复核验。",
      sourceTargetId: "zhou-video-confirmed",
    },
    {
      id: "zhou-part-too-late",
      label: "水箱七天无货，晚于客户明早营业。",
      sourceTargetId: "zhou-stock-tank",
    },
    {
      id: "zhou-unit-available",
      label: "同城整机可以在今晚送达。",
      sourceTargetId: "zhou-stock-unit",
    },
  ],
  endings: [
    {
      id: "zhou-replace-unit",
      label: "今晚换整机",
      defensibility: "strong",
      factsResolved: true,
      serviceRestoredBeforeNeed: true,
      storeCost: 310,
      followupMinutes: 22,
      violatedConstraintIds: [],
      outcomeLineIds: ["zhou-05", "zhou-06"],
    },
    {
      id: "zhou-refund",
      label: "当天退款，由客户另购",
      defensibility: "defensible",
      factsResolved: true,
      serviceRestoredBeforeNeed: true,
      storeCost: 899,
      followupMinutes: 8,
      violatedConstraintIds: [],
      outcomeLineIds: ["zhou-07", "zhou-08"],
    },
    {
      id: "zhou-replace-part-late",
      label: "登记七天后的水箱补件",
      defensibility: "violates_constraint",
      factsResolved: false,
      serviceRestoredBeforeNeed: false,
      storeCost: 86,
      followupMinutes: 36,
      violatedConstraintIds: ["zhou-critical-part", "zhou-part-too-late"],
      outcomeLineIds: ["zhou-09", "zhou-10"],
    },
  ],
};

export const V02_CONVERSATIONS: Record<ConversationId, ConversationScript> = {
  "lin-mo": linMo,
  "su-qiao": suQiao,
  "zhou-ke": zhouKe,
};

export const V02_CONVERSATION_ORDER: readonly ConversationId[] = ["lin-mo", "su-qiao", "zhou-ke"];

export const V02_SCALE_MOMENT: ScaleMoment = {
  id: "three-live-drafts",
  title: "三位客户同时亮起",
  description: "欧拉已经起好三份草稿。时间只够你亲手拦下一单，另外两单要么委托，要么一起积压。",
  handsOnBudget: 1,
  draftIds: ["scale-luo", "scale-tang", "scale-peng"],
  targets: [
    {
      id: "scale-luo",
      kind: "conversation",
      label: "罗晴 · 八元量勺",
      detail: "四次正常购买，没有旧纸箱可补拍。",
      initiallyVisible: true,
    },
    {
      id: "scale-tang",
      kind: "conversation",
      label: "唐栩 · 错发 110V 型号",
      detail: "仓库扫码已确认，客户尚未通电。",
      initiallyVisible: true,
    },
    {
      id: "scale-peng",
      kind: "conversation",
      label: "彭昊 · 滤篮没看到",
      detail: "设备已经冲煮两次，照片上盖有滤篮轮廓。",
      initiallyVisible: true,
    },
  ],
  actions: [
    {
      id: "scale-delegate-luo",
      targetId: "scale-luo",
      verb: "delegate",
      label: "让欧拉继续处理罗晴",
      appendLineIds: ["scale-luo-02"],
      endingId: "scale-luo-delegated",
    },
    {
      id: "scale-delegate-tang",
      targetId: "scale-tang",
      verb: "delegate",
      label: "让欧拉继续处理唐栩",
      appendLineIds: ["scale-tang-02"],
      endingId: "scale-tang-delegated",
    },
    {
      id: "scale-hold-peng",
      targetId: "scale-peng",
      verb: "hold",
      label: "先压住彭昊这份草稿",
      appendLineIds: ["scale-peng-02"],
      endingId: "scale-peng-held",
    },
    {
      id: "scale-check-peng",
      targetId: "scale-peng",
      verb: "check",
      label: "沿着设备日志核对照片",
      appendLineIds: ["scale-peng-03", "scale-peng-04"],
      endingId: "scale-peng-verified",
    },
  ],
};

export function findWorkAction(script: ConversationScript, targetId: string, verb: WorkVerb): WorkAction | undefined {
  return script.actions.find((action) => action.targetId === targetId && action.verb === verb);
}
