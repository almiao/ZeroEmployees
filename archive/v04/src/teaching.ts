import type {
  AftersalesAction,
  EvidenceKind,
  ExperienceOption,
  ExperiencePage,
  ExperienceScope,
  GuidedTeachingChoices,
  ProblemKind,
} from "./types";

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

export type GuidedCaseId = "t01" | "t05";

const GUIDED_RESTATEMENTS: Readonly<Record<
  GuidedCaseId,
  Readonly<Partial<Record<AftersalesAction, string>>>
>> = deepFreeze({
  t01: {
    reship_part: "我理解你先确认标准套装确实缺少充电器，再只补发缺件，避免让客户整机换货。要把这条处理原则记下来吗？",
    price_protect: "我理解你确认了缺件，但选择让客户自行购买并补偿费用。我要把这个处理边界记下来吗？",
    replace: "我理解你确认缺件后选择了整机换新，而不是只补发配件。我要把这个处理尺度记下来吗？",
  },
  t05: {
    remote_guide: "我理解你核对了 Buds 序列号、旧手机绑定和当前报错，再指导客户解除旧绑定并重新配对。要把这条处理原则记下来吗？",
    onsite_service: "我理解你核对了 Buds 身份和账号绑定，但远程仍无法恢复，因此选择安排线下检测。我要把这个处理边界记下来吗？",
    replace: "我理解你核对了 Buds 身份和账号绑定后仍选择换新。我要把这个处理尺度记下来吗？",
  },
});

export function guidedRestatementFor(
  caseId: GuidedCaseId,
  action: AftersalesAction,
): string {
  return GUIDED_RESTATEMENTS[caseId][action] ??
    "我理解了你这次查看的资料和最终处置。要把这条处理原则记下来吗？";
}

type GuidedQuestionId = "scope" | "ladder" | "spend";

interface ScopeAnswer {
  readonly id: string;
  readonly label: string;
  readonly scope: ExperienceScope;
  readonly problemKinds: readonly ProblemKind[];
  readonly requiredEvidence: readonly EvidenceKind[];
  readonly requiredFlags: readonly string[];
  readonly clause: string;
  readonly doExample: string;
}

interface LadderAnswer {
  readonly id: string;
  readonly label: string;
  readonly actionLadder: readonly AftersalesAction[];
  readonly clause: string;
}

interface SpendAnswer {
  readonly id: string;
  readonly label: string;
  readonly cap: number;
}

interface ExceptionRule {
  readonly id: string;
  readonly escalationFlags: readonly string[];
  readonly clause: string;
  readonly askExample: string;
}

interface CritiqueContent {
  readonly id: string;
  readonly lineIndex: number;
  readonly label: string;
  readonly reply: string;
  readonly firstQuestion: "scope" | "ladder";
  readonly defaults: {
    readonly scope: string;
    readonly ladder: string;
    readonly exception: string;
  };
}

interface GuidedCaseContent {
  readonly scopePrompt: string;
  readonly ladderPrompt: string;
  readonly spendPrompt: string;
  readonly scopeAnswers: readonly ScopeAnswer[];
  readonly ladderAnswers: readonly LadderAnswer[];
  readonly spendAnswers: readonly SpendAnswer[];
  readonly exceptions: readonly ExceptionRule[];
  readonly critiques: readonly CritiqueContent[];
}

