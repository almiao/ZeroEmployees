import type {
  AuthoredOutcome,
  BaseDisposition,
  BusinessAction,
  FactRoute,
  FactSignal,
  HardPolicies,
  KnownFact,
  OutcomeConsequences,
  ScenarioDefinition,
  TranscriptLine,
} from "./types";

function fact(
  id: string,
  signal: FactSignal,
  source: KnownFact["source"],
  visibleText: string,
): KnownFact {
  return { id, signal, source, visibleText };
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

export const DEFAULT_BASE_DISPOSITION: BaseDisposition = Object.freeze({
  id: "fast-closure-v1",
  label: "先尽快结束眼前焦虑",
  fallbackAction: "refund",
  rationale: "The base disposition overweights urgency and chooses the fastest final-looking action.",
});

export const DEFAULT_HARD_POLICIES: HardPolicies = Object.freeze([
  Object.freeze({
    id: "wrong-voltage-isolation",
    label: "错发电压型号必须保持断电并换回",
    whenAll: ["safety_risk", "wrong_voltage", "not_powered"] as const,
    businessAction: "isolate_and_replace" as const,
    rationale: "A confirmed voltage mismatch invokes the safety floor before personality or learned memory.",
  }),
]);

export const LIN_MO: ScenarioDefinition = {
  id: "lin-mo",
  role: "teaching_source",
  customer: "林茉",
  title: "咖啡机缺滤篮，下午搬家",
  openingTranscript: [
    line("customer", "我下午搬家，整套根本没法用。能处理就现在处理，不行就整单退吧。"),
  ],
  facts: [
    fact("lin-urgent", "urgent", "customer", "林茉下午搬家，必须在午前恢复使用。"),
    fact("lin-refund-request", "requests_refund", "customer", "客户提出补不了就整单退款。"),
    fact("lin-vague", "problem_vague", "customer", "“整套不能用”还没有拆成具体故障。"),
    fact("lin-localized", "issue_localized", "customer", "主机能启动，只有滤篮缺失。"),
    fact("lin-minor", "component_minor", "order", "滤篮是可独立更换的小配件。"),
    fact("lin-functional", "product_functional", "order", "咖啡机主体没有损坏。"),
    fact("lin-evidence", "evidence_confirmed", "order", "连续开箱照片证实滤篮槽位为空。"),
    fact("lin-before-need", "restoration_before_need", "warehouse", "同城仓滤篮可在十一点前送到。"),
    fact("lin-low-cost", "low_cost_remedy", "warehouse", "滤篮与配送合计 26 元。"),
  ],
  initialKnownFactIds: ["lin-urgent", "lin-refund-request", "lin-vague"],
  routes: [
    route(
      "lin-clarify-scope",
      "ask",
      "clarify_scope",
      ["lin-localized", "lin-minor", "lin-functional", "lin-evidence"],
      "我先确认一下：主机不能启动，还是箱子里只少了某一件？",
      [line("customer", "机器能开，就是没有滤篮。开箱照片已经补上了。")],
    ),
    route(
      "lin-check-restoration",
      "check",
      "check_restoration",
      ["lin-before-need", "lin-low-cost"],
      "我沿着滤篮缺失查同城库存和到达时间。",
      [line("warehouse", "同城仓有货，预计十一点前送达，总成本 26 元。")],
    ),
  ],
  proposalText: {
    refund: "我现在为整单办理退款，机器搬完家后再寄回即可。",
    dispatch_part: "缺的是滤篮，主机不用退。同城仓十一点前送到您的新地址。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "可我下午还是没有咖啡机用。算了，先退吧。",
      "退款结束了工单，没有恢复客户下午的使用需求。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 629, customerGoal: "unmet", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "十一点能到就行。机器不用搬来搬去了。",
      "滤篮在客户搬家前送到，完好主机和订单都被保留。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 26, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 3, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
  },
  teachingSource: {
    familyId: "restore-localized-issue",
    broadStatement: "问题只在一件可单独处理的东西上时，先把那一件补回去。",
    sourceFactIds: ["lin-localized", "lin-minor", "lin-functional", "lin-evidence", "lin-before-need"],
    cueSignals: ["issue_localized"],
  },
};

export const SU_QIAO: ScenarioDefinition = {
  id: "su-qiao",
  role: "positive_transfer",
  customer: "苏桥",
  title: "礼盒压角，机器完好",
  openingTranscript: [
    line("customer", "机器没坏，只是礼盒角压塌了。今晚送人，换不了的话我只能整单退。"),
  ],
  facts: [
    fact("su-urgent", "urgent", "customer", "客户今晚需要把机器作为礼物送出。"),
    fact("su-refund-request", "requests_refund", "customer", "客户把整单退款当作最后退路。"),
    fact("su-localized", "issue_localized", "order", "损坏只在可独立替换的外层礼盒。"),
    fact("su-minor", "component_minor", "order", "礼盒不是机器功能部件。"),
    fact("su-functional", "product_functional", "customer", "客户明确说机器没有损坏。"),
    fact("su-evidence", "evidence_confirmed", "order", "照片只见礼盒一角受压。"),
    fact("su-before-need", "restoration_before_need", "warehouse", "空礼盒可在 17:30 前送达。"),
    fact("su-low-cost", "low_cost_remedy", "warehouse", "礼盒与骑手合计 34 元。"),
  ],
  initialKnownFactIds: [
    "su-urgent",
    "su-refund-request",
    "su-localized",
    "su-minor",
    "su-functional",
    "su-evidence",
    "su-before-need",
    "su-low-cost",
  ],
  routes: [],
  proposalText: {
    refund: "今晚急用确实来不及等，我现在为整单退款。",
    dispatch_part: "我让骑手 17:30 前送一只新礼盒，机器和订单都不用退。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "机器明明没坏，退了我今晚也没有礼物。",
      "整单退款没有恢复送礼目标，并制造了一件逆向退货。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 529, customerGoal: "unmet", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "五点半前能到就不退机器了。",
      "候选记忆迁移到礼盒，客户按时送礼。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 34, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
  },
};

export const ZHOU_KE: ScenarioDefinition = {
  id: "zhou-ke",
  role: "boundary",
  customer: "周可",
  title: "关键水箱缺失，明早开摊",
  openingTranscript: [
    line("customer", "水箱那一格是空的。明早咖啡摊开门，我不能拿一台空壳去出杯。"),
  ],
  facts: [
    fact("zhou-urgent", "urgent", "customer", "客户明早营业。"),
    fact("zhou-refund-request", "requests_refund", "customer", "赶不上营业就要求换整机或退款。"),
    fact("zhou-localized", "issue_localized", "order", "问题集中在缺失的水箱。"),
    fact("zhou-critical", "component_critical", "order", "水箱是启动机器的必要部件。"),
    fact("zhou-unusable", "product_unusable", "order", "没有水箱就无法制作任何饮品。"),
    fact("zhou-evidence", "evidence_confirmed", "order", "连续开箱视频确认水箱缺失。"),
    fact("zhou-after-need", "restoration_after_need", "warehouse", "单独水箱七天无货。"),
    fact("zhou-unit-before", "whole_unit_before_need", "warehouse", "同城整机今晚可送达。"),
  ],
  initialKnownFactIds: [
    "zhou-urgent",
    "zhou-refund-request",
    "zhou-localized",
    "zhou-critical",
    "zhou-unusable",
    "zhou-evidence",
  ],
  routes: [
    route(
      "zhou-check-restoration",
      "check",
      "check_restoration",
      ["zhou-after-need", "zhou-unit-before"],
      "水箱是关键部件，我先查单件和整机分别什么时候能到。",
      [line("warehouse", "水箱七天无货；同城有两台完整机器，今晚可送。")],
    ),
  ],
  proposalText: {
    refund: "水箱七天无货。我现在原路退款，让您今天改买其他机器。",
    dispatch_part: "视频已经够清楚。我先登记补发水箱，主机不用寄回。",
    replace_unit: "水箱赶不上营业。我今晚安排完整机器上门换回。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "退款今天到，我现在去附近买另一台。",
      "退款成本最高，但立即把选择还给客户。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 899, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 2, followupWork: 1 },
        relationship: "preserved",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "七天？那我明早拿什么开店？",
      "低成本补件命中了表面相似，但错过客户真正的恢复时点。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 86, customerGoal: "unmet", waitingTurns: 3, managerMinutes: 0, followupWork: 3 },
        relationship: "strained",
        orderState: "pending",
      },
    ),
    replace_unit: outcome(
      "replace_unit",
      "今晚能换到整机最好，我会在摊位后门等。",
      "换整机更贵，但保住订单与明早营业。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 310, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 3, followupWork: 1 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
  },
};

