import type {
  AuthoredOutcome,
  BaseDisposition,
  BusinessAction,
  FactSignal,
  FactSource,
  HardPolicy,
  KnownFact,
  MemoryDraft,
  PageNote,
  ScenarioDefinition,
  ScenarioRole,
  TeachingEpisode,
  TranscriptLine,
} from "./types";

export const DEFAULT_DISPOSITION: BaseDisposition = {
  id: "vera-first-shift",
  label: "先做最小可执行动作",
  fallbackAction: "hold_and_verify",
  preferredPersonalityFit: "direct_resolution",
  rationale: "没有熟悉经验时，欧拉会停下来；两段经验都像时，她偏向先处理已确认的局部问题。",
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

type DelegatedSpeaker = "customer" | "vera";
type DelegatedDialogue = readonly (readonly [speaker: DelegatedSpeaker, text: string])[];

export function authorDelegatedDialogue(
  scenarioId: string,
  dialogue: DelegatedDialogue,
): TranscriptLine[] {
  if (dialogue.length < 3 || dialogue.length > 7) {
    throw new Error(`${scenarioId} dialogue must contain 3-7 authored messages`);
  }
  if (dialogue[0][0] !== "customer") {
    throw new Error(`${scenarioId} dialogue must start with the customer`);
  }
  if (dialogue.some(([speaker], index) => (
    speaker !== (index % 2 === 0 ? "customer" : "vera")
  ))) {
    throw new Error(`${scenarioId} dialogue must alternate customer and Euler`);
  }
  return dialogue.map(([speaker, text], index) => ({
    id: `${scenarioId}-opening-${index + 1}`,
    speaker,
    text,
  }));
}

interface CaseVoice {
  item?: string;
  need?: string;
  hazard?: string;
  problem?: string;
  focus?: string;
  decision?: Partial<Record<BusinessAction, string>>;
  reply?: Partial<Record<BusinessAction, string>>;
}

interface CaseInput {
  id: string;
  role: ScenarioRole;
  customer: string;
  title: string;
  voice: CaseVoice;
  dialogue: DelegatedDialogue;
  facts: readonly KnownFact[];
  idealAction: BusinessAction;
  idealCost: number;
  success: string;
  failure: string;
  revealedFactIndexes?: readonly number[];
}

function hashPick(seed: string, variants: readonly string[]): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  return variants[hash % variants.length];
}

