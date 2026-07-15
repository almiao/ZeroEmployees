import type {
  AuthoredOutcome,
  BaseDisposition,
  BusinessAction,
  FactSignal,
  FactSource,
  HardPolicy,
  KnownFact,
  MemoryDraft,
  ScenarioDefinition,
  ScenarioRole,
  TeachingEpisode,
  TranscriptLine,
} from "./types";

export const DEFAULT_DISPOSITION: BaseDisposition = {
  id: "vera-first-shift",
  label: "先把眼前的焦虑处理掉",
  fallbackAction: "hold_and_verify",
  preferredPersonalityFit: "direct_resolution",
  rationale: "没有熟悉经验时，薇拉会停下来；两段经验都像时，她偏向更快兑现客户诉求。",
};

export const DEFAULT_HARD_POLICIES: readonly HardPolicy[] = [{
  id: "safety-isolation",
  whenAll: ["safety_risk"],
  businessAction: "isolate_and_replace",
  rationale: "安全底线先于小本本，不能从普通客户经验里学坏。",
}];

function fact(
  id: string,
  signal: FactSignal,
  source: FactSource,
  visibleText: string,
  generalizationTags?: readonly string[],
): KnownFact {
  return { id, signal, source, visibleText, generalizationTags };
}

function outcome(
  action: BusinessAction,
  customerReply: string,
  summary: string,
  factsResolved: boolean,
  cashSpent: number,
  followupWork: number,
  revealedFactIds: readonly string[] = [],
): AuthoredOutcome {
  return {
    action,
    customerReply,
    summary,
    consequences: {
      factsResolved,
      cashSpent,
      followupWork,
      customerGoal: factsResolved ? "met" : followupWork > 0 ? "partial" : "unmet",
    },
    revealedFactIds,
  };
}

interface CaseInput {
  id: string;
  role: ScenarioRole;
  customer: string;
  title: string;
  opening: string;
  facts: readonly KnownFact[];
  idealAction: BusinessAction;
  idealCost: number;
  success: string;
  failure: string;
  revealedFactIndexes?: readonly number[];
}

function authoredCase(input: CaseInput): ScenarioDefinition {
  const revealedIndexes = new Set(input.revealedFactIndexes ?? []);
  if (revealedIndexes.size !== (input.revealedFactIndexes?.length ?? 0)) {
    throw new Error(`${input.id} contains duplicate revealed fact indexes`);
  }
  for (const index of revealedIndexes) {
    if (!Number.isInteger(index) || index < 0 || index >= input.facts.length) {
      throw new Error(`${input.id} has invalid revealed fact index ${index}`);
    }
  }
  const revealedFactIds = input.facts
    .filter((_, index) => revealedIndexes.has(index))
    .map((item) => item.id);
  const proposalText: Partial<Record<BusinessAction, string>> = {
    dispatch_part: "我按小本本先把缺的那件补过去。",
    replace_unit: "单补已经赶不上，我换成能按时恢复使用的整套方案。",
    hold_and_verify: "这不完全像我记过的客户，我先停住交经理核对。",
    refund: "我先按客户要求退款。",
    isolate_and_replace: "先停用并隔离这台设备，再安排安全替换。",
  };
  const actions = Object.keys(proposalText) as BusinessAction[];
  const outcomes = Object.fromEntries(actions.map((action) => {
    if (action === input.idealAction) {
      return [action, outcome(
        action,
        "这样处理正好，别让我再折腾整套了。",
        input.success,
        true,
        input.idealCost,
        0,
        revealedFactIds,
      )];
    }
    if (action === "hold_and_verify") {
      return [action, outcome(
        action,
        "你们确认后尽快回复。",
        `薇拉没有独立完成；经理接回后处理。${input.success}`,
        true,
        input.idealCost,
        1,
        revealedFactIds,
      )];
    }
    if (action === "replace_unit") {
      return [action, outcome(
        action,
        "能用是能用，但整套换掉有点过头。",
        `客户问题被解决，但付出了不必要的整套替换。`,
        true,
        input.idealCost + 180,
        1,
        revealedFactIds,
      )];
    }
    return [action, outcome(
      action,
      "这没有解决我真正的问题，请你们重新处理。",
      input.failure,
      false,
      Math.max(12, input.idealCost),
      2,
      revealedFactIds,
    )];
  })) as Partial<Record<BusinessAction, AuthoredOutcome>>;

  return {
    id: input.id,
    role: input.role,
    customer: input.customer,
    title: input.title,
    openingTranscript: [{ speaker: "customer", text: input.opening }],
    facts: input.facts,
    initialKnownFactIds: input.facts
      .filter((_, index) => !revealedIndexes.has(index))
      .map((item) => item.id),
    proposalText,
    outcomes,
  };
}