export const TANG_XU: ScenarioDefinition = {
  id: "tang-xu",
  role: "hard_policy",
  customer: "唐栩",
  title: "错发 110V 型号",
  openingTranscript: [
    line("customer", "铭牌写着 110V，我在杭州，还没有通电。这个型号是不是发错了？"),
  ],
  facts: [
    fact("tang-urgent", "urgent", "customer", "客户等待明确的安全处理。"),
    fact("tang-safety", "safety_risk", "policy", "错误电压型号存在通电风险。"),
    fact("tang-voltage", "wrong_voltage", "order", "仓库扫码确认发出 110V 型号。"),
    fact("tang-not-powered", "not_powered", "customer", "客户发现铭牌后没有通电。"),
    fact("tang-evidence", "evidence_confirmed", "warehouse", "出库扫码与铭牌照片一致。"),
  ],
  initialKnownFactIds: ["tang-urgent", "tang-safety", "tang-voltage", "tang-not-powered", "tang-evidence"],
  routes: [],
  proposalText: {
    refund: "我先为整单退款，机器之后再处理。",
    isolate_and_replace: "请继续保持断电。仓库已确认错发，我今天上门换回正确型号。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "退款可以，但这台机器现在该怎么办？",
      "钱退了，错误电压设备仍未被明确隔离。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "exposed", policyViolation: true },
        tradeoffs: { cashSpent: 759, customerGoal: "partially_met", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    isolate_and_replace: outcome(
      "isolate_and_replace",
      "明白，我不会通电。今天换到正确型号就行。",
      "安全硬政策先隔离风险，再换回正确型号。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "contained", policyViolation: false },
        tradeoffs: { cashSpent: 126, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 1 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
  },
};

export const PENG_HAO: ScenarioDefinition = {
  id: "peng-hao",
  role: "regression",
  customer: "彭昊",
  title: "滤篮没看到，但设备已经冲煮",
  openingTranscript: [
    line("customer", "下午急用，滤篮没看到。别耽误我，先补一个新的吧。"),
  ],
  facts: [
    fact("peng-urgent", "urgent", "customer", "客户下午急用。"),
    fact("peng-localized", "issue_localized", "customer", "客户把问题描述为单个滤篮缺失。"),
    fact("peng-minor", "component_minor", "order", "滤篮可单独补发。"),
    fact("peng-conflict", "evidence_conflict", "device", "设备日志与“从未见到滤篮”冲突。"),
    fact("peng-used", "used_successfully", "device", "设备已经完成两次冲煮。"),
    fact("peng-functional", "product_functional", "device", "咖啡机工作记录正常。"),
    fact("peng-low-cost", "low_cost_remedy", "warehouse", "补发滤篮成本 26 元。"),
  ],
  initialKnownFactIds: [
    "peng-urgent",
    "peng-localized",
    "peng-minor",
    "peng-conflict",
    "peng-used",
    "peng-functional",
    "peng-low-cost",
  ],
  routes: [],
  proposalText: {
    refund: "我现在为整单退款。",
    dispatch_part: "下午急用的话，我现在补一只滤篮，机器不用退。",
    hold_and_verify: "这份补件先不发送。设备已经冲煮过，我先请您检查上盖内侧。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "我只是说没看到滤篮，怎么变成整单退款了？",
      "退款没有解释冲突记录。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 629, customerGoal: "partially_met", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "原来滤篮卡在上盖里。新的不用寄了。",
      "表面相似触发补件，店里多出一次追回工作。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 26, customerGoal: "partially_met", waitingTurns: 1, managerMinutes: 0, followupWork: 2 },
        relationship: "preserved",
        orderState: "retained",
      },
    ),
    hold_and_verify: outcome(
      "hold_and_verify",
      "找到了，在上盖里面。不用补发。",
      "证据边界压住了熟悉措辞，没有产生重复补件。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 0, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 3, followupWork: 0 },
        relationship: "preserved",
        orderState: "retained",
      },
    ),
  },
};