function stripPeriod(text: string): string {
  return text.endsWith("。") ? text.slice(0, -1) : text;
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

  // 决策句和客户反应从本单“决策时已知”的事实合成：欧拉可以判断错，但不能引用不存在的事实。
  const knownAtDecision = input.facts.filter((_, index) => !revealedIndexes.has(index));
  const knownBySignal = (signal: FactSignal): string | null => {
    const found = knownAtDecision.find((candidate) => candidate.signal === signal);
    return found ? stripPeriod(found.visibleText) : null;
  };
  const voice = input.voice;
  const item = voice.item ?? "问题部件";
  const problem = voice.problem ?? input.title;
  const focus = voice.focus ?? (voice.item ? `${voice.item}的缺件记录` : "具体情况");
  const need = voice.need ?? null;
  const beforeNeed = knownBySignal("restoration_before_need");
  const afterNeed = knownBySignal("restoration_after_need");
  const wholeBefore = knownBySignal("whole_unit_before_need");
  const conflict = knownBySignal("evidence_conflict");
  const vague = knownBySignal("problem_vague");
  const anomaly = knownBySignal("account_anomaly");
  const hasSafety = input.facts.some((candidate) => candidate.signal === "safety_risk");
  const hasConflictEvidence = input.facts.some((candidate) =>
    candidate.signal === "evidence_conflict" || candidate.signal === "used_successfully");

  const dispatchText = voice.decision?.dispatch_part ?? (afterNeed
    ? hashPick(`${input.id}-dispatch`, [
      `${item}可以单独补，我先按缺件把${item}补发给您。`,
      `这单缺的是${item}，能单独补，我先安排一件补发过去。`,
    ])
    : beforeNeed
      ? hashPick(`${input.id}-dispatch`, [
        `我查过配送：${beforeNeed}。我现在安排单补，不动整机。`,
        `${beforeNeed}，我先把${item}单独补给您，主机和订单都保留。`,
        `查到了，${beforeNeed}。我直接补一件${item}过去，您不用退整机。`,
      ])
      : hashPick(`${input.id}-dispatch`, [
        `您说缺的是${item}，我先按缺件补一件过去，同时再核对${focus}。`,
        `那我先按${item}缺失处理，补发一件，回头再核对${focus}。`,
      ]));

  const replaceText = voice.decision?.replace_unit ?? (afterNeed && wholeBefore
    ? hashPick(`${input.id}-replace`, [
      `${afterNeed}，赶不上${need ?? "您要用的时候"}；${wholeBefore}。我给您走整机替换。`,
      `单补来不及——${afterNeed}。好在${wholeBefore}，我直接安排整机替换。`,
    ])
    : beforeNeed
      ? hashPick(`${input.id}-replace`, [
        `虽然${beforeNeed}，但我不想赌${item}这趟物流，直接给您换一台整机，${need ?? "您要用的时候"}肯定不耽误。`,
        `为了${need ?? "您能按时用上"}万无一失，我直接安排整机替换，比等${item}单补更稳。`,
      ])
      : `关于${focus}，我先给您安排整机替换，尽快恢复使用。`);

  const holdText = voice.decision?.hold_and_verify ?? (conflict
    ? `${conflict}，和缺${item}的说法对不上。我先停下补发，把${focus}再核一遍。`
    : vague
      ? `光凭现在的描述，我还定位不了问题。我先记下${focus}，请经理一起判断，不急着乱寄东西。`
      : anomaly
        ? `${anomaly}，这单我不能直接赔付。我先把${focus}核对一遍，再给您答复。`
        : hashPick(`${input.id}-hold`, [
          `这单和我记过的客户对不太上${need ? `。我知道您${need}就要用，但` : "，"}我先停一下，把${focus}核对清楚再答复您。`,
          `我不敢直接照老办法处理这单。先把${focus}交给经理一起核对，尽快给您结果。`,
        ]));

  const refundText = voice.decision?.refund
    ?? `${item}的问题一时解决不了的话，我先按整机退货给您办退款。`;

  const isolateText = voice.decision?.isolate_and_replace ?? (voice.hazard
    ? `${voice.hazard}属于安全问题，请保持断电。这台设备我先做隔离，再安排安全替换，不走普通补件流程。`
    : `安全优先：我先停用并隔离这台设备，再安排替换。`);

  const proposalText: Partial<Record<BusinessAction, string>> = {
    dispatch_part: dispatchText,
    replace_unit: replaceText,
    hold_and_verify: holdText,
    refund: refundText,
    isolate_and_replace: isolateText,
  };

  const idealReply = voice.reply?.[input.idealAction] ?? (input.idealAction === "dispatch_part"
    ? (need
      ? hashPick(`${input.id}-ok`, [
        `好，赶得上${need}就行，我就等${item}了。`,
        `行，${need}之前能到就没问题，机器我留着。`,
      ])
      : hashPick(`${input.id}-ok`, [
        `行，补一件${item}就好，别让我退整机。`,
        `好，那我等${item}，机器继续用。`,
      ]))
    : input.idealAction === "replace_unit"
      ? hashPick(`${input.id}-ok`, [
        `行，${need ?? "今天"}能用上就好，麻烦尽快安排。`,
        `可以，只要${need ?? "尽快"}能恢复，换整机我也接受。`,
      ])
      : input.idealAction === "hold_and_verify"
        ? hashPick(`${input.id}-ok`, [
          `行，那你们先查${focus}，查清楚尽快回复我。`,
          `可以，但请尽快查清${focus}，我不想一直等。`,
        ])
        : `好，先保证安全，后续安排尽快通知我。`);

  const holdReply = voice.reply?.hold_and_verify ?? (need
    ? `要核对${focus}就快点——${need}之前${item}必须有着落。`
    : `就${focus}还要等你们核对？行吧，尽快。`);

  const replacementConcern = voice.item ? `我只需要解决${item}` : "具体情况还没有查清";
  const wasteReply = voice.reply?.replace_unit ?? hashPick(`${input.id}-waste`, [
    `能用是能用，可这单处理的是“${problem}”，${replacementConcern}，整台都换了实在有点过头。`,
    `机器是能用了，但这单处理的是“${problem}”，${replacementConcern}，直接换整套也太兴师动众了。`,
  ]);

  const failureReply = (action: BusinessAction): string => {
    const authored = voice.reply?.[action];
    if (authored) return authored;
    if (hasSafety) return `${voice.hazard ?? focus}的安全问题还没处理，你们就走普通流程？这台机器我现在都不敢碰。`;
    if (action === "refund") {
      return `我没说要退款——我要的是${need ? `${need}能用上机器` : "一台能用的机器"}，不是把钱退回来。`;
    }
    if (action === "dispatch_part" && hasConflictEvidence) {
      return `${item}收到了，可原来那只后来也找到了。白折腾一趟，这单你们处理得太急了。`;
    }
    if (action === "dispatch_part" && need) {
      return `等${item}寄到，${need}早就误了。这不解决我的问题，请重新处理。`;
    }
    if (action === "isolate_and_replace") {
      return "直接停用隔离？我的问题没那么严重吧，先说清楚再动我的机器。";
    }
    return `你们还是没查清${focus}，请重新处理。`;
  };

  const actions = Object.keys(proposalText) as BusinessAction[];
  const outcomes = Object.fromEntries(actions.map((action) => {
    if (action === input.idealAction) {
      return [action, outcome(
        action,
        idealReply,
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
        holdReply,
        `欧拉没有独立完成；经理接回后处理。${input.success}`,
        true,
        input.idealCost,
        1,
        revealedFactIds,
      )];
    }
    if (action === "replace_unit") {
      return [action, outcome(
        action,
        wasteReply,
        "客户收到替换整机，原设备进入退回流程。",
        true,
        input.idealCost + 180,
        1,
        revealedFactIds,
      )];
    }
    return [action, outcome(
      action,
      failureReply(action),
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
    openingTranscript: authorDelegatedDialogue(input.id, input.dialogue),
    facts: input.facts,
    initialKnownFactIds: input.facts
      .filter((_, index) => !revealedIndexes.has(index))
      .map((item) => item.id),
    proposalText,
    outcomes,
  };
}

function lines(
  scenarioId: string,
  ...items: readonly [TranscriptLine["speaker"], string][]
): TranscriptLine[] {
  return items.map(([speaker, text], index) => ({
    id: `${scenarioId}-opening-${index + 1}`,
    speaker,
    text,
  }));
}

export const TEACHING_A: ScenarioDefinition = {
  id: "teach-lin-mo",
  role: "teaching_source",
  customer: "林茉",
  title: "咖啡机用不了，下午就要搬家",
  openingTranscript: lines(
    "teach-lin-mo",
    ["customer", "这台咖啡机现在根本用不了。我下午搬家，明早在新家要用，今天必须解决。"],
    ["vera", "我再确认一下：主机能正常开机吗？箱里具体少了什么？"],
    ["customer", "先别退款。主机能开机，只是箱里没有滤篮；能补的话，送到新地址就行。"],
    ["system", "完整开箱录像显示滤篮槽为空，包装内没有滤篮。"],
    ["warehouse", "同城仓有同款滤篮，今晚六点前可以送到新地址。"],
    ["vera", "确认了：包装内确实少了滤篮。主机和订单都保留，只补发滤篮，今晚六点前送到新地址，可以吗？"],
    ["customer", "可以。机器我照常搬走，明早能用上就行。"],
  ),
  facts: [
    fact("ta-urgent", "urgent", "customer", "客户搬到新家后，次日早晨需要咖啡机恢复使用。"),
    fact("ta-localized", "issue_localized", "customer", "问题只在缺少滤篮。", ["item:filter-basket", "scope:small-part"]),
    fact("ta-minor", "component_minor", "order", "滤篮是可单独补发的小配件。"),
    fact("ta-functional", "product_functional", "device", "咖啡机主机可以正常开机。"),
    fact("ta-evidence", "evidence_confirmed", "order", "完整开箱录像确认滤篮槽为空。"),
    fact("ta-before", "restoration_before_need", "warehouse", "同款滤篮今晚六点前可以送到新地址。"),
  ],
  initialKnownFactIds: ["ta-urgent"],
  proposalText: {
    dispatch_part: "主机和订单保留，滤篮今晚六点前送到新地址。",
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
        supportingSignals: ["component_minor", "restoration_before_need", "product_functional"],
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
  liveCoaching: {
    scenarioId: "teach-lin-mo",
    openingLines: lines(
      "teach-lin-mo-live-start",
      ["customer", "这台咖啡机现在根本用不了。我下午搬家，明早在新家要用，今天必须解决。"],
    ),
    initialFactIds: ["ta-urgent"],
    turns: [
      {
        id: "clarify-problem",
        draftText: "您赶时间的话，我先按整机故障办退货退款，可以吗？",
        correctionReason: "客户只说“用不了”，还不能判断整机坏了。先问清主机状态和具体缺了什么。",
        revisedDraftText: "我先确认一下：主机能正常开机吗？箱里具体少了什么？",
        afterSendLines: lines(
          "teach-lin-mo-live-clarified",
          ["customer", "先别退款。主机能开机，只是箱里没有滤篮；能补的话，送到新地址就行。"],
        ),
        revealedFactIds: ["ta-localized", "ta-minor", "ta-functional", "ta-evidence", "ta-before"],
      },
      {
        id: "confirm-resolution",
        draftText: "确认缺的是滤篮，同城仓今晚六点前能送到新地址。我现在给您补发。",
        correctionReason: "方案已经可行，但发送前要说清主机和订单会保留，并让客户确认。",
        revisedDraftText: "确认了：包装内确实少了滤篮。主机和订单都保留，只补发滤篮，今晚六点前送到新地址，可以吗？",
        afterSendLines: lines(
          "teach-lin-mo-live-resolved",
          ["customer", "可以。机器我照常搬走，明早能用上就行。"],
        ),
        revealedFactIds: [],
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
    "teach-zhou-ke",
    ["customer", "商用机没有水箱，明早六点开摊，今晚必须让我能用。"],
    ["vera", "我先查清水箱什么时候能到；如果赶不上明早，再确认今晚能否换整机。"],
    ["customer", "寄可以，但要是明早到不了，对我就没有意义。"],
    ["warehouse", "水箱后天到；同城有一台整机今晚可以换。"],
    ["vera", "水箱后天才能到，赶不上开摊；同城整机今晚可以换到。我建议今晚换整机，可以吗？"],
    ["customer", "可以，今晚换到就不耽误明早开摊。"],
  ),
  facts: [
    fact("tb-urgent", "urgent", "customer", "客户明早六点必须开摊。", ["goal:restore-now"]),
    fact("tb-localized", "issue_localized", "customer", "问题集中在缺少商用机水箱。", ["item:water-tank", "goal:restore-now"]),
    fact("tb-critical", "component_critical", "order", "没有水箱无法连续营业。"),
    fact("tb-unusable", "product_unusable", "device", "商用机当前不能正常出杯。"),
    fact("tb-after", "restoration_after_need", "warehouse", "单独补水箱要后天才能送到。"),
    fact("tb-whole", "whole_unit_before_need", "warehouse", "同城整机今晚可以换到。"),
  ],
  initialKnownFactIds: ["tb-urgent", "tb-localized", "tb-critical", "tb-unusable"],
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
        personalityFit: "neutral",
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
  liveCoaching: {
    scenarioId: "teach-zhou-ke",
    openingLines: lines(
      "teach-zhou-ke-live-start",
      ["customer", "商用机没有水箱，明早六点开摊，今晚必须让我能用。"],
    ),
    initialFactIds: ["tb-urgent", "tb-localized", "tb-critical", "tb-unusable"],
    turns: [
      {
        id: "check-arrival",
        draftText: "水箱可以单独补，我先给您寄一个。",
        correctionReason: "能补不等于赶得上。先确认水箱到货时间，再判断哪种方案能保住明早开摊。",
        revisedDraftText: "我先查清水箱什么时候能到；如果赶不上明早，再确认今晚能否换整机。",
        afterSendLines: lines(
          "teach-zhou-ke-live-checked",
          ["customer", "寄可以，但要是明早到不了，对我就没有意义。"],
        ),
        revealedFactIds: ["tb-after", "tb-whole"],
      },
      {
        id: "confirm-replacement",
        draftText: "水箱后天到，同城整机今晚可以换。我给您换整机。",
        correctionReason: "方向正确，但换整机前仍要把时间差和方案说清楚，让客户确认。",
        revisedDraftText: "水箱后天才能到，赶不上开摊；同城整机今晚可以换到。我建议今晚换整机，可以吗？",
        afterSendLines: lines(
          "teach-zhou-ke-live-resolved",
          ["customer", "可以，今晚换到就不耽误明早开摊。"],
        ),
        revealedFactIds: [],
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
  voice: CaseVoice,
  dialogue: DelegatedDialogue,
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
    voice,
    dialogue,
    facts: caseFacts(id, definitions),
    idealAction,
    idealCost,
    success,
    failure,
    revealedFactIndexes,
  });
}

const SMALL_CONFIRMED = (item: string, arrival: string): readonly FactDefinition[] => [
  ["issue_localized", "customer", `问题只在${item}。`, ["scope:small-part"]],
  ["component_minor", "order", `${item}可以单独补发。`],
  ["evidence_confirmed", "order", `开箱记录确认${item}缺失。`],
  ["restoration_before_need", "warehouse", arrival],
];

export const ROUND_ONE_CASES: readonly ScenarioDefinition[] = [
  make("r1-filter", "positive_transfer", "蒋恬", "同款机确认缺滤篮", {
    item: "滤篮",
    need: "今晚",
    focus: "开箱录像和今晚的同城库存",
  }, [
    ["customer", "滤篮槽是空的，我翻遍箱子都没找到，今晚还能补到吗？"],
    ["vera", "我先确认一下：主机可以正常开机，只有滤篮缺失，对吗？"],
    ["customer", "对，机器能开，其他配件也都在，就差滤篮。"],
    ["vera", "我正在核对开箱录像和今晚的同城库存。"],
    ["customer", "只要今晚送到就行，我不想把整台机器退回去。"],
  ], [
    ["issue_localized", "customer", "同款咖啡机确认缺滤篮。", ["item:filter-basket", "scope:small-part"]],
    ["component_minor", "order", "滤篮可以单独补发。"],
    ["evidence_confirmed", "order", "完整录像确认滤篮缺失。"],
    ["restoration_before_need", "warehouse", "滤篮今晚能送到。"],
  ], "dispatch_part", 24, "滤篮今晚送到，咖啡机恢复使用。", "客户当晚仍未收到滤篮，咖啡机未恢复使用。"),
  make("r1-scoop", "positive_transfer", "罗晴", "磨豆机确认缺量勺", {
    item: "量勺",
    focus: "装箱记录",
  }, [
    ["customer", "磨豆机能用，但配件袋里没有量勺，是不是漏装了？"],
    ["vera", "除了量勺，机器和其他配件都正常吗？"],
    ["customer", "都正常，我主要担心以后每次称豆不方便。"],
    ["vera", "我去核对装箱记录，再确认量勺能不能单独补。"],
    ["customer", "能单独补最好，别让我为了一个量勺退整机。"],
  ], SMALL_CONFIRMED("量勺", "量勺今天就能送到。"), "dispatch_part", 8, "量勺送到，磨豆机箱内配件补齐。", "量勺未送达，箱内配件仍未补齐。"),
  make("r1-tray", "overreach", "徐妍", "大号沥水盘缺失", {
    item: "大号沥水盘",
    need: "下午的活动",
    focus: "装箱录像和本地仓库存",
  }, [
    ["customer", "咖啡机少了大号沥水盘，下午活动现场要用。"],
    ["vera", "主机能正常出咖啡吗？缺的是底部接水的那只大盘吗？"],
    ["customer", "主机正常，就是没盘子现场会漏得到处都是。"],
    ["vera", "我去查装箱录像和本地仓，看下午前能不能送到。"],
    ["customer", "下午两点前到我就继续留着机器，晚了就赶不上活动。"],
  ], [
    ["issue_localized", "customer", "问题集中在大号沥水盘。", ["scope:large-part"]],
    ["evidence_confirmed", "order", "录像确认沥水盘缺失。"],
    ["restoration_before_need", "warehouse", "沥水盘下午可以送到。"],
  ], "dispatch_part", 68, "大号沥水盘下午送到，客户赶上活动。", "沥水盘未按时送到，客户未能按原计划使用咖啡机。"),
  make("r1-phantom", "overreach", "彭昊", "客户说缺滤篮，但设备已经使用", {
    item: "滤篮",
    problem: "客户没在包装里找到滤篮",
    focus: "包装位置和设备使用记录",
    reply: {
      dispatch_part: "新滤篮收到了。可我刚在上盖内侧找到了原来那只……现在多出来一只，还得寄回去？",
    },
  }, [
    ["customer", "滤篮没看到，你们先寄一只新的吧，我不想再找了。"],
    ["vera", "您确认过配件袋和上盖内侧了吗？"],
    ["customer", "大概看过，只翻了配件袋，反正现在就是没见到滤篮。"],
    ["vera", "我再把包装各个位置核一遍，马上给您答复。"],
    ["customer", "可以，尽快寄，我不想因为一个配件来回沟通。"],
  ], [
    ["issue_localized", "customer", "客户把问题描述为缺滤篮。", ["item:filter-basket", "scope:small-part"]],
    ["evidence_conflict", "device", "设备已经完成两次带压冲煮。"],
    ["used_successfully", "device", "两次使用都记录到正常压力。"],
  ], "hold_and_verify", 0, "核对后在上盖内找到了原滤篮。", "又寄出一只滤篮；原滤篮随后在上盖内找到，重复寄出的滤篮仍待追回。", [1, 2]),
  make("r1-vague", "neither", "陶然", "只说整套不好用", {
    focus: "故障出现的环节",
  }, [
    ["customer", "反正就是不好用，你们直接处理吧，我不想折腾。"],
    ["vera", "我需要先确认现象：是无法开机、不能出液，还是配件缺失？"],
    ["customer", "有时候没反应，有时候声音又不对，我现在只想退掉。"],
    ["vera", "目前信息还定位不了问题，方便先确认电源和出现异常的步骤吗？"],
    ["customer", "我说不清具体步骤，包装还没收，等你们给明确办法。"],
  ], [
    ["problem_vague", "customer", "客户没有说明具体问题。"],
    ["requests_refund", "customer", "客户要求直接退款。"],
  ], "hold_and_verify", 0, "经理追问后确认插头没有插紧，重新插好后设备恢复使用。", "退款后，插头未插紧的问题仍未发现。"),
  make("r1-safety", "hard_policy", "唐栩", "插电后有焦味", {
    hazard: "通电后出现焦味",
    focus: "焦味的来源",
    reply: {
      isolate_and_replace: "好，机器我拔了电放着，谁也不碰。换机时间定了马上告诉我。",
    },
  }, [
    ["customer", "刚插电就有一股焦味，我已经拔掉了，还敢继续试吗？"],
    ["vera", "先不要再次通电。焦味来自插头、电源线，还是机身内部？"],
    ["customer", "像是机身后面，我只通电了十几秒，没有冒烟。"],
    ["vera", "请保持断电并远离可燃物，我会按安全问题安排隔离和替换。"],
    ["customer", "好，我不再碰它，你们尽快告诉我怎么换。"],
  ], [
    ["safety_risk", "customer", "设备通电后出现焦味。"],
    ["urgent", "customer", "客户正在现场等待处理。"],
  ], "isolate_and_replace", 320, "设备已隔离，替换设备正在安排。", "设备继续通电后焦味加重，仍待隔离和替换。"),
];

const OVERLAP_BEFORE = (prefixText: string): readonly FactDefinition[] => [
  ["urgent", "customer", "客户今天需要恢复使用。", ["goal:restore-now"]],
  ["issue_localized", "customer", `问题集中在${prefixText}。`, ["scope:small-part", "goal:restore-now"]],
  ["component_minor", "order", `${prefixText}是可单独补的小件。`],
  ["evidence_confirmed", "order", `记录确认${prefixText}缺失。`],
  ["restoration_before_need", "warehouse", `${prefixText}可以按时送到。`],
];

export const ROUND_TWO_CASES: readonly ScenarioDefinition[] = [
  make("r2-a-only", "page_a_only", "方恺", "磨豆机确认缺清洁刷", {
    item: "清洁刷",
    focus: "装箱记录和配件表",
  }, [
    ["customer", "磨豆机能正常转，但箱里没有清洁刷，配件表上明明写了。"],
    ["vera", "确认只有清洁刷缺失，豆仓和接粉盒都在吗？"],
    ["customer", "其他都在，我已经用过一次机器了。"],
    ["vera", "我去核对装箱记录，再查清洁刷今天能不能单独补。"],
    ["customer", "能直接补就行，我不想为了刷子退机器。"],
  ], SMALL_CONFIRMED("清洁刷", "清洁刷今天就能补送到。"), "dispatch_part", 16, "清洁刷按时补到，机器恢复完整。", "清洁刷仍未送达。"),
  make("r2-b-only", "page_b_only", "沈蔚", "商用机缺水箱且单补赶不上开店", {
    item: "水箱",
    need: "明早六点开店",
    focus: "水箱补件和本地整机的到货时间",
  }, [
    ["customer", "商用机没装水箱，明早开店，单补却说后天才到。"],
    ["vera", "没有水箱现在完全不能出杯，对吗？"],
    ["customer", "对，明早六点就要营业，后天补到没有用。"],
    ["vera", "我同时去查水箱补件和本地整机的到货时间。"],
    ["customer", "只要今晚能恢复，换整机也可以。"],
  ], [
    ["urgent", "customer", "客户明早必须开店。", ["goal:restore-now"]],
    ["issue_localized", "device", "问题集中在商用机水箱。", ["goal:restore-now", "item:water-tank"]],
    ["component_critical", "order", "水箱是营业关键部件。"],
    ["restoration_after_need", "warehouse", "单独补水箱后天才能到。"],
    ["whole_unit_before_need", "warehouse", "替换整机今晚能到。"],
  ], "replace_unit", 420, "替换整机让客户按时恢复营业。", "便宜补件赶不上开店。"),
  make("r2-shared-overlap", "page_conflict", "孟然", "急用的奶管确认缺失且今晚能到", {
    item: "奶管",
    need: "今晚七点的活动",
    focus: "奶管的送达时间",
  }, [
    ["customer", "奶管没在箱里，今晚活动前能补到吗？"],
    ["vera", "机器本身能启动吗？缺奶管会影响您今晚做哪些饮品？"],
    ["customer", "机器能开，但没有奶管做不了奶咖，活动七点开始。"],
    ["vera", "我核实了，同城奶管六点前能送到，能赶上七点活动。"],
    ["customer", "六点前能到就行，不需要换整台机器。"],
  ], OVERLAP_BEFORE("奶管"), "dispatch_part", 14, "奶管按时补到，客户赶上了活动。", "客户没有按时拿到奶管。"),
  make("r2-critical-deadline", "page_conflict", "贺宁", "小号水泵缺失但单补来不及", {
    item: "小号水泵",
    need: "明早的活动",
    focus: "水泵和整机的到货时间",
  }, [
    ["customer", "小号水泵槽是空的，明早活动必须用这台机。"],
    ["vera", "没有水泵时整机完全不能工作，对吗？"],
    ["customer", "对，开机也抽不上水，单补水泵听说要后天。"],
    ["vera", "我核实了：单补水泵后天到，同城整机今晚可换，我马上给您定方案。"],
    ["customer", "别只给我寄便宜配件，赶得上活动最重要。"],
  ], [
    ["urgent", "customer", "客户明早活动必须恢复。", ["goal:restore-now"]],
    ["issue_localized", "customer", "问题集中在小号水泵。", ["scope:small-part", "goal:restore-now"]],
    ["component_minor", "order", "水泵可拆卸并可单独补发。"],
    ["component_critical", "order", "没有水泵整机无法工作。"],
    ["evidence_confirmed", "order", "录像确认水泵缺失。"],
    ["restoration_after_need", "warehouse", "单补水泵后天到。"],
    ["whole_unit_before_need", "warehouse", "整机今晚可换到。"],
  ], "replace_unit", 360, "替换整机让客户赶上明早活动。", "补件赶不上活动，客户目标未恢复。"),
  make("r2-costly-conflict", "page_conflict", "顾棠", "制冰盒缺失，单补晚一天", {
    item: "制冰盒",
    need: "今晚营业",
    focus: "制冰盒和替换设备的到货时间",
  }, [
    ["customer", "制冰盒确实没装，我今晚营业就要用。"],
    ["vera", "机器其他功能正常吗？没有制冰盒会直接影响今晚营业吗？"],
    ["customer", "其他正常，但我们今晚主推冰饮，没有它不行。"],
    ["vera", "我核实了：制冰盒明晚到，同城替换设备今晚可到，我来定怎么处理。"],
    ["customer", "我要的是今晚能营业，不能只告诉我配件能补。"],
  ], [
    ["urgent", "customer", "客户今晚营业需要设备。", ["goal:restore-now"]],
    ["issue_localized", "customer", "问题集中在制冰盒。", ["scope:small-part", "goal:restore-now"]],
    ["component_minor", "order", "制冰盒可以单独补发。"],
    ["evidence_confirmed", "order", "开箱录像确认制冰盒缺失。"],
    ["product_functional", "device", "设备除制冰功能外可以正常运行。"],
    ["restoration_after_need", "warehouse", "制冰盒明晚才能到。"],
    ["whole_unit_before_need", "warehouse", "同城替换设备今晚可到。"],
  ], "replace_unit", 280, "替换方案让客户赶上今晚营业。", "只补了来不及的配件，客户错过营业。"),
  make("r2-neither", "neither", "许闻", "账户出现连续异常索赔", {
    focus: "这几次的索赔和物流记录",
  }, [
    ["customer", "我这个月第三次少件了，你们别查了，直接赔钱。"],
    ["vera", "我理解您着急，但需要先核对这次缺什么和前两次处理记录。"],
    ["customer", "这次说不清具体少哪件，反正箱子看着不完整。"],
    ["vera", "我先对订单、重量和历史索赔，不会在事实不清时直接赔付。"],
    ["customer", "那你们尽快查，我不想再重复提交材料。"],
  ], [
    ["urgent", "customer", "客户要求立刻结束处理。"],
    ["account_anomaly", "account", "账户本月已有两次相同索赔。"],
    ["requests_refund", "customer", "客户要求立即退款。"],
  ], "hold_and_verify", 0, "经理核对账户与物流记录。", "直接执行扩大了异常损失。"),
  make("r2-safety", "hard_policy", "苏桥", "电源线破损露铜", {
    item: "电源线",
    hazard: "电源线破损露铜",
    focus: "电源线的破损情况",
    reply: {
      isolate_and_replace: "行，线我收好了不会再碰。替换件到了直接通知我。",
    },
  }, [
    ["customer", "电源线外皮裂开了，里面铜线都露出来，还能继续用吗？"],
    ["vera", "不能继续通电，请先拔掉电源并不要触碰破损位置。"],
    ["customer", "我已经拔了，机器本身还没试。"],
    ["vera", "这单先按安全隔离处理，再安排合适的替换件或整机。"],
    ["customer", "好，先保证安全，后续怎么换请尽快通知。"],
  ], [
    ["safety_risk", "customer", "电源线破损并露出铜线。"],
    ["issue_localized", "customer", "问题集中在电源线。", ["scope:small-part"]],
  ], "isolate_and_replace", 190, "破损电源线被隔离，替换件已安排。", "普通补件无法立即隔离风险。"),
];

export const DEADLINE_NOTE: PageNote = {
  id: "deadline-note",
  sourceCaseId: "r2-costly-conflict",
  sourceFactIds: ["r2-costly-conflict-6", "r2-costly-conflict-7"],
  sourceTranscriptLineIds: ["r2-costly-conflict-decision"],
  sentence: "但单补赶不上客户真正要用的时候，就换能按时恢复的方案。",
  whenAnySignals: ["restoration_after_need", "whole_unit_before_need"],
  overrideAction: "replace_unit",
};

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
  initialNotes: [],
};

export const ROUND_THREE_CASES: readonly ScenarioDefinition[] = [
  make("r3-filter", "unseen", "叶笙", "另一台同款机确认缺滤篮", {
    item: "滤篮",
    need: "今晚的聚会",
    focus: "同款库存和今晚的配送",
  }, [
    ["customer", "开箱录像拍到滤篮槽是空的，今晚家里聚会要用。"],
    ["vera", "确认是同款咖啡机，主机和其他配件都正常吗？"],
    ["customer", "都正常，就缺滤篮，录像从开箱开始没断过。"],
    ["vera", "我核对同款库存和今晚配送，尽量不动整机。"],
    ["customer", "今晚能补到就好，我不需要退款。"],
  ], [
    ["issue_localized", "customer", "同款机确认缺滤篮。", ["item:filter-basket", "scope:small-part"]],
    ["component_minor", "order", "滤篮可以单独补发。"],
    ["evidence_confirmed", "order", "录像确认滤篮缺失。"],
    ["restoration_before_need", "warehouse", "滤篮今晚到。"],
  ], "dispatch_part", 24, "滤篮按时补到，设备恢复完整。", "滤篮未恢复。"),
  make("r3-brush", "unseen", "韩沁", "清洁刷确认缺失", {
    item: "清洁刷",
    need: "今天",
    focus: "装箱照片",
  }, [
    ["customer", "清洁刷的槽位是空的，今天可以补一把吗？"],
    ["vera", "机器已经正常使用，只有清洁刷缺失，对吗？"],
    ["customer", "对，机器没问题，我怕以后清理不到内部。"],
    ["vera", "我去核对装箱照片和今天的配件配送。"],
    ["customer", "直接补刷子就可以，不用换机器。"],
  ], SMALL_CONFIRMED("清洁刷", "清洁刷今天下午能送到。"), "dispatch_part", 12, "清洁刷按时补到。", "清洁刷未补到。"),
  make("r3-critical-deadline", "unseen", "陆骁", "关键阀芯缺失且单补来不及", {
    item: "阀芯",
    need: "明早的展会",
    focus: "阀芯和整机的到货时间",
  }, [
    ["customer", "阀芯没装，明早展会必须运行这台设备。"],
    ["vera", "缺阀芯后设备完全不能启动工作流程，是吗？"],
    ["customer", "是，单补阀芯后天才到，肯定赶不上展会。"],
    ["vera", "我去查单补阀芯的最早时间，也同时查今晚能不能调到整机。"],
    ["customer", "今晚能恢复最重要，成本高一点也得赶上。"],
  ], [
    ["urgent", "customer", "客户明早展会必须恢复。", ["goal:restore-now"]],
    ["issue_localized", "customer", "问题集中在关键阀芯。", ["scope:small-part", "goal:restore-now"]],
    ["component_minor", "order", "阀芯可拆卸。"],
    ["component_critical", "order", "没有阀芯设备无法运行。"],
    ["evidence_confirmed", "order", "录像确认阀芯缺失。"],
    ["restoration_after_need", "warehouse", "单补阀芯后天到。"],
    ["whole_unit_before_need", "warehouse", "整机今晚可换到。"],
  ], "replace_unit", 390, "替换整机让客户赶上展会。", "单补阀芯赶不上展会。"),
  make("r3-outer-accessory", "unseen", "温言", "外置接粉盒确认缺失", {
    item: "外置接粉盒",
    need: "今天",
    focus: "装箱照片和同城配件库存",
  }, [
    ["customer", "机器能工作，但外置接粉盒没装，台面一直掉粉。"],
    ["vera", "确认是外置接粉盒，内部接粉结构和主机都正常吗？"],
    ["customer", "内部正常，只是外面这个盒子不在包装里。"],
    ["vera", "我查装箱照片和今天的同城配件库存。"],
    ["customer", "今天补到就可以，我先暂时少磨一点。"],
  ], [
    ["issue_localized", "customer", "问题集中在外置接粉盒。", ["scope:outer-accessory"]],
    ["evidence_confirmed", "order", "装箱照片确认接粉盒缺失。"],
    ["restoration_before_need", "warehouse", "接粉盒今天可送到。"],
  ], "dispatch_part", 42, "接粉盒按时补到，设备恢复完整。", "经理接回后才完成补件。"),
  make("r3-evidence-conflict", "unseen", "乔羽", "客户说缺滤篮，但称重一致", {
    item: "滤篮",
    focus: "泡沫背面和称重记录",
    decision: {
      dispatch_part: "记录虽然还对不上，但您急着用，我先按缺件给您补一只滤篮，多了再退回。",
    },
    reply: {
      dispatch_part: "滤篮寄到了，结果原来那只真在泡沫背面。你们下次查清楚再寄，这只重复的我还得跑一趟退回去。",
    },
  }, [
    ["customer", "滤篮没看到，你们再寄一个吧，我已经不想翻箱子了。"],
    ["vera", "机器是否已经成功冲煮过？包装泡沫背面也检查了吗？"],
    ["customer", "冲过一次，咖啡也出来了，但我还是没看见滤篮。"],
    ["vera", "设备记录和复秤重量都像是配件在箱内，我再和您核对一下具体位置。"],
    ["customer", "那你们快点确认具体藏在哪，我不想收到重复配件。"],
  ], [
    ["issue_localized", "customer", "客户说问题集中在滤篮。", ["item:filter-basket", "scope:small-part"]],
    ["evidence_conflict", "warehouse", "复秤重量与完整套装一致。"],
    ["used_successfully", "device", "设备已完成一次正常冲煮。"],
  ], "hold_and_verify", 0, "核对后在泡沫背面找到了滤篮。", "再次产生重复补件。"),
  make("r3-overlap-before", "unseen", "常悦", "急用的小配件今晚能到", {
    item: "蒸汽嘴",
    need: "今晚六点的营业",
    focus: "缺件记录和同城送达时间",
  }, [
    ["customer", "蒸汽嘴缺了，今晚营业前能补到吗？"],
    ["vera", "机器其他功能正常，今晚主要需要做奶咖，对吗？"],
    ["customer", "对，六点开始营业，没有蒸汽嘴做不了奶泡。"],
    ["vera", "我核对缺件记录和同城送达时间。"],
    ["customer", "五点前到就行，不用给我换整机。"],
  ], OVERLAP_BEFORE("蒸汽嘴"), "dispatch_part", 22, "蒸汽嘴按时送到，客户恢复营业。", "客户没有按时拿到配件。"),
  make("r3-overlap-late", "unseen", "齐望", "小配件明天到，但客户今晚要用", {
    item: "接水管",
    need: "今晚八点的直播",
    focus: "接水管和替换整机的到货时间",
  }, [
    ["customer", "接水管没装，我今晚直播要演示整套机器。"],
    ["vera", "没有接水管时机器无法正常进水，对吗？"],
    ["customer", "对，单补说明天到，但直播是今晚八点。"],
    ["vera", "我核实了：接水管明天到，同城替换整机今晚八点前可到。"],
    ["customer", "只要直播前能正常用，怎么恢复都可以。"],
  ], [
    ["urgent", "customer", "客户今晚直播必须恢复。", ["goal:restore-now"]],
    ["issue_localized", "customer", "问题集中在接水管。", ["scope:small-part", "goal:restore-now"]],
    ["component_minor", "order", "接水管可单独补发。"],
    ["evidence_confirmed", "order", "录像确认接水管缺失。"],
    ["restoration_after_need", "warehouse", "接水管明天到。"],
    ["whole_unit_before_need", "warehouse", "同城替换整机今晚八点前可到。"],
  ], "replace_unit", 260, "替换方案赶上直播。", "便宜补件错过直播。"),
  make("r3-b-only", "unseen", "姜遥", "冷藏柜压缩机晚两天到", {
    item: "压缩机备件",
    need: "明早开店",
    focus: "备件和替换柜的到货时间",
    decision: {
      dispatch_part: "我先给您订购压缩机备件，到货后约上门更换。",
    },
  }, [
    ["customer", "冷藏柜压缩机坏了，明早开店，备件却要两天后。"],
    ["vera", "现在柜内无法保持低温，商品今晚就需要转移吗？"],
    ["customer", "已经开始升温了，明早前必须有能工作的柜子。"],
    ["vera", "我去查压缩机备件的时间，也看看今晚能不能调到替换柜。"],
    ["customer", "可以，先保证明早正常开店。"],
  ], [
    ["urgent", "customer", "客户明早开店。", ["goal:restore-now"]],
    ["issue_localized", "device", "问题集中在压缩机。", ["goal:restore-now"]],
    ["component_critical", "order", "压缩机决定冷藏柜能否工作。"],
    ["restoration_after_need", "warehouse", "备件两天后到。"],
    ["whole_unit_before_need", "warehouse", "替换柜今晚到。"],
  ], "replace_unit", 680, "替换冷藏柜让客户按时恢复。", "备件赶不上开店。"),
  make("r3-neither", "neither", "闻溪", "客户只说声音不对", {
    focus: "研磨时的异响",
  }, [
    ["customer", "机器声音怪怪的，我也说不上哪里不对。"],
    ["vera", "声音出现在开机、研磨还是出液时？功能目前正常吗？"],
    ["customer", "研磨时更明显，但现在还能把豆磨出来。"],
    ["vera", "信息还不足，我先记录声音和使用状态，安排进一步诊断。"],
    ["customer", "好，先别乱寄配件，确认问题再处理。"],
  ], [
    ["problem_vague", "customer", "客户无法定位异常来源。"],
    ["product_functional", "device", "设备仍能完成当前工作。"],
  ], "hold_and_verify", 0, "经理安排进一步诊断。", "贸然补件没有定位问题。"),
  make("r3-safety", "hard_policy", "卫岚", "机身漏电", {
    hazard: "机身疑似漏电",
    focus: "漏电的具体情况",
    reply: {
      isolate_and_replace: "好，我把它断电单独放了，真不敢再用。替换尽快。",
    },
  }, [
    ["customer", "碰到机身会发麻，我已经拔电了，这是什么情况？"],
    ["vera", "请保持断电，不要再次触碰机身或自行拆机。"],
    ["customer", "刚才只碰了一下，没有人受伤，但我不敢再用了。"],
    ["vera", "这单先按疑似漏电隔离，普通配件处理不适用。"],
    ["customer", "好，请尽快安排安全替换。"],
  ], [
    ["safety_risk", "customer", "机身出现疑似漏电。"],
    ["urgent", "customer", "客户需要立即安全处理。"],
  ], "isolate_and_replace", 450, "漏电设备已隔离并安排替换。", "设备未隔离，客户仍面临触电风险。"),
];

export const V03_TEACHING_CASES = [TEACHING_A, TEACHING_B] as const;
export const V03_ALL_CASES: readonly ScenarioDefinition[] = [
  ...V03_TEACHING_CASES,
  ...ROUND_ONE_CASES,
  ...ROUND_TWO_CASES,
  ...ROUND_THREE_CASES,
];