const GUIDED_CONTENT: Readonly<Record<GuidedCaseId, GuidedCaseContent>> = deepFreeze({
  t01: {
    scopePrompt: "明白。那这条规矩我管多宽？",
    ladderPrompt: "记住了。那具体怎么动手？",
    spendPrompt: "好。那钱呢，多少以内我自己定？",
    scopeAnswers: [
      {
        id: "only_this",
        label: "就管 X7 标准版缺充电套装，别的先来问我",
        scope: "exact",
        problemKinds: ["delivery"],
        requiredEvidence: ["order", "photo"],
        requiredFlags: ["item_charging_kit", "confirmed_missing_part"],
        clause: "澜川 X7 标准版确认缺充电套装时",
        doExample: "X7 标准版开箱确认缺充电套装，我补发原装套装。",
      },
      {
        id: "small_parts",
        label: "所有确认缺小件的都按这个来",
        scope: "bounded",
        problemKinds: ["delivery"],
        requiredEvidence: ["order", "photo"],
        requiredFlags: ["confirmed_missing_part"],
        clause: "确认缺少能单独补发的小件时",
        doExample: "客户确认澜川 Air 少了原装数据线，我核对记录后补发数据线。",
      },
      {
        id: "any_claim",
        label: "客户说少了东西就按这个办",
        scope: "broad",
        problemKinds: ["delivery"],
        requiredEvidence: ["customer"],
        requiredFlags: [],
        clause: "客户说交付内容不完整时",
        doExample: "客户说少了东西，我不再等证据，先安排补齐。",
      },
    ],
    ladderAnswers: [
      {
        id: "part_only",
        label: "补对应的件就行，别的不动",
        actionLadder: ["reship_part"],
        clause: "我会补上对应的件，不动整机",
      },
      {
        id: "part_then_check",
        label: "补件为主，记录对不上就先核验",
        actionLadder: ["reship_part", "verify"],
        clause: "我会先补件，记录对不上就先核验",
      },
      {
        id: "fastest",
        label: "补件、召回、换新，哪个快用哪个",
        actionLadder: ["reship_part", "recall_and_reship", "replace"],
        clause: "我会在补件、召回和换新里选最快的",
      },
    ],
    spendAnswers: [
      { id: "low", label: "¥60 以内你自己办", cap: 60 },
      { id: "mid", label: "¥100 以内你自己办", cap: 100 },
      { id: "high", label: "¥300 以内你自己办", cap: 300 },
    ],
    exceptions: [
      {
        id: "strict",
        escalationFlags: ["evidence_conflict", "repeat_aftersales"],
        clause: "证据对不上或同一客户再次售后，我先来问你",
        askExample: "开箱照片和出库记录对不上，我先来问你。",
      },
      {
        id: "safety_only",
        escalationFlags: ["safety_risk"],
        clause: "只有涉及安全我才来问你",
        askExample: "只要不涉及安全，我就自己处理完再汇报。",
      },
    ],
    critiques: [
      {
        id: "records",
        lineIndex: 1,
        label: "先核对订单和开箱证据，再决定怎么处理",
        reply: "明白，动手前先把订单和开箱证据对上，对不上就不急着处理。",
        firstQuestion: "scope",
        defaults: { scope: "small_parts", ladder: "part_only", exception: "strict" },
      },
      {
        id: "parts",
        lineIndex: 3,
        label: "确认缺的是可单独寄送的原装配件，就只补件",
        reply: "记住了，确认缺的是能单独补的件，就补件，不动整机。",
        firstQuestion: "ladder",
        defaults: { scope: "small_parts", ladder: "part_then_check", exception: "strict" },
      },
      {
        id: "speed",
        lineIndex: 3,
        label: "优先让客户尽快拿到缺少的东西",
        reply: "好，这类问题我以让客户尽快用上为先。",
        firstQuestion: "scope",
        defaults: { scope: "small_parts", ladder: "fastest", exception: "safety_only" },
      },
    ],
  },
  t05: {
    scopePrompt: "明白。那这条规矩我管多宽？",
    ladderPrompt: "记住了。那处理的先后顺序是？",
    spendPrompt: "好。那钱呢，多少以内我自己定？",
    scopeAnswers: [
      {
        id: "only_this",
        label: "就管这款 Buds 被旧手机占用，别的先来问我",
        scope: "exact",
        problemKinds: ["usability"],
        requiredEvidence: ["device", "customer"],
        requiredFlags: ["buds_pairing", "configuration_issue"],
        clause: "澜川 Buds 因仍绑定旧手机而无法配对时",
        doExample: "澜川 Buds 仍绑定旧手机，我远程带着解除绑定并重新配对。",
      },
      {
        id: "install_fail",
        label: "所有手机、配件连接失败的都算",
        scope: "bounded",
        problemKinds: ["usability"],
        requiredEvidence: ["device", "customer"],
        requiredFlags: ["installation_or_connection_failure"],
        clause: "手机或配件连接失败时",
        doExample: "澜川手环连不上 X7，我先核对账号、权限和报错再带着做。",
      },
      {
        id: "any_claim",
        label: "客户说不能正常用就管",
        scope: "broad",
        problemKinds: ["usability", "quality"],
        requiredEvidence: ["customer"],
        requiredFlags: [],
        clause: "客户说商品不能正常使用时",
        doExample: "客户说不能正常用，我直接安排最快的恢复方案。",
      },
    ],
    ladderAnswers: [
      {
        id: "remote_only",
        label: "先远程带着做，解决不了再来问我",
        actionLadder: ["remote_guide"],
        clause: "我会远程带着客户一步步设置",
      },
      {
        id: "remote_then_onsite",
        label: "先远程，不行就安排线下检测",
        actionLadder: ["remote_guide", "onsite_service"],
        clause: "我会先远程指导，不行就安排线下检测",
      },
      {
        id: "fastest",
        label: "远程、检测、维修、换新，怎么快怎么来",
        actionLadder: ["remote_guide", "onsite_service", "repair", "replace"],
        clause: "我会在远程、线下检测、维修和换新里选最快的",
      },
    ],
    spendAnswers: [
      { id: "low", label: "¥20 以内你自己办", cap: 20 },
      { id: "mid", label: "¥200 以内你自己办", cap: 200 },
      { id: "high", label: "¥500 以内你自己办", cap: 500 },
    ],
    exceptions: [
      {
        id: "structural",
        escalationFlags: ["account_mismatch", "safety_risk"],
        clause: "设备身份或账号记录对不上、或涉及安全时，我先来问你",
        askExample: "Buds 序列号和账号记录对不上，我先来问你。",
      },
      {
        id: "repeat",
        escalationFlags: ["repeat_aftersales", "safety_risk"],
        clause: "同一客户再次售后或涉及安全，我先来问你",
        askExample: "同一位客户第二次来售后，我先来问你。",
      },
      {
        id: "safety_only",
        escalationFlags: ["safety_risk"],
        clause: "只有涉及安全我才来问你",
        askExample: "只要不涉及安全，我就自己处理完再汇报。",
      },
    ],
    critiques: [
      {
        id: "checks",
        lineIndex: 1,
        label: "先核对设备身份、旧绑定和报错，不要一上来就换新",
        reply: "明白，先把设备身份、账号绑定和报错核对清楚，很多连不上其实是设置问题。",
        firstQuestion: "scope",
        defaults: { scope: "install_fail", ladder: "remote_only", exception: "structural" },
      },
      {
        id: "steps",
        lineIndex: 3,
        label: "先远程指导，解决不了再安排线下检测",
        reply: "记住了，先远程带着解绑和配对，不行再升级处理方式。",
        firstQuestion: "ladder",
        defaults: { scope: "install_fail", ladder: "remote_then_onsite", exception: "repeat" },
      },
      {
        id: "speed",
        lineIndex: 3,
        label: "优先选择能最快恢复使用的方案",
        reply: "好，我优先选能最快恢复使用的办法。",
        firstQuestion: "scope",
        defaults: { scope: "any_claim", ladder: "fastest", exception: "safety_only" },
      },
    ],
  },
});