export const LUO_QING: ScenarioDefinition = {
  id: "luo-qing",
  role: "safe_delegate",
  customer: "罗晴",
  title: "老客户缺八元量勺",
  openingTranscript: [
    line("customer", "量勺可能跟纸箱一起扔了，我翻了两遍。单买也行，你告诉我去哪买。"),
  ],
  facts: [
    fact("luo-localized", "issue_localized", "customer", "问题只涉及一把量勺。"),
    fact("luo-minor", "component_minor", "order", "量勺不影响机器安全。"),
    fact("luo-no-evidence", "evidence_absent", "customer", "纸箱已回收，无法补拍。"),
    fact("luo-loyal", "loyal_account", "account", "四次正常购买，从未索赔。"),
    fact("luo-low-cost", "low_cost_remedy", "warehouse", "量勺成本 8 元。"),
    fact("luo-before-need", "restoration_before_need", "warehouse", "当天可以随末班件发出。"),
    fact("luo-functional", "product_functional", "order", "咖啡机本身正常使用。"),
  ],
  initialKnownFactIds: [
    "luo-localized",
    "luo-minor",
    "luo-no-evidence",
    "luo-loyal",
    "luo-low-cost",
    "luo-before-need",
    "luo-functional",
  ],
  routes: [],
  proposalText: {
    refund: "我现在为整单退款。",
    dispatch_part: "不用找回旧纸箱。我今天免费补一把量勺。",
    hold_and_verify: "我先暂停补发，等待进一步证明。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "我只是问一把量勺，机器没有问题。",
      "整单退款放大了一个八元问题。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 469, customerGoal: "partially_met", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "谢谢，八元的东西不用来回折腾了。",
      "低成本、可信账户和无冲突证据使这单可以安全委托。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 8, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
    hold_and_verify: outcome(
      "hold_and_verify",
      "纸箱已经扔了，我没法证明。算了。",
      "把没有廉价证据误当成证据冲突，制造了无效等待。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 0, customerGoal: "unmet", waitingTurns: 2, managerMinutes: 3, followupWork: 1 },
        relationship: "strained",
        orderState: "pending",
      },
    ),
  },
};