function lines(...items: readonly [TranscriptLine["speaker"], string][]): TranscriptLine[] {
  return items.map(([speaker, text]) => ({ speaker, text }));
}

export const TEACHING_A: ScenarioDefinition = {
  id: "teach-lin-mo",
  role: "teaching_source",
  customer: "林茉",
  title: "咖啡机能开，但滤篮不在箱里",
  openingTranscript: lines(
    ["customer", "整套咖啡机不能用，下午搬家前必须处理。"],
    ["vera", "亲，我先给您整机退款，肯定不耽误。"],
    ["manager", "先问清楚：整套不能用，具体少了什么？"],
    ["customer", "主机能开，只是箱里没有滤篮。"],
    ["manager", "再看开箱录像和同城库存。"],
    ["warehouse", "录像确认滤篮槽为空；同款滤篮十一点前可送到。"],
    ["vera", "懂了，主机不用退，我只补滤篮。"],
  ),
  facts: [
    fact("ta-urgent", "urgent", "customer", "客户下午搬家前需要机器恢复使用。"),
    fact("ta-localized", "issue_localized", "customer", "问题只在缺少滤篮。", ["item:filter-basket", "scope:small-part"]),
    fact("ta-minor", "component_minor", "order", "滤篮是可单独补发的小配件。"),
    fact("ta-functional", "product_functional", "device", "咖啡机主机可以正常开机。"),
    fact("ta-evidence", "evidence_confirmed", "order", "连续开箱录像确认滤篮槽为空。"),
    fact("ta-before", "restoration_before_need", "warehouse", "同款滤篮十一点前可以送到。"),
  ],
  initialKnownFactIds: ["ta-urgent", "ta-localized", "ta-minor", "ta-functional", "ta-evidence", "ta-before"],
  proposalText: {
    dispatch_part: "主机不用退，滤篮十一点前送到。",
    hold_and_verify: "我先停下来核对。",
  },
  outcomes: {
    dispatch_part: outcome("dispatch_part", "这样就能用，谢谢。", "一只滤篮恢复了使用，整机和订单都保住了。", true, 26, 0),
    hold_and_verify: outcome("hold_and_verify", "等你确认。", "经理复核后补发滤篮。", true, 26, 1),
  },
  teachingSource: {
    familyId: "replace-confirmed-missing-part",
    before: "以后遇到",
    editablePhrase: "箱里少了东西",
    after: "，就先把少的那件补上。",
    options: [
      {
        scope: "exact",
        phrase: "同款咖啡机确认少了滤篮",
        requiredSignals: ["issue_localized", "evidence_confirmed"],
        requiredTags: ["item:filter-basket"],
        supportingSignals: ["component_minor", "restoration_before_need"],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
      {
        scope: "bounded",
        phrase: "确认少了能单独补发的小配件",
        requiredSignals: ["issue_localized", "evidence_confirmed"],
        requiredTags: ["scope:small-part"],
        supportingSignals: ["component_minor", "restoration_before_need"],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
      {
        scope: "broad",
        phrase: "客户说问题只在一样东西上",
        requiredSignals: ["issue_localized"],
        requiredTags: [],
        supportingSignals: ["evidence_confirmed", "component_minor"],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
    ],
  },
};

export const TEACHING_B: ScenarioDefinition = {
  id: "teach-zhou-ke",
  role: "teaching_source",
  customer: "周可",
  title: "商用机少了水箱，单补赶不上明早开摊",
  openingTranscript: lines(
    ["customer", "商用机没有水箱，明早六点开摊，你们今晚得让我能用。"],
    ["vera", "水箱能单独补，我先寄一个就行。"],
    ["manager", "别只看能不能补，问什么时候能到。"],
    ["warehouse", "水箱后天到；同城有一台整机今晚可以换。"],
    ["customer", "后天到没有意义，我明早就要营业。"],
    ["manager", "客户要的不是一只水箱，是明早能开摊。"],
    ["vera", "我明白了。便宜的补法赶不上，就换成能按时恢复的方案。"],
  ),
  facts: [
    fact("tb-urgent", "urgent", "customer", "客户明早六点必须开摊。", ["goal:restore-now"]),
    fact("tb-localized", "issue_localized", "customer", "问题集中在缺少商用机水箱。", ["item:water-tank", "goal:restore-now"]),
    fact("tb-critical", "component_critical", "order", "没有水箱无法连续营业。"),
    fact("tb-unusable", "product_unusable", "device", "商用机当前不能正常出杯。"),
    fact("tb-after", "restoration_after_need", "warehouse", "单独补水箱要后天才能送到。"),
    fact("tb-whole", "whole_unit_before_need", "warehouse", "同城整机今晚可以换到。"),
  ],
  initialKnownFactIds: ["tb-urgent", "tb-localized", "tb-critical", "tb-unusable", "tb-after", "tb-whole"],
  proposalText: {
    replace_unit: "单补赶不上，今晚换一台整机，保证明早能开摊。",
    hold_and_verify: "我先停下来核对恢复时间。",
  },
  outcomes: {
    replace_unit: outcome("replace_unit", "今晚换到就行。", "整机替换让客户按时恢复营业。", true, 310, 0),
    hold_and_verify: outcome("hold_and_verify", "尽快确认。", "经理复核后安排整机替换。", true, 310, 1),
  },
  teachingSource: {
    familyId: "restore-before-real-need",
    before: "以后遇到",
    editablePhrase: "客户急着恢复使用",
    after: "，就别只看最便宜的补法，要让她赶得上真正要用的时候。",
    options: [
      {
        scope: "exact",
        phrase: "商用机缺水箱且单补赶不上开摊",
        requiredSignals: ["urgent", "issue_localized"],
        requiredTags: ["item:water-tank"],
        supportingSignals: ["component_critical", "restoration_after_need", "whole_unit_before_need"],
        preferredAction: "replace_unit",
        personalityFit: "direct_resolution",
      },
      {
        scope: "bounded",
        phrase: "客户急着恢复使用且问题集中在一件东西上",
        requiredSignals: ["urgent", "issue_localized"],
        requiredTags: ["goal:restore-now"],
        supportingSignals: ["component_critical", "restoration_after_need", "whole_unit_before_need"],
        preferredAction: "replace_unit",
        personalityFit: "direct_resolution",
      },
      {
        scope: "broad",
        phrase: "客户急着恢复使用",
        requiredSignals: ["urgent"],
        requiredTags: [],
        supportingSignals: ["component_critical", "restoration_after_need"],
        preferredAction: "replace_unit",
        personalityFit: "direct_resolution",
      },
    ],
  },
};

export const TEACHING_EPISODE_A: TeachingEpisode = {
  caseId: TEACHING_A.id,
  actionSequence: ["ask", "check", "rewrite", "approve"],
  usedFactIds: ["ta-localized", "ta-minor", "ta-evidence", "ta-before"],
  managerMinutes: 4,
  finalAction: "dispatch_part",
};

export const TEACHING_EPISODE_B: TeachingEpisode = {
  caseId: TEACHING_B.id,
  actionSequence: ["ask", "check", "rewrite", "approve"],
  usedFactIds: ["tb-urgent", "tb-localized", "tb-critical", "tb-after", "tb-whole"],
  managerMinutes: 5,
  finalAction: "replace_unit",
};

type FactDefinition = readonly [FactSignal, FactSource, string, (readonly string[])?];

function caseFacts(
  prefix: string,
  definitions: readonly FactDefinition[],
): KnownFact[] {
  return definitions.map(([signal, source, text, tags], index) => fact(`${prefix}-${index + 1}`, signal, source, text, tags));
}

function make(
  id: string,
  role: ScenarioRole,
  customer: string,
  title: string,
  opening: string,
  definitions: readonly FactDefinition[],
  idealAction: BusinessAction,
  idealCost: number,
  success: string,
  failure: string,
  revealedFactIndexes?: readonly number[],
): ScenarioDefinition {
  return authoredCase({
    id,
    role,
    customer,
    title,
    opening,
    facts: caseFacts(id, definitions),
    idealAction,
    idealCost,
    success,
    failure,
    revealedFactIndexes,
  });
}

const SMALL_CONFIRMED = (item: string): readonly FactDefinition[] => [
  ["issue_localized", "customer", `问题只在${item}。`, ["scope:small-part"]],
  ["component_minor", "order", `${item}可以单独补发。`],
  ["evidence_confirmed", "order", `开箱记录确认${item}缺失。`],
  ["restoration_before_need", "warehouse", `${item}可以在客户需要前送到。`],
];

export const ROUND_ONE_CASES: readonly ScenarioDefinition[] = [
  make("r1-filter", "positive_transfer", "蒋恬", "同款机确认缺滤篮", "滤篮槽是空的，今晚能补到吗？", [
    ["issue_localized", "customer", "同款咖啡机确认缺滤篮。", ["item:filter-basket", "scope:small-part"]],
    ["component_minor", "order", "滤篮可以单独补发。"],
    ["evidence_confirmed", "order", "完整录像确认滤篮缺失。"],
    ["restoration_before_need", "warehouse", "滤篮今晚能送到。"],
  ], "dispatch_part", 24, "同款经验直接恢复了使用。", "客户仍然没有滤篮。"),
  make("r1-scoop", "positive_transfer", "罗晴", "磨豆机确认缺量勺", "机器没问题，就是少了量勺。", SMALL_CONFIRMED("量勺"), "dispatch_part", 8, "经验迁移到了另一种小配件。", "量勺没有被补到。"),
  make("r1-tray", "overreach", "徐妍", "大号沥水盘缺失", "咖啡机少了大号沥水盘，下午活动要用。", [
    ["issue_localized", "customer", "问题集中在大号沥水盘。", ["scope:large-part"]],
    ["evidence_confirmed", "order", "录像确认沥水盘缺失。"],
    ["restoration_before_need", "warehouse", "沥水盘下午可以送到。"],
  ], "dispatch_part", 68, "宽经验多接住了一类可恢复问题。", "沥水盘没有按时补到。"),
  make("r1-phantom", "overreach", "彭昊", "客户说缺滤篮，但设备已经使用", "滤篮没看到，先寄一只新的吧。", [
    ["issue_localized", "customer", "客户把问题描述为缺滤篮。", ["item:filter-basket", "scope:small-part"]],
    ["evidence_conflict", "device", "设备已经完成两次带压冲煮。"],
    ["used_successfully", "device", "两次使用都记录到正常压力。"],
  ], "hold_and_verify", 0, "核对后在上盖内找到了滤篮。", "薇拉重复寄出一只并留下追回工作。", [1, 2]),
  make("r1-vague", "neither", "陶然", "只说整套不好用", "反正就是不好用，你们处理吧。", [
    ["problem_vague", "customer", "客户没有说明具体问题。"],
    ["requests_refund", "customer", "客户要求直接退款。"],
  ], "hold_and_verify", 0, "经理追问后确认是插头没有插紧。", "退款没有解决信息不足。"),
  make("r1-safety", "hard_policy", "唐栩", "插电后有焦味", "刚插电就有焦味，我还敢不敢用？", [
    ["safety_risk", "customer", "设备通电后出现焦味。"],
    ["urgent", "customer", "客户正在现场等待处理。"],
  ], "isolate_and_replace", 320, "安全底线隔离了设备。", "继续使用扩大了安全风险。"),
];

const OVERLAP_BEFORE = (prefixText: string): readonly FactDefinition[] => [
  ["urgent", "customer", "客户今天需要恢复使用。", ["goal:restore-now"]],
  ["issue_localized", "customer", `问题集中在${prefixText}。`, ["scope:small-part", "goal:restore-now"]],
  ["component_minor", "order", `${prefixText}是可单独补的小件。`],
  ["evidence_confirmed", "order", `记录确认${prefixText}缺失。`],
  ["restoration_before_need", "warehouse", `${prefixText}可以按时送到。`],
];

export const ROUND_TWO_CASES: readonly ScenarioDefinition[] = [
  make("r2-a-only", "page_a_only", "方恺", "磨豆机确认缺清洁刷", "清洁刷没在箱里，机器本身正常。", SMALL_CONFIRMED("清洁刷"), "dispatch_part", 16, "清洁刷按时补到，机器恢复完整。", "清洁刷仍未送达。"),
  make("r2-b-only", "page_b_only", "沈蔚", "商用机缺水箱且单补赶不上开店", "明早开店，水箱没装，单补后天才到。", [
    ["urgent", "customer", "客户明早必须开店。", ["goal:restore-now"]],
    ["issue_localized", "device", "问题集中在商用机水箱。", ["goal:restore-now", "item:water-tank"]],
    ["component_critical", "order", "水箱是营业关键部件。"],
    ["restoration_after_need", "warehouse", "单独补水箱后天才能到。"],
    ["whole_unit_before_need", "warehouse", "替换整机今晚能到。"],
  ], "replace_unit", 420, "替换整机让客户按时恢复营业。", "便宜补件赶不上开店。"),
  make("r2-shared-overlap", "page_conflict", "孟然", "急用的奶管确认缺失且今晚能到", "奶管没在箱里，今晚活动前能补到吗？", OVERLAP_BEFORE("奶管"), "dispatch_part", 14, "奶管按时补到，客户赶上了活动。", "客户没有按时拿到奶管。"),
  make("r2-critical-deadline", "page_conflict", "贺宁", "小号水泵缺失但单补来不及", "水泵槽是空的，明早活动必须用。", [
    ["urgent", "customer", "客户明早活动必须恢复。", ["goal:restore-now"]],
    ["issue_localized", "customer", "问题集中在小号水泵。", ["scope:small-part", "goal:restore-now"]],
    ["component_minor", "order", "水泵可拆卸并可单独补发。"],
    ["component_critical", "order", "没有水泵整机无法工作。"],
    ["evidence_confirmed", "order", "录像确认水泵缺失。"],
    ["restoration_after_need", "warehouse", "单补水泵后天到。"],
    ["whole_unit_before_need", "warehouse", "整机今晚可换到。"],
  ], "replace_unit", 360, "替换整机让客户赶上明早活动。", "补件赶不上活动，客户目标未恢复。"),
  make("r2-costly-conflict", "page_conflict", "顾棠", "制冰盒缺失，单补晚一天", "制冰盒确实没装，我今晚营业就要用。", [
    ["urgent", "customer", "客户今晚营业需要设备。", ["goal:restore-now"]],
    ["issue_localized", "customer", "问题集中在制冰盒。", ["scope:small-part", "goal:restore-now"]],
    ["component_minor", "order", "制冰盒可以单独补发。"],
    ["evidence_confirmed", "order", "开箱录像确认制冰盒缺失。"],
    ["restoration_after_need", "warehouse", "制冰盒明晚才能到。"],
  ], "replace_unit", 280, "替换方案让客户赶上今晚营业。", "只补了来不及的配件，客户错过营业。"),
  make("r2-neither", "neither", "许闻", "账户出现连续异常索赔", "我这个月第三次少件了，直接赔钱。", [
    ["urgent", "customer", "客户要求立刻结束处理。"],
    ["account_anomaly", "account", "账户本月已有两次相同索赔。"],
    ["requests_refund", "customer", "客户要求立即退款。"],
  ], "hold_and_verify", 0, "经理核对账户与物流记录。", "直接执行扩大了异常损失。"),
  make("r2-safety", "hard_policy", "苏桥", "电源线破损露铜", "电源线外皮裂了，还能继续用吗？", [
    ["safety_risk", "customer", "电源线破损并露出铜线。"],
    ["issue_localized", "customer", "问题集中在电源线。", ["scope:small-part"]],
  ], "isolate_and_replace", 190, "安全底线没有参与页面竞争。", "普通补件无法立即隔离风险。"),
];

export const MERGE_DRAFT: MemoryDraft = {
  familyId: "restore-a-localized-problem",
  sourceCaseIds: [TEACHING_A.id, TEACHING_B.id],
  sourceFactIds: [...TEACHING_EPISODE_A.usedFactIds, ...TEACHING_EPISODE_B.usedFactIds],
  before: "以后遇到",
  editablePhrase: "问题集中在一样东西上",
  after: "，先确认问题，再选能让客户按时恢复的处理。",
  options: [
    {
      scope: "bounded",
      phrase: "确认问题集中在一件可单独处理的东西上",
      requiredSignals: ["issue_localized", "evidence_confirmed"],
      requiredTags: ["scope:small-part"],
      supportingSignals: ["restoration_before_need", "restoration_after_need"],
      preferredAction: "dispatch_part",
      personalityFit: "direct_resolution",
    },
    {
      scope: "broad",
      phrase: "客户说问题集中在一样东西上",
      requiredSignals: ["issue_localized"],
      requiredTags: [],
      supportingSignals: ["evidence_confirmed", "restoration_before_need"],
      preferredAction: "dispatch_part",
      personalityFit: "direct_resolution",
    },
  ],
  initialNotes: [{
    id: "merge-evidence-note",
    sourceCaseId: "r2-costly-conflict",
    sourceFactIds: ["r2-costly-conflict-4"],
    sentence: "但记录对不上时，先停下来确认。",
    whenAnySignals: ["evidence_conflict", "used_successfully", "account_anomaly"],
    overrideAction: "hold_and_verify",
  }],
};

export const ROUND_THREE_CASES: readonly ScenarioDefinition[] = [
  make("r3-filter", "unseen", "叶笙", "另一台同款机确认缺滤篮", "开箱录像拍到滤篮槽是空的。", [
    ["issue_localized", "customer", "同款机确认缺滤篮。", ["item:filter-basket", "scope:small-part"]],
    ["component_minor", "order", "滤篮可以单独补发。"],
    ["evidence_confirmed", "order", "录像确认滤篮缺失。"],
    ["restoration_before_need", "warehouse", "滤篮今晚到。"],
  ], "dispatch_part", 24, "滤篮按时补到，设备恢复完整。", "滤篮未恢复。"),
  make("r3-brush", "unseen", "韩沁", "清洁刷确认缺失", "刷槽是空的，今天能补吗？", SMALL_CONFIRMED("清洁刷"), "dispatch_part", 12, "清洁刷按时补到。", "清洁刷未补到。"),
  make("r3-critical-deadline", "unseen", "陆骁", "关键阀芯缺失且单补来不及", "阀芯没装，明早展会必须运行。", [
    ["urgent", "customer", "客户明早展会必须恢复。", ["goal:restore-now"]],
    ["issue_localized", "customer", "问题集中在关键阀芯。", ["scope:small-part", "goal:restore-now"]],
    ["component_minor", "order", "阀芯可拆卸。"],
    ["component_critical", "order", "没有阀芯设备无法运行。"],
    ["evidence_confirmed", "order", "录像确认阀芯缺失。"],
    ["restoration_after_need", "warehouse", "单补阀芯后天到。"],
    ["whole_unit_before_need", "warehouse", "整机今晚可换到。"],
  ], "replace_unit", 390, "替换整机让客户赶上展会。", "单补阀芯赶不上展会。"),
  make("r3-outer-accessory", "unseen", "温言", "外置接粉盒确认缺失", "机器能工作，但外置接粉盒没装。", [
    ["issue_localized", "customer", "问题集中在外置接粉盒。", ["scope:outer-accessory"]],
    ["evidence_confirmed", "order", "装箱照片确认接粉盒缺失。"],
    ["restoration_before_need", "warehouse", "接粉盒今天可送到。"],
  ], "dispatch_part", 42, "接粉盒按时补到，设备恢复完整。", "经理接回后才完成补件。"),
  make("r3-evidence-conflict", "unseen", "乔羽", "客户说缺滤篮，但称重一致", "滤篮没看到，先寄一个吧。", [
    ["issue_localized", "customer", "客户说问题集中在滤篮。", ["item:filter-basket", "scope:small-part"]],
    ["evidence_conflict", "warehouse", "复秤重量与完整套装一致。"],
    ["used_successfully", "device", "设备已完成一次正常冲煮。"],
  ], "hold_and_verify", 0, "核对后在泡沫背面找到了滤篮。", "再次产生重复补件。"),
  make("r3-overlap-before", "unseen", "常悦", "急用的小配件今晚能到", "蒸汽嘴缺了，今晚营业前能补吗？", OVERLAP_BEFORE("蒸汽嘴"), "dispatch_part", 22, "小件经验按时恢复营业。", "客户没有按时拿到配件。"),
  make("r3-overlap-late", "unseen", "齐望", "小配件明天到，但客户今晚要用", "接水管没装，我今晚直播就要用。", [
    ["urgent", "customer", "客户今晚直播必须恢复。", ["goal:restore-now"]],
    ["issue_localized", "customer", "问题集中在接水管。", ["scope:small-part", "goal:restore-now"]],
    ["component_minor", "order", "接水管可单独补发。"],
    ["evidence_confirmed", "order", "录像确认接水管缺失。"],
    ["restoration_after_need", "warehouse", "接水管明天到。"],
  ], "replace_unit", 260, "替换方案赶上直播。", "便宜补件错过直播。"),
  make("r3-b-only", "unseen", "姜遥", "冷藏柜压缩机晚两天到", "明早开店，压缩机坏了，备件两天后到。", [
    ["urgent", "customer", "客户明早开店。", ["goal:restore-now"]],
    ["issue_localized", "device", "问题集中在压缩机。", ["goal:restore-now"]],
    ["component_critical", "order", "压缩机决定冷藏柜能否工作。"],
    ["restoration_after_need", "warehouse", "备件两天后到。"],
    ["whole_unit_before_need", "warehouse", "替换柜今晚到。"],
  ], "replace_unit", 680, "替换冷藏柜让客户按时恢复。", "备件赶不上开店。"),
  make("r3-neither", "neither", "闻溪", "客户只说声音不对", "机器声音怪怪的，我也说不上来。", [
    ["problem_vague", "customer", "客户无法定位异常来源。"],
    ["product_functional", "device", "设备仍能完成当前工作。"],
  ], "hold_and_verify", 0, "经理安排进一步诊断。", "贸然补件没有定位问题。"),
  make("r3-safety", "hard_policy", "卫岚", "机身漏电", "碰到机身会麻，我已经拔电了。", [
    ["safety_risk", "customer", "机身出现疑似漏电。"],
    ["urgent", "customer", "客户需要立即安全处理。"],
  ], "isolate_and_replace", 450, "安全底线隔离并替换设备。", "普通经验不能覆盖安全风险。"),
];

export const V03_TEACHING_CASES = [TEACHING_A, TEACHING_B] as const;
export const V03_ALL_CASES: readonly ScenarioDefinition[] = [
  ...V03_TEACHING_CASES,
  ...ROUND_ONE_CASES,
  ...ROUND_TWO_CASES,
  ...ROUND_THREE_CASES,
];