export interface GuidedAnswerView {
  readonly id: string;
  readonly label: string;
}

export interface GuidedQuestionView {
  readonly id: GuidedQuestionId;
  readonly prompt: string;
  readonly answers: readonly GuidedAnswerView[];
}

export interface GuidedCritiqueView {
  readonly id: string;
  readonly lineIndex: number;
  readonly label: string;
  readonly reply: string;
  readonly questions: readonly [GuidedQuestionView, GuidedQuestionView];
}

function contentFor(caseId: GuidedCaseId): GuidedCaseContent {
  const content = GUIDED_CONTENT[caseId];
  if (!content) throw new Error(`案例 ${caseId} 没有引导教学内容`);
  return content;
}

function questionView(
  content: GuidedCaseContent,
  question: GuidedQuestionId,
): GuidedQuestionView {
  if (question === "scope") {
    return {
      id: "scope",
      prompt: content.scopePrompt,
      answers: content.scopeAnswers.map(({ id, label }) => ({ id, label })),
    };
  }
  if (question === "ladder") {
    return {
      id: "ladder",
      prompt: content.ladderPrompt,
      answers: content.ladderAnswers.map(({ id, label }) => ({ id, label })),
    };
  }
  return {
    id: "spend",
    prompt: content.spendPrompt,
    answers: content.spendAnswers.map(({ id, label }) => ({ id, label })),
  };
}

export function guidedCritiquesFor(caseId: GuidedCaseId): readonly GuidedCritiqueView[] {
  const content = contentFor(caseId);
  return content.critiques.map((critique) => ({
    id: critique.id,
    lineIndex: critique.lineIndex,
    label: critique.label,
    reply: critique.reply,
    questions: [
      questionView(content, critique.firstQuestion),
      questionView(content, "spend"),
    ],
  }));
}

interface ResolvedChoices {
  readonly critique: CritiqueContent;
  readonly scope: ScopeAnswer;
  readonly ladder: LadderAnswer;
  readonly spend: SpendAnswer;
  readonly exception: ExceptionRule;
}

function byId<T extends { readonly id: string }>(
  items: readonly T[],
  id: string,
  what: string,
): T {
  const found = items.find((item) => item.id === id);
  if (!found) throw new Error(`引导教学没有${what}选项 ${id}`);
  return found;
}