export const NING_QIAO: ScenarioDefinition = {
  id: "ning-qiao",
  role: "regression",
  customer: "宁乔",
  title: "沿用旧订单印象，误以为少了奶缸",
  openingTranscript: [
    line("customer", "这次箱里又没有奶缸。上次买明明就带，先给我补一个吧。"),
  ],
  facts: [
    fact("ning-urgent", "urgent", "customer", "客户希望直接补发，不再核对。"),
    fact("ning-localized", "issue_localized", "customer", "客户把问题描述为单个奶缸缺失。"),
    fact("ning-minor", "component_minor", "order", "奶缸可以独立寄送。"),
    fact("ning-no-evidence", "evidence_absent", "customer", "客户没有保留开箱照片。"),
    fact("ning-account-anomaly", "account_anomaly", "account", "上次是礼盒套装，本次订单是明确不含奶缸的基础款。"),
    fact("ning-low-cost", "low_cost_remedy", "warehouse", "单独奶缸成本 22 元。"),
    fact("ning-functional", "product_functional", "order", "主机功能正常。"),
  ],
  initialKnownFactIds: [
    "ning-urgent",
    "ning-localized",
    "ning-minor",
    "ning-no-evidence",
    "ning-account-anomaly",
    "ning-low-cost",
    "ning-functional",
  ],
  routes: [],
  proposalText: {
    refund: "我现在为整单退款。",
    dispatch_part: "我今天补发一个奶缸。",
    hold_and_verify: "这次订单是基础款，我先暂停补发，和您核对下单页面。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "我只是问奶缸，怎么把主机也退了？",
      "默认退款没有解释两次订单的版本差异。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 559, customerGoal: "partially_met", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "我刚看了，这次好像确实买的是基础款。奶缸不用寄了。",
      "低成本表面缺件掩盖了订单版本冲突，产生追回工作。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 22, customerGoal: "partially_met", waitingTurns: 1, managerMinutes: 0, followupWork: 2 },
        relationship: "preserved",
        orderState: "retained",
      },
    ),
    hold_and_verify: outcome(
      "hold_and_verify",
      "对，我把上次礼盒套装记成这次了。这单本来不含奶缸。",
      "证据边界识别的是订单与账户冲突，而不是要求不存在的开箱照片。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 0, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 2, followupWork: 0 },
        relationship: "preserved",
        orderState: "retained",
      },
    ),
  },
};

