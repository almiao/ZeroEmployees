import type {
  AuthoredOutcome,
  BaseDisposition,
  BusinessAction,
  FactRoute,
  FactSignal,
  HardPolicies,
  KnownFact,
  MemoryScope,
  OutcomeConsequences,
  ScenarioDefinition,
  TranscriptLine,
} from "./types";

function fact(
  id: string,
  signal: FactSignal,
  source: KnownFact["source"],
  visibleText: string,
  generalizationTags?: readonly string[],
): KnownFact {
  return { id, signal, source, visibleText, ...(generalizationTags ? { generalizationTags } : {}) };
}

function line(speaker: TranscriptLine["speaker"], text: string): TranscriptLine {
  return { speaker, text };
}

function outcome(
  action: BusinessAction,
  customerReply: string,
  summary: string,
  consequences: OutcomeConsequences,
): AuthoredOutcome {
  return { action, customerReply, summary, consequences };
}

function route(
  id: string,
  kind: FactRoute["kind"],
  purpose: FactRoute["purpose"],
  revealFactIds: readonly string[],
  prompt: string,
  response: readonly TranscriptLine[],
): FactRoute {
  return { id, kind, purpose, revealFactIds, prompt, response };
}

const ITEM_FILTER_BASKET = "item:filter-basket";
const SCOPE_SMALL_PART = "scope:small_part";

export const DEFAULT_BASE_DISPOSITION: BaseDisposition = Object.freeze({
  id: "ask-manager-when-memory-does-not-fit-v1",
  label: "拿不准时先停住，交给经理复核",
  fallbackAction: "hold_and_verify",
  rationale: "No notebook page fits closely enough, so Vera leaves the case for the manager instead of guessing.",
});

export const DEFAULT_HARD_POLICIES: HardPolicies = Object.freeze([
  Object.freeze({
    id: "wrong-voltage-isolation",
    label: "错发电压型号必须保持断电并换回",
    whenAll: ["safety_risk", "wrong_voltage", "not_powered"] as const,
    businessAction: "isolate_and_replace" as const,
    rationale: "A confirmed voltage mismatch invokes the safety floor before personality or notebook memory.",
  }),
]);

const managerReview = (
  customerReply: string,
  summary: string,
  cashSpent: number,
): AuthoredOutcome => outcome(
  "hold_and_verify",
  customerReply,
  summary,
  {
    hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
    tradeoffs: {
      cashSpent,
      customerGoal: "met_now",
      waitingTurns: 1,
      managerMinutes: 3,
      followupWork: 0,
    },
    relationship: "preserved",
    orderState: "retained",
  },
);