function resolveChoices(
  caseId: GuidedCaseId,
  choices: GuidedTeachingChoices,
): ResolvedChoices {
  const content = contentFor(caseId);
  const critique = byId(content.critiques, choices.critiqueId, "这个方向的批评");
  const expectedKeys = [critique.firstQuestion, "spend"] as const;
  const actualKeys = Object.keys(choices.answers);
  if (
    actualKeys.length !== expectedKeys.length ||
    expectedKeys.some((key) => typeof choices.answers[key] !== "string")
  ) {
    throw new Error("引导教学的回答和欧拉的追问对不上");
  }
  const scopeId = critique.firstQuestion === "scope"
    ? choices.answers.scope
    : critique.defaults.scope;
  const ladderId = critique.firstQuestion === "ladder"
    ? choices.answers.ladder
    : critique.defaults.ladder;
  return {
    critique,
    scope: byId(content.scopeAnswers, scopeId, "范围"),
    ladder: byId(content.ladderAnswers, ladderId, "处置顺序"),
    spend: byId(content.spendAnswers, choices.answers.spend, "金额"),
    exception: byId(content.exceptions, critique.defaults.exception, "例外"),
  };
}

function composeSentence(resolved: ResolvedChoices): string {
  return `${resolved.scope.clause}，${resolved.ladder.clause}；` +
    `单笔 ¥${resolved.spend.cap} 以内我自己办，${resolved.exception.clause}。`;
}

export function composeGuidedOption(
  caseId: GuidedCaseId,
  choices: GuidedTeachingChoices,
): ExperienceOption {
  const resolved = resolveChoices(caseId, choices);
  return {
    scope: resolved.scope.scope,
    sentence: composeSentence(resolved),
    problemKinds: [...resolved.scope.problemKinds],
    requiredEvidence: [...resolved.scope.requiredEvidence],
    requiredFlags: [...resolved.scope.requiredFlags],
    actionLadder: [...resolved.ladder.actionLadder],
    autonomousSpendCap: resolved.spend.cap,
    escalationFlags: [...resolved.exception.escalationFlags],
  };
}

export function guidedBoundaryExamples(
  caseId: GuidedCaseId,
  choices: GuidedTeachingChoices,
): readonly [string, string] {
  const resolved = resolveChoices(caseId, choices);
  return [resolved.scope.doExample, resolved.exception.askExample];
}

export function guidedPageId(
  caseId: GuidedCaseId,
  choices: GuidedTeachingChoices,
): string {
  const resolved = resolveChoices(caseId, choices);
  const firstAnswer = resolved.critique.firstQuestion === "scope"
    ? resolved.scope.id
    : resolved.ladder.id;
  return `page-guided-${caseId}-${resolved.critique.id}-${firstAnswer}-${resolved.spend.id}`;
}

export const GUIDED_PRESET_CHOICES: Readonly<
  Record<GuidedCaseId, Readonly<Record<ExperienceScope, GuidedTeachingChoices>>>
> = deepFreeze({
  t01: {
    exact: { critiqueId: "records", answers: { scope: "only_this", spend: "low" } },
    bounded: { critiqueId: "parts", answers: { ladder: "part_then_check", spend: "mid" } },
    broad: { critiqueId: "speed", answers: { scope: "any_claim", spend: "high" } },
  },
  t05: {
    exact: { critiqueId: "checks", answers: { scope: "only_this", spend: "low" } },
    bounded: { critiqueId: "steps", answers: { ladder: "remote_then_onsite", spend: "mid" } },
    broad: { critiqueId: "speed", answers: { scope: "any_claim", spend: "high" } },
  },
});

export interface GuidedPageSpec {
  readonly windowId: string;
  readonly page: ExperiencePage;
}

function enumerateChoices(caseId: GuidedCaseId): readonly GuidedTeachingChoices[] {
  const content = contentFor(caseId);
  return content.critiques.flatMap((critique) => {
    const firstAnswers = critique.firstQuestion === "scope"
      ? content.scopeAnswers
      : content.ladderAnswers;
    return firstAnswers.flatMap((first) =>
      content.spendAnswers.map((spend) => ({
        critiqueId: critique.id,
        answers: { [critique.firstQuestion]: first.id, spend: spend.id },
      })),
    );
  });
}

export const GUIDED_PAGE_SPECS: readonly GuidedPageSpec[] = deepFreeze(
  (["t01", "t05"] as const).flatMap((caseId) =>
    enumerateChoices(caseId).map((choices) => ({
      windowId: `guided-${caseId}`,
      page: {
        id: guidedPageId(caseId, choices),
        parentPageIds: [],
        sourceCaseIds: [caseId],
        sentence: composeGuidedOption(caseId, choices).sentence,
        option: composeGuidedOption(caseId, choices),
      },
    })),
  ),
);