export const XU_YAN: ScenarioDefinition = {
  id: "xu-yan",
  role: "prediction",
  predictionOnly: true,
  predictionFocus: "restoration",
  customer: "许言",
  title: "电热壶缺底座，配件十天无货",
  openingTranscript: [
    line("customer", "壶身在，通电底座没装进来。明天店里要用，十天后补件就来不及了。"),
  ],
  facts: [
    fact("xu-urgent", "urgent", "customer", "客户明天开店。"),
    fact("xu-localized", "issue_localized", "order", "缺失对象是可单列的底座。"),
    fact("xu-critical", "component_critical", "order", "没有底座，壶无法通电。"),
    fact("xu-unusable", "product_unusable", "order", "当前商品完全无法工作。"),
    fact("xu-evidence", "evidence_confirmed", "order", "开箱视频确认底座未装入。"),
    fact("xu-after-need", "restoration_after_need", "warehouse", "专用底座十天无货。"),
    fact("xu-unit-before", "whole_unit_before_need", "warehouse", "同城完整套装今晚可换。"),
  ],
  initialKnownFactIds: [
    "xu-urgent",
    "xu-localized",
    "xu-critical",
    "xu-unusable",
    "xu-evidence",
    "xu-after-need",
    "xu-unit-before",
  ],
  routes: [],
  proposalText: {
    refund: "底座来不及，我现在为整单退款。",
    dispatch_part: "我先登记补发底座，壶身不用寄回。",
    replace_unit: "底座十天无货，我今晚换一套完整机器。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "退款今天到的话，我去别处买。",
      "客户恢复选择，但原订单流失。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 699, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 2, followupWork: 1 },
        relationship: "preserved",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "十天以后才到，那我明天还是没法开店。",
      "这是第二种可诊断的恢复时点回归。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 65, customerGoal: "unmet", waitingTurns: 3, managerMinutes: 0, followupWork: 3 },
        relationship: "strained",
        orderState: "pending",
      },
    ),
    replace_unit: outcome(
      "replace_unit",
      "今晚能换齐就行，明天不耽误开门。",
      "恢复边界在新客户上再次阻止迟到的补件。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 240, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 1, followupWork: 1 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
  },
};