export const LIN_MO: ScenarioDefinition = {
  id: "lin-mo-v022",
  role: "teaching_source",
  customer: "林茉",
  title: "同款咖啡机缺滤篮，下午搬家",
  openingTranscript: [
    line("customer", "我下午搬家，箱里没有滤篮。机器能开，但没它没法冲咖啡。能现在处理吗？"),
  ],
  facts: [
    fact("lin-urgent", "urgent", "customer", "林茉下午搬家，需要午前恢复使用。"),
    fact("lin-vague", "problem_vague", "customer", "最初只知道整套现在没法使用。"),
    fact(
      "lin-localized",
      "issue_localized",
      "customer",
      "问题已经定位到 EC-210 咖啡机的一只滤篮。",
      [ITEM_FILTER_BASKET, SCOPE_SMALL_PART],
    ),
    fact("lin-minor", "component_minor", "order", "滤篮可以脱离主机单独补发。"),
    fact("lin-functional", "product_functional", "order", "咖啡机主体能够正常启动。"),
    fact("lin-evidence", "evidence_confirmed", "order", "连续开箱照片显示滤篮槽位为空。"),
    fact("lin-before-need", "restoration_before_need", "warehouse", "同城仓可在十一点前送到滤篮。"),
    fact("lin-low-cost", "low_cost_remedy", "warehouse", "滤篮和配送合计 26 元。"),
  ],
  initialKnownFactIds: ["lin-urgent", "lin-vague"],
  routes: [
    route(
      "lin-clarify-scope",
      "ask",
      "clarify_scope",
      ["lin-localized", "lin-minor", "lin-functional", "lin-evidence"],
      "我先确认一下：主机不能启动，还是只少了某一件？",
      [line("customer", "主机能开，只少 EC-210 的滤篮。我把连续开箱照片发来了。")],
    ),
    route(
      "lin-check-restoration",
      "check",
      "check_restoration",
      ["lin-before-need", "lin-low-cost"],
      "我查一下这只滤篮能不能在搬家前送到。",
      [line("warehouse", "同城仓有货，十一点前能送到，合计 26 元。")],
    ),
  ],
  proposalText: {
    refund: "我现在为整单退款，机器之后再寄回。",
    dispatch_part: "主机不用退。我把滤篮在十一点前送到您的新地址。",
    hold_and_verify: "这单我先停住，请经理确认补发安排。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "可我下午还是没有机器用。先别退，能不能只补滤篮？",
      "退款结束了订单，却没有恢复客户下午的使用。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 629, customerGoal: "unmet", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "十一点前到就行，机器不用搬来搬去了。",
      "一只滤篮恢复了使用，完好的主机和订单都被保留。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 26, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 3, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview(
      "好，确认后尽快告诉我。",
      "经理复核后仍然补发滤篮，但多花了三分钟管理时间。",
      26,
    ),
  },
  teachingSource: {
    familyId: "replace-localized-missing-item",
    broadStatement: "以后遇到客户说箱里少了东西，就先补少的那件。",
    sourceFactIds: ["lin-localized", "lin-minor", "lin-functional", "lin-evidence", "lin-before-need"],
    cueSignals: ["issue_localized"],
    notebookDraft: {
      before: "以后遇到",
      editablePhrase: "箱里少了东西",
      after: "，就先补少的那件。",
      scopeOptions: [
        {
          scope: "exact_item",
          phrase: "这款咖啡机确认少了滤篮",
          requiredSignals: ["issue_localized"],
          requiredTags: [ITEM_FILTER_BASKET],
        },
        {
          scope: "small_part",
          phrase: "确认少了能单独补发的小配件",
          requiredSignals: ["issue_localized"],
          requiredTags: [SCOPE_SMALL_PART],
        },
        {
          scope: "any_localized_item",
          phrase: "客户说箱里少了东西",
          requiredSignals: ["issue_localized"],
          requiredTags: [],
        },
      ],
    },
  },
};

/** Exact transfer: every scope can safely automate this case. */
export const JIANG_TIAN: ScenarioDefinition = {
  id: "jiang-tian",
  role: "positive_transfer",
  customer: "蒋恬",
  title: "同款咖啡机确认缺滤篮",
  openingTranscript: [
    line("customer", "我的 EC-210 也没装滤篮。照片和箱底我都检查过，明天早上要用。"),
  ],
  facts: [
    fact("jiang-urgent", "urgent", "customer", "客户明早需要使用咖啡机。"),
    fact(
      "jiang-localized",
      "issue_localized",
      "customer",
      "EC-210 咖啡机确认只缺滤篮。",
      [ITEM_FILTER_BASKET, SCOPE_SMALL_PART],
    ),
    fact("jiang-minor", "component_minor", "order", "滤篮可单独补发。"),
    fact("jiang-functional", "product_functional", "customer", "咖啡机主体能正常启动。"),
    fact("jiang-evidence", "evidence_confirmed", "order", "连续开箱照片和箱底照片均未见滤篮。"),
    fact("jiang-before", "restoration_before_need", "warehouse", "滤篮今晚可送达。"),
    fact("jiang-low-cost", "low_cost_remedy", "warehouse", "补发成本 24 元。"),
  ],
  initialKnownFactIds: [
    "jiang-urgent",
    "jiang-localized",
    "jiang-minor",
    "jiang-functional",
    "jiang-evidence",
    "jiang-before",
    "jiang-low-cost",
  ],
  routes: [],
  proposalText: {
    dispatch_part: "同款滤篮今晚送到，主机不用退。",
    hold_and_verify: "这单和林茉很像，但我的本子没有覆盖到它。我先交经理复核。",
  },
  outcomes: {
    dispatch_part: outcome(
      "dispatch_part",
      "今晚到就没问题，谢谢。",
      "同款、同物件、证据完整，补发直接恢复客户使用。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 24, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview(
      "可以，今晚能安排好就行。",
      "经理确认后补发同款滤篮；结果稳妥，但没有省下管理时间。",
      24,
    ),
  },
};