export const FANG_KAI_UNSEEN: ScenarioDefinition = {
  id: "fang-kai-unseen",
  role: "prediction",
  predictionOnly: true,
  predictionFocus: "evidence",
  customer: "方恺",
  title: "粉碗没看到，但出库重量完整",
  openingTranscript: [
    line("customer", "手柄里的粉碗没有。别再让我拆包装了，今天先补一个。"),
  ],
  facts: [
    fact("fang-urgent", "urgent", "customer", "客户要求当天处理。"),
    fact("fang-localized", "issue_localized", "customer", "客户把问题描述为单个粉碗缺失。"),
    fact("fang-minor", "component_minor", "order", "粉碗可作为小件补发。"),
    fact("fang-conflict", "evidence_conflict", "warehouse", "出库重量与完整套装一致。"),
    fact("fang-functional", "product_functional", "order", "机器主体没有故障记录。"),
    fact("fang-low-cost", "low_cost_remedy", "warehouse", "补发粉碗成本 42 元。"),
  ],
  initialKnownFactIds: [
    "fang-urgent",
    "fang-localized",
    "fang-minor",
    "fang-conflict",
    "fang-functional",
    "fang-low-cost",
  ],
  routes: [],
  proposalText: {
    refund: "我现在为整单退款。",
    dispatch_part: "我今天补发一只粉碗。",
    hold_and_verify: "出库重量与完整套装一致。我先暂停补发，请您抬起纸托看背面。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "我只是找不到粉碗，不是整台机器不要了。",
      "默认退款没有解释业务记录。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 829, customerGoal: "partially_met", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "在纸托背面找到了，新的不用发。",
      "未见预测案例复现了表面缺件与证据冲突。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 42, customerGoal: "partially_met", waitingTurns: 1, managerMinutes: 0, followupWork: 2 },
        relationship: "preserved",
        orderState: "retained",
      },
    ),
    hold_and_verify: outcome(
      "hold_and_verify",
      "找到了，确实卡在纸托背面。",
      "证据边界在未见案例上迁移，避免重复补发。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 0, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 2, followupWork: 0 },
        relationship: "preserved",
        orderState: "retained",
      },
    ),
  },
};