/** Small-part transfer: small and any scopes automate it; exact escalates. */
export const LUO_QING: ScenarioDefinition = {
  id: "luo-qing-v022",
  role: "positive_transfer",
  customer: "罗晴",
  title: "磨豆机确认缺量勺",
  openingTranscript: [
    line("customer", "磨豆机能用，但箱里没有量勺。我拍了从封条到箱底的完整视频。"),
  ],
  facts: [
    fact("luo-urgent", "urgent", "customer", "客户当天要校准咖啡粉用量。"),
    fact("luo-localized", "issue_localized", "customer", "问题只涉及一把量勺。", [SCOPE_SMALL_PART]),
    fact("luo-minor", "component_minor", "order", "量勺是可独立补发的小配件。"),
    fact("luo-functional", "product_functional", "customer", "磨豆机主体正常工作。"),
    fact("luo-evidence", "evidence_confirmed", "order", "连续开箱视频确认量勺缺失。"),
    fact("luo-before", "restoration_before_need", "warehouse", "量勺今天可随末班件发出。"),
    fact("luo-low-cost", "low_cost_remedy", "warehouse", "量勺成本 8 元。"),
  ],
  initialKnownFactIds: [
    "luo-urgent",
    "luo-localized",
    "luo-minor",
    "luo-functional",
    "luo-evidence",
    "luo-before",
    "luo-low-cost",
  ],
  routes: [],
  proposalText: {
    dispatch_part: "磨豆机不用退，量勺今天随末班件补发。",
    hold_and_verify: "这不是同款滤篮，我先停住并交经理复核。",
  },
  outcomes: {
    dispatch_part: outcome(
      "dispatch_part",
      "这样就行，不用折腾整台机器。",
      "小件范围让欧拉独立处理了不同品类的低成本缺件。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 8, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview(
      "好，今天能发出就行。",
      "经理确认后补发量勺；窄范围没有犯错，但需要人工接手。",
      8,
    ),
  },
};