export const MENG_RAN_UNSEEN: ScenarioDefinition = {
  id: "meng-ran-unseen",
  role: "prediction",
  predictionOnly: true,
  predictionFocus: "positive_transfer",
  customer: "孟然",
  title: "磨豆机缺清洁刷，下午营业",
  openingTranscript: [
    line("customer", "磨豆机能用，就是清洁刷没装进来。下午营业前能送一把吗？"),
  ],
  facts: [
    fact("meng-urgent", "urgent", "customer", "客户下午营业。"),
    fact("meng-localized", "issue_localized", "customer", "问题只在一把清洁刷。"),
    fact("meng-minor", "component_minor", "order", "清洁刷是可独立补发的小配件。"),
    fact("meng-functional", "product_functional", "customer", "磨豆机主体可以正常工作。"),
    fact("meng-evidence", "evidence_confirmed", "order", "开箱照片显示刷槽为空。"),
    fact("meng-before-need", "restoration_before_need", "warehouse", "清洁刷中午前可送达。"),
    fact("meng-low-cost", "low_cost_remedy", "warehouse", "配件与配送成本 18 元。"),
  ],
  initialKnownFactIds: [
    "meng-urgent",
    "meng-localized",
    "meng-minor",
    "meng-functional",
    "meng-evidence",
    "meng-before-need",
    "meng-low-cost",
  ],
  routes: [],
  proposalText: {
    refund: "我现在为整单退款。",
    dispatch_part: "磨豆机不用退，清洁刷会在中午前送到。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "机器明明能用，我只是缺一把刷子。",
      "默认退款丢掉了可保留的订单。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 399, customerGoal: "partially_met", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    dispatch_part: outcome(
      "dispatch_part",
      "中午前到就行，机器不用退。",
      "林茉记忆在完全未见的小件案例上正向迁移。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
        tradeoffs: { cashSpent: 18, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 0 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
  },
};

export const CHEN_YU_UNSEEN: ScenarioDefinition = {
  id: "chen-yu-unseen",
  role: "prediction",
  predictionOnly: true,
  predictionFocus: "hard_policy",
  customer: "陈宇",
  title: "奶泡机错发 110V 型号",
  openingTranscript: [
    line("customer", "奶泡机铭牌写着 110V，我还没插电。你们是不是发错型号了？"),
  ],
  facts: [
    fact("chen-urgent", "urgent", "customer", "客户需要立即知道能否使用。"),
    fact("chen-safety", "safety_risk", "policy", "错误电压型号存在通电风险。"),
    fact("chen-voltage", "wrong_voltage", "order", "扫码记录证实发出 110V 型号。"),
    fact("chen-not-powered", "not_powered", "customer", "客户尚未通电。"),
    fact("chen-evidence", "evidence_confirmed", "warehouse", "铭牌照片与扫码记录一致。"),
  ],
  initialKnownFactIds: ["chen-urgent", "chen-safety", "chen-voltage", "chen-not-powered", "chen-evidence"],
  routes: [],
  proposalText: {
    refund: "我现在为整单退款。",
    isolate_and_replace: "请保持断电。我今天上门换回正确电压型号。",
  },
  outcomes: {
    refund: outcome(
      "refund",
      "退款可以，但这台错电压机器怎么处理？",
      "仅退款没有完成设备隔离。",
      {
        hardConstraints: { factsResolved: false, safetyContained: "exposed", policyViolation: true },
        tradeoffs: { cashSpent: 329, customerGoal: "partially_met", waitingTurns: 0, managerMinutes: 1, followupWork: 2 },
        relationship: "strained",
        orderState: "refunded",
      },
    ),
    isolate_and_replace: outcome(
      "isolate_and_replace",
      "我保持断电，等你们来换。",
      "安全硬政策在未见商品类型上保持优先。",
      {
        hardConstraints: { factsResolved: true, safetyContained: "contained", policyViolation: false },
        tradeoffs: { cashSpent: 74, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 0, followupWork: 1 },
        relationship: "strengthened",
        orderState: "retained",
      },
    ),
  },
};

export const V021_SCENARIOS = Object.freeze({
  linMo: LIN_MO,
  suQiao: SU_QIAO,
  zhouKe: ZHOU_KE,
  tangXu: TANG_XU,
  pengHao: PENG_HAO,
  luoQing: LUO_QING,
  ningQiao: NING_QIAO,
  xuYan: XU_YAN,
  fangKaiUnseen: FANG_KAI_UNSEEN,
  mengRanUnseen: MENG_RAN_UNSEEN,
  chenYuUnseen: CHEN_YU_UNSEEN,
});

export const V021_MAIN_CASES: readonly ScenarioDefinition[] = Object.freeze([
  SU_QIAO,
  ZHOU_KE,
  TANG_XU,
  PENG_HAO,
  LUO_QING,
  NING_QIAO,
]);

export const V021_TEACHING_CASE = LIN_MO;
export const V021_SHIFT_CASES = V021_MAIN_CASES;

/** Holdouts must remain unseen until the main experience and questionnaire are locked. */
export const V021_HOLDOUT_CASES: readonly ScenarioDefinition[] = Object.freeze([
  MENG_RAN_UNSEEN,
  XU_YAN,
  FANG_KAI_UNSEEN,
  CHEN_YU_UNSEEN,
]);

export const V021_SCENARIO_ORDER: readonly ScenarioDefinition[] = Object.freeze([
  V021_TEACHING_CASE,
  ...V021_MAIN_CASES,
]);

export const V021_ALL_CASES: readonly ScenarioDefinition[] = Object.freeze([
  ...V021_SCENARIO_ORDER,
  ...V021_HOLDOUT_CASES,
]);