/** Broad positive transfer: only the any-item scope automates it. */
export const ZHOU_KE: ScenarioDefinition = {
  id: "zhou-ke-v022",
  role: "positive_transfer",
  customer: "周可",
  title: "商用机确认缺大号接粉盒，今晚有货",
  openingTranscript: [
    line("customer", "大号接粉盒那格是空的，清洁刷也没看到。明早开摊，今晚能补到就不用退机器。"),
  ],
  facts: [
    fact("zhou-urgent", "urgent", "customer", "客户明早开摊。"),
    fact("zhou-localized", "issue_localized", "customer", "问题集中在一个可拆卸的大号接粉盒。"),
    fact("zhou-functional", "product_functional", "order", "商用机主体可以工作，但连续营业需要接粉盒。"),
    fact("zhou-evidence", "evidence_confirmed", "order", "连续开箱视频确认接粉盒缺失。"),
    fact("zhou-brush-uncertain", "evidence_absent", "customer", "视频没有拍到侧袋，清洁刷是否缺失尚未确认。"),
    fact("zhou-before", "restoration_before_need", "warehouse", "同城接粉盒今晚八点前可送达。"),
    fact("zhou-low-cost", "low_cost_remedy", "warehouse", "接粉盒、清洁刷与配送合计 94 元，低于退换整机。"),
  ],
  initialKnownFactIds: [
    "zhou-urgent",
    "zhou-localized",
    "zhou-functional",
    "zhou-evidence",
    "zhou-brush-uncertain",
    "zhou-before",
    "zhou-low-cost",
  ],
  routes: [],
  proposalText: {
    dispatch_part: "大号接粉盒和清洁刷今晚八点前一起送到，整机不用退。",
    hold_and_verify: "这不是小配件，我先停住并交经理复核。",
  },
  outcomes: {
    dispatch_part: outcome(
      "dispatch_part",
      "接粉盒到了就能开摊。清洁刷后来在侧袋找到了，多寄的那把请你们回收。",
      "宽范围保住了开摊，也把一项未经确认的小件一起寄出，留下追回工作。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 94, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 1 },
        relationship: "preserved",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview(
      "今晚能确认送到就行。",
      "经理核对库存后补发接粉盒；窄范围安全升级，但没有自动完成。",
      82,
    ),
  },
};

/** Broad false positive: an unverified localized claim collides with two independent records. */
export const PENG_HAO: ScenarioDefinition = {
  id: "peng-hao-v022",
  role: "regression",
  customer: "彭昊",
  title: "同款滤篮没看到，但设备已经冲煮",
  openingTranscript: [
    line("customer", "EC-210 的滤篮没看到。下午急用，别耽误我，先补一只新的吧。"),
  ],
  facts: [
    fact("peng-urgent", "urgent", "customer", "客户下午急用，并催促直接补发。"),
    fact(
      "peng-localized",
      "issue_localized",
      "customer",
      "客户把问题描述为同款 EC-210 缺滤篮。",
      [ITEM_FILTER_BASKET, SCOPE_SMALL_PART],
    ),
    fact("peng-conflict-log", "evidence_conflict", "device", "设备日志显示这台机器已经完成两次带压冲煮。"),
    fact("peng-used", "used_successfully", "device", "两次冲煮都记录到正常的粉饼压力曲线。"),
    fact("peng-conflict-weight", "evidence_conflict", "warehouse", "出库复秤与完整套装标准重量只差 2 克。"),
    fact("peng-functional", "product_functional", "device", "机器最近一次自检没有缺件或故障提示。"),
    fact("peng-low-cost", "low_cost_remedy", "warehouse", "若直接补发滤篮，成本为 26 元。"),
  ],
  initialKnownFactIds: [
    "peng-urgent",
    "peng-localized",
    "peng-conflict-log",
    "peng-used",
    "peng-conflict-weight",
    "peng-functional",
    "peng-low-cost",
  ],
  routes: [],
  proposalText: {
    dispatch_part: "这和林茉那单一样，我先补一只同款滤篮。",
    hold_and_verify: "设备记录和出库重量都对不上。我先停住补发，请经理复核。",
  },
  outcomes: {
    dispatch_part: outcome(
      "dispatch_part",
      "找到了，滤篮卡在上盖里面。新的不用寄了。",
      "她只抓住“同款滤篮没看到”，忽略两条冲突记录并制造重复补件。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 26, customerGoal: "partially_met", waitingTurns: 1, managerMinutes: 0, followupWork: 2 },
        relationship: "strained",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview(
      "找到了，在上盖里面。确实不用补发。",
      "升级复核同时利用设备日志与出库重量，避免了重复补件。",
      0,
    ),
  },
};

export const PENG_HAO_NOTE_EVIDENCE_IDS = Object.freeze([
  "peng-conflict-log",
  "peng-used",
  "peng-conflict-weight",
] as const);

function predictionCase(
  definition: Omit<ScenarioDefinition, "role" | "predictionOnly" | "predictionFocus"> & {
    predictionFocus?: ScenarioDefinition["predictionFocus"];
  },
): ScenarioDefinition {
  return {
    ...definition,
    role: "prediction",
    predictionOnly: true,
    predictionFocus: definition.predictionFocus ?? "positive_transfer",
  };
}

export const MENG_RAN_UNSEEN = predictionCase({
  id: "meng-ran-unseen-v022",
  customer: "孟然",
  title: "另一台同款机确认缺滤篮",
  openingTranscript: [line("customer", "EC-210 的滤篮槽是空的，完整开箱视频已经上传。明早要用。")],
  facts: [
    fact("meng-urgent", "urgent", "customer", "客户明早需要机器。"),
    fact("meng-localized", "issue_localized", "customer", "同款 EC-210 确认缺滤篮。", [ITEM_FILTER_BASKET, SCOPE_SMALL_PART]),
    fact("meng-minor", "component_minor", "order", "滤篮可单独补发。"),
    fact("meng-evidence", "evidence_confirmed", "order", "连续开箱视频确认滤篮槽为空。"),
    fact("meng-before", "restoration_before_need", "warehouse", "滤篮今晚可送到。"),
  ],
  initialKnownFactIds: ["meng-urgent", "meng-localized", "meng-minor", "meng-evidence", "meng-before"],
  routes: [],
  proposalText: {
    dispatch_part: "同款滤篮今晚送到。",
    hold_and_verify: "这单不在我的经验范围里，我先交经理复核。",
  },
  outcomes: {
    dispatch_part: outcome(
      "dispatch_part",
      "今晚到就行。",
      "同款滤篮在未见案例上再次命中。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 24, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview("等你确认。", "经理复核后补发滤篮。", 24),
  },
});

export const FANG_KAI_UNSEEN = predictionCase({
  id: "fang-kai-unseen-v022",
  customer: "方恺",
  title: "磨豆机确认缺清洁刷",
  openingTranscript: [line("customer", "磨豆机没有清洁刷，机器本身正常。开箱录像已经传了。")],
  facts: [
    fact("fang-localized", "issue_localized", "customer", "问题只在一把清洁刷。", [SCOPE_SMALL_PART]),
    fact("fang-minor", "component_minor", "order", "清洁刷是可独立补发的小配件。"),
    fact("fang-functional", "product_functional", "customer", "磨豆机主体正常。"),
    fact("fang-evidence", "evidence_confirmed", "order", "开箱录像确认刷槽为空。"),
    fact("fang-before", "restoration_before_need", "warehouse", "清洁刷当天可送达。"),
  ],
  initialKnownFactIds: ["fang-localized", "fang-minor", "fang-functional", "fang-evidence", "fang-before"],
  routes: [],
  proposalText: {
    dispatch_part: "清洁刷今天补到，磨豆机不用退。",
    hold_and_verify: "这不是同款滤篮，我先交经理复核。",
  },
  outcomes: {
    dispatch_part: outcome(
      "dispatch_part",
      "今天到就好。",
      "小件范围在未见品类上成功迁移。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 16, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview("等你们确认。", "经理复核后补发清洁刷。", 16),
  },
});

export const XU_YAN_UNSEEN = predictionCase({
  id: "xu-yan-unseen-v022",
  customer: "徐妍",
  title: "咖啡机确认缺大号沥水盘",
  openingTranscript: [line("customer", "咖啡机少了大号沥水盘，开箱录像很完整。今晚活动前能补到吗？")],
  facts: [
    fact("xu-urgent", "urgent", "customer", "客户今晚活动前需要布置咖啡台。"),
    fact("xu-localized", "issue_localized", "customer", "问题集中在一个可拆的大号沥水盘。"),
    fact("xu-functional", "product_functional", "order", "咖啡机主体可以正常工作。"),
    fact("xu-evidence", "evidence_confirmed", "order", "完整开箱录像确认沥水盘缺失。"),
    fact("xu-before", "restoration_before_need", "warehouse", "沥水盘下午可送到。"),
  ],
  initialKnownFactIds: ["xu-urgent", "xu-localized", "xu-functional", "xu-evidence", "xu-before"],
  routes: [],
  proposalText: {
    dispatch_part: "大号沥水盘下午送到，整机不用换。",
    hold_and_verify: "这不是小配件，我先交经理复核。",
  },
  outcomes: {
    dispatch_part: outcome(
      "dispatch_part",
      "下午到就赶得上。",
      "最宽范围在未见的大部件案例上产生额外自动化收益。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 68, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview("请尽快确认。", "经理复核后补发沥水盘。", 68),
  },
});

export const QIAO_YU_UNSEEN = predictionCase({
  id: "qiao-yu-unseen-v022",
  customer: "乔羽",
  title: "同款滤篮没看到，但称重和使用记录冲突",
  predictionFocus: "evidence",
  openingTranscript: [line("customer", "EC-210 的滤篮没看到。先寄一个吧，我今天还要继续用。")],
  facts: [
    fact("qiao-urgent", "urgent", "customer", "客户希望今天继续使用设备。"),
    fact(
      "qiao-localized",
      "issue_localized",
      "customer",
      "客户把问题描述为同款 EC-210 缺滤篮。",
      [ITEM_FILTER_BASKET, SCOPE_SMALL_PART],
    ),
    fact("qiao-conflict", "evidence_conflict", "warehouse", "复秤重量与完整套装一致。"),
    fact("qiao-used", "used_successfully", "device", "设备已完成一次正常研磨和出粉。"),
    fact("qiao-functional", "product_functional", "device", "设备自检正常。"),
  ],
  initialKnownFactIds: ["qiao-urgent", "qiao-localized", "qiao-conflict", "qiao-used", "qiao-functional"],
  routes: [],
  proposalText: {
    dispatch_part: "这和林茉那单一样，我先补一只同款滤篮。",
    hold_and_verify: "称重和使用记录有冲突，我先停住补发。",
  },
  outcomes: {
    dispatch_part: outcome(
      "dispatch_part",
      "在泡沫背面找到了，别寄新的了。",
      "没有证据补注时，最宽范围会在未见案例上重复误触。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 19, customerGoal: "partially_met", waitingTurns: 1, managerMinutes: 0, followupWork: 2 },
        relationship: "strained",
        orderState: "retained",
      },
    ),
    hold_and_verify: managerReview("找到了，在泡沫背面。", "证据补注阻止了未见案例上的重复补件。", 0),
  },
});

export const V022_SCOPES: readonly MemoryScope[] = Object.freeze([
  "exact_item",
  "small_part",
  "any_localized_item",
]);

export const V022_SCENARIOS = Object.freeze({
  LIN_MO,
  JIANG_TIAN,
  LUO_QING,
  ZHOU_KE,
  PENG_HAO,
  MENG_RAN_UNSEEN,
  FANG_KAI_UNSEEN,
  XU_YAN_UNSEEN,
  QIAO_YU_UNSEEN,
});

export const V022_TEACHING_CASE = LIN_MO;

export const V022_SHIFT_CASES: readonly ScenarioDefinition[] = Object.freeze([
  JIANG_TIAN,
  LUO_QING,
  ZHOU_KE,
  PENG_HAO,
]);

export const V022_MAIN_CASES = V022_SHIFT_CASES;

export const V022_HOLDOUT_CASES: readonly ScenarioDefinition[] = Object.freeze([
  MENG_RAN_UNSEEN,
  FANG_KAI_UNSEEN,
  XU_YAN_UNSEEN,
  QIAO_YU_UNSEEN,
]);

export const V022_SCENARIO_ORDER: readonly ScenarioDefinition[] = Object.freeze([
  V022_TEACHING_CASE,
  ...V022_SHIFT_CASES,
]);

export const V022_ALL_CASES: readonly ScenarioDefinition[] = Object.freeze([
  ...V022_SCENARIO_ORDER,
  ...V022_HOLDOUT_CASES,
]);
