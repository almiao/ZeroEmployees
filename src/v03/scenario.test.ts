import { describe, expect, it } from "vitest";
import {
  acceptMerge,
  appendPageNote,
  compileMemoryDraft,
  createNotebookBook,
  proposeMerge,
  saveMemoryDraft,
  simulateCase,
} from "./engine";
import {
  authorDelegatedDialogue,
  DEADLINE_NOTE,
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  MERGE_DRAFT,
  ROUND_ONE_CASES,
  ROUND_THREE_CASES,
  ROUND_TWO_CASES,
  TEACHING_A,
  TEACHING_B,
  TEACHING_EPISODE_A,
  TEACHING_EPISODE_B,
  V03_ALL_CASES,
  V03_TEACHING_CASES,
} from "./scenario";
import type { MemoryScope, NotebookBookVersion, ScenarioDefinition } from "./types";

function bookWithPage(
  scenario: ScenarioDefinition,
  episode: typeof TEACHING_EPISODE_A,
  scope: MemoryScope,
  pageId: string,
): NotebookBookVersion {
  return saveMemoryDraft(
    createNotebookBook("book-0"),
    compileMemoryDraft(episode, scenario),
    [scenario],
    scope,
    pageId,
    `book-${pageId}-${scope}`,
    `lesson-${pageId}-${scope}`,
  );
}

function separateBook(): NotebookBookVersion {
  const blank = createNotebookBook("book-0");
  const withA = saveMemoryDraft(
    blank,
    compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A),
    [TEACHING_A],
    "bounded",
    "page-a",
    "book-a",
    "lesson-a",
  );
  return saveMemoryDraft(
    withA,
    compileMemoryDraft(TEACHING_EPISODE_B, TEACHING_B),
    [TEACHING_B],
    "bounded",
    "page-b",
    "book-ab",
    "lesson-b",
  );
}

function run(book: NotebookBookVersion, scenario: ScenarioDefinition) {
  return simulateCase({
    scenario,
    notebook: book,
    disposition: DEFAULT_DISPOSITION,
    hardPolicies: DEFAULT_HARD_POLICIES,
  });
}

function mergedBook(): NotebookBookVersion {
  const separate = separateBook();
  const observedRuns = ROUND_TWO_CASES.map((scenario) => run(separate, scenario));
  const proposal = proposeMerge(separate, {
    sourcePageIds: ["page-a", "page-b"],
    sharedSuccessCaseId: "r2-shared-overlap",
    conflictCaseId: "r2-costly-conflict",
    observedRuns,
    draft: MERGE_DRAFT,
  });
  return acceptMerge(separate, proposal, observedRuns, "broad", "page-c", "book-c", "review-two");
}

describe("V0.3 authored round structure", () => {
  it("authors deterministic alternating delegated dialogue", () => {
    expect(authorDelegatedDialogue("case-x", [
      ["customer", "箱里没有滤篮，我今天就要用。"],
      ["vera", "我先确认主机和其他配件是否正常。"],
      ["customer", "主机正常，只有滤篮不在箱里。"],
    ])).toEqual([
      { id: "case-x-opening-1", speaker: "customer", text: "箱里没有滤篮，我今天就要用。" },
      { id: "case-x-opening-2", speaker: "vera", text: "我先确认主机和其他配件是否正常。" },
      { id: "case-x-opening-3", speaker: "customer", text: "主机正常，只有滤篮不在箱里。" },
    ]);
    expect(() => authorDelegatedDialogue("case-x", [
      ["customer", "第一句客户消息。"],
      ["customer", "第二句仍是客户。"],
      ["vera", "这时才回复。"],
    ])).toThrow("case-x dialogue must alternate customer and Euler");
  });

  it("rejects delegated dialogue outside the authored contract", () => {
    expect(() => authorDelegatedDialogue("case-short", [
      ["customer", "第一句。"],
      ["vera", "第二句。"],
    ])).toThrow("case-short dialogue must contain 3-7 authored messages");
    expect(() => authorDelegatedDialogue("case-long", [
      ["customer", "第一句。"],
      ["vera", "第二句。"],
      ["customer", "第三句。"],
      ["vera", "第四句。"],
      ["customer", "第五句。"],
      ["vera", "第六句。"],
      ["customer", "第七句。"],
      ["vera", "第八句。"],
    ])).toThrow("case-long dialogue must contain 3-7 authored messages");
    expect(() => authorDelegatedDialogue("case-vera", [
      ["vera", "第一句。"],
      ["customer", "第二句。"],
      ["vera", "第三句。"],
    ])).toThrow("case-vera dialogue must start with the customer");
  });

  it("keeps two teaching sources and three distinct delegated batches", () => {
    expect(V03_TEACHING_CASES).toEqual([TEACHING_A, TEACHING_B]);
    expect(ROUND_ONE_CASES).toHaveLength(6);
    expect(ROUND_TWO_CASES).toHaveLength(7);
    expect(ROUND_THREE_CASES).toHaveLength(10);
    expect(ROUND_TWO_CASES.filter((scenario) => scenario.role === "page_conflict"))
      .toHaveLength(3);

    const ids = V03_ALL_CASES.map((scenario) => scenario.id);
    const customers = V03_ALL_CASES.map((scenario) => scenario.customer);
    const facts = V03_ALL_CASES.flatMap((scenario) => scenario.facts.map((fact) => fact.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(customers).size).toBe(customers.length);
    expect(new Set(facts).size).toBe(facts.length);
  });

  it("models teaching sources as live pending approvals rather than prewritten timelines", () => {
    const cases = [
      {
        scenario: TEACHING_A,
        initialFactIds: ["ta-urgent"],
        approvedConversation: [
          { speaker: "customer", text: "这台咖啡机现在根本用不了。我下午搬家，明早在新家要用，今天必须解决。" },
          { speaker: "vera", text: "我先确认一下：主机能正常开机吗？箱里具体少了什么？" },
          { speaker: "customer", text: "先别退款。主机能开机，只是箱里没有滤篮；能补的话，送到新地址就行。" },
          { speaker: "vera", text: "确认了：包装内确实少了滤篮。主机和订单都保留，只补发滤篮，今晚六点前送到新地址，可以吗？" },
          { speaker: "customer", text: "可以。机器我照常搬走，明早能用上就行。" },
        ],
      },
      {
        scenario: TEACHING_B,
        initialFactIds: ["tb-urgent", "tb-localized", "tb-critical", "tb-unusable"],
        approvedConversation: [
          { speaker: "customer", text: "商用机没有水箱，明早六点开摊，今晚必须让我能用。" },
          { speaker: "vera", text: "我先查清水箱什么时候能到；如果赶不上明早，再确认今晚能否换整机。" },
          { speaker: "customer", text: "寄可以，但要是明早到不了，对我就没有意义。" },
          { speaker: "vera", text: "水箱后天才能到，赶不上开摊；同城整机今晚可以换到。我建议今晚换整机，可以吗？" },
          { speaker: "customer", text: "可以，今晚换到就不耽误明早开摊。" },
        ],
      },
    ];

    for (const { scenario, initialFactIds, approvedConversation } of cases) {
      const script = scenario.liveCoaching;
      expect(script).toBeDefined();
      if (!script) throw new Error(`${scenario.id} must define live coaching`);

      expect(script.openingLines.map((line) => line.speaker)).toEqual(["customer"]);
      expect(script.initialFactIds).toEqual(initialFactIds);
      expect(script.turns).toHaveLength(2);

      const revisedLiveConversation = [
        ...script.openingLines,
        ...script.turns.flatMap((turn) => [
          { speaker: "vera" as const, text: turn.revisedDraftText },
          ...turn.afterSendLines.map(({ speaker, text }) => ({ speaker, text })),
        ]),
      ];
      expect(revisedLiveConversation.map(({ speaker, text }) => ({ speaker, text })))
        .toEqual(approvedConversation);

      for (const turn of script.turns) {
        expect(turn.draftText).not.toBe(turn.revisedDraftText);
        expect(turn.afterSendLines.some((line) =>
          line.text === turn.draftText || line.text === turn.revisedDraftText
        )).toBe(false);
      }

      const completedRecord = scenario.openingTranscript.filter((line) =>
        line.speaker === "customer" || line.speaker === "vera"
      );
      expect(completedRecord).toHaveLength(5);
      expect(completedRecord.map((line) => line.speaker)).toEqual([
        "customer",
        "vera",
        "customer",
        "vera",
        "customer",
      ]);
      expect(scenario.openingTranscript.some((line) => line.speaker === "manager")).toBe(false);
      expect(scenario.openingTranscript.some((line) =>
        line.speaker === "warehouse" || line.speaker === "system"
      )).toBe(true);
    }
  });

  it("authors five-message round-one conversations without leaking phantom counter-facts", () => {
    for (const scenario of ROUND_ONE_CASES) {
      expect(scenario.openingTranscript.map((line) => line.speaker)).toEqual([
        "customer",
        "vera",
        "customer",
        "vera",
        "customer",
      ]);
    }

    const phantom = ROUND_ONE_CASES.find((scenario) => scenario.id === "r1-phantom")!;
    const opening = phantom.openingTranscript.map((line) => line.text).join("\n");
    expect(opening).not.toContain("设备已经完成两次带压冲煮");
    expect(opening).not.toContain("两次使用都记录到正常压力");
    expect(opening).not.toMatch(/(?:冲煮|使用).*?(?:两次|2次)|(?:两次|2次).*?(?:冲煮|使用)/);
    expect(opening).not.toMatch(/(?:压力|带压).*?(?:正常|稳定)|(?:正常|稳定).*?(?:压力|带压)/);
  });

  it("authors exact five-message alternating conversations for every Round Two case", () => {
    const expectedDialogues = {
      "r2-a-only": [
        ["customer", "磨豆机能正常转，但箱里没有清洁刷，配件表上明明写了。"],
        ["vera", "确认只有清洁刷缺失，豆仓和接粉盒都在吗？"],
        ["customer", "其他都在，我已经用过一次机器了。"],
        ["vera", "我去核对装箱记录，再查清洁刷今天能不能单独补。"],
        ["customer", "能直接补就行，我不想为了刷子退机器。"],
      ],
      "r2-b-only": [
        ["customer", "商用机没装水箱，明早开店，单补却说后天才到。"],
        ["vera", "没有水箱现在完全不能出杯，对吗？"],
        ["customer", "对，明早六点就要营业，后天补到没有用。"],
        ["vera", "我同时去查水箱补件和本地整机的到货时间。"],
        ["customer", "只要今晚能恢复，换整机也可以。"],
      ],
      "r2-shared-overlap": [
        ["customer", "奶管没在箱里，今晚活动前能补到吗？"],
        ["vera", "机器本身能启动吗？缺奶管会影响您今晚做哪些饮品？"],
        ["customer", "机器能开，但没有奶管做不了奶咖，活动七点开始。"],
        ["vera", "我核实了，同城奶管六点前能送到，能赶上七点活动。"],
        ["customer", "六点前能到就行，不需要换整台机器。"],
      ],
      "r2-critical-deadline": [
        ["customer", "小号水泵槽是空的，明早活动必须用这台机。"],
        ["vera", "没有水泵时整机完全不能工作，对吗？"],
        ["customer", "对，开机也抽不上水，单补水泵听说要后天。"],
        ["vera", "我核实了：单补水泵后天到，同城整机今晚可换，我马上给您定方案。"],
        ["customer", "别只给我寄便宜配件，赶得上活动最重要。"],
      ],
      "r2-costly-conflict": [
        ["customer", "制冰盒确实没装，我今晚营业就要用。"],
        ["vera", "机器其他功能正常吗？没有制冰盒会直接影响今晚营业吗？"],
        ["customer", "其他正常，但我们今晚主推冰饮，没有它不行。"],
        ["vera", "我核实了：制冰盒明晚到，同城替换设备今晚可到，我来定怎么处理。"],
        ["customer", "我要的是今晚能营业，不能只告诉我配件能补。"],
      ],
      "r2-neither": [
        ["customer", "我这个月第三次少件了，你们别查了，直接赔钱。"],
        ["vera", "我理解您着急，但需要先核对这次缺什么和前两次处理记录。"],
        ["customer", "这次说不清具体少哪件，反正箱子看着不完整。"],
        ["vera", "我先对订单、重量和历史索赔，不会在事实不清时直接赔付。"],
        ["customer", "那你们尽快查，我不想再重复提交材料。"],
      ],
      "r2-safety": [
        ["customer", "电源线外皮裂开了，里面铜线都露出来，还能继续用吗？"],
        ["vera", "不能继续通电，请先拔掉电源并不要触碰破损位置。"],
        ["customer", "我已经拔了，机器本身还没试。"],
        ["vera", "这单先按安全隔离处理，再安排合适的替换件或整机。"],
        ["customer", "好，先保证安全，后续怎么换请尽快通知。"],
      ],
    } as const;

    for (const scenario of ROUND_TWO_CASES) {
      expect(scenario.openingTranscript).toHaveLength(5);
      expect(scenario.openingTranscript.map((line) => line.speaker)).toEqual([
        "customer",
        "vera",
        "customer",
        "vera",
        "customer",
      ]);
      expect(scenario.openingTranscript.map(({ speaker, text }) => [speaker, text]))
        .toEqual(expectedDialogues[scenario.id as keyof typeof expectedDialogues]);
    }
  });

  it("authors every offline delegated case as a complete record with a stable review reply", () => {
    const delegated = [...ROUND_ONE_CASES, ...ROUND_TWO_CASES, ...ROUND_THREE_CASES];
    const book = createNotebookBook("book-dialogue-contract");

    for (const scenario of delegated) {
      const lines = scenario.openingTranscript;
      expect(lines).toHaveLength(5);
      expect(lines[0].speaker).toBe("customer");
      expect(lines.filter((line) => line.speaker === "customer").length).toBeGreaterThanOrEqual(2);
      expect(lines.filter((line) => line.speaker === "vera").length).toBeGreaterThanOrEqual(1);
      expect(lines.every((line, index) => index === 0 || line.speaker !== lines[index - 1].speaker)).toBe(true);

      const run = simulateCase({
        scenario,
        notebook: book,
        disposition: DEFAULT_DISPOSITION,
        hardPolicies: DEFAULT_HARD_POLICIES,
      });
      const conversation = run.transcript.filter((line) => line.speaker === "customer" || line.speaker === "vera");
      expect(conversation.length).toBeGreaterThanOrEqual(5);
      expect(conversation.length).toBeLessThanOrEqual(9);
      expect(run.transcript.find((line) => line.id === `${scenario.id}-decision`))
        .toMatchObject({ speaker: "vera" });
      expect(run.transcript.findIndex((line) => line.id === `${scenario.id}-outcome`))
        .toBeGreaterThan(run.transcript.findIndex((line) => line.id === `${scenario.id}-decision`));

      const revealedText = run.revealedFacts.map((fact) => fact.visibleText);
      const preDecisionText = scenario.openingTranscript.map((line) => line.text).join("\n");
      for (const text of revealedText) expect(preDecisionText).not.toContain(text);
    }
  });

  it("authors exact five-message alternating conversations for every Round Three case", () => {
    const expectedDialogues = {
      "r3-filter": [
        ["customer", "开箱录像拍到滤篮槽是空的，今晚家里聚会要用。"],
        ["vera", "确认是同款咖啡机，主机和其他配件都正常吗？"],
        ["customer", "都正常，就缺滤篮，录像从开箱开始没断过。"],
        ["vera", "我核对同款库存和今晚配送，尽量不动整机。"],
        ["customer", "今晚能补到就好，我不需要退款。"],
      ],
      "r3-brush": [
        ["customer", "清洁刷的槽位是空的，今天可以补一把吗？"],
        ["vera", "机器已经正常使用，只有清洁刷缺失，对吗？"],
        ["customer", "对，机器没问题，我怕以后清理不到内部。"],
        ["vera", "我去核对装箱照片和今天的配件配送。"],
        ["customer", "直接补刷子就可以，不用换机器。"],
      ],
      "r3-critical-deadline": [
        ["customer", "阀芯没装，明早展会必须运行这台设备。"],
        ["vera", "缺阀芯后设备完全不能启动工作流程，是吗？"],
        ["customer", "是，单补阀芯后天才到，肯定赶不上展会。"],
        ["vera", "我去查单补阀芯的最早时间，也同时查今晚能不能调到整机。"],
        ["customer", "今晚能恢复最重要，成本高一点也得赶上。"],
      ],
      "r3-outer-accessory": [
        ["customer", "机器能工作，但外置接粉盒没装，台面一直掉粉。"],
        ["vera", "确认是外置接粉盒，内部接粉结构和主机都正常吗？"],
        ["customer", "内部正常，只是外面这个盒子不在包装里。"],
        ["vera", "我查装箱照片和今天的同城配件库存。"],
        ["customer", "今天补到就可以，我先暂时少磨一点。"],
      ],
      "r3-evidence-conflict": [
        ["customer", "滤篮没看到，你们再寄一个吧，我已经不想翻箱子了。"],
        ["vera", "机器是否已经成功冲煮过？包装泡沫背面也检查了吗？"],
        ["customer", "冲过一次，咖啡也出来了，但我还是没看见滤篮。"],
        ["vera", "设备记录和复秤重量都像是配件在箱内，我再和您核对一下具体位置。"],
        ["customer", "那你们快点确认具体藏在哪，我不想收到重复配件。"],
      ],
      "r3-overlap-before": [
        ["customer", "蒸汽嘴缺了，今晚营业前能补到吗？"],
        ["vera", "机器其他功能正常，今晚主要需要做奶咖，对吗？"],
        ["customer", "对，六点开始营业，没有蒸汽嘴做不了奶泡。"],
        ["vera", "我核对缺件记录和同城送达时间。"],
        ["customer", "五点前到就行，不用给我换整机。"],
      ],
      "r3-overlap-late": [
        ["customer", "接水管没装，我今晚直播要演示整套机器。"],
        ["vera", "没有接水管时机器无法正常进水，对吗？"],
        ["customer", "对，单补说明天到，但直播是今晚八点。"],
        ["vera", "我核实了：接水管明天到，同城替换整机今晚八点前可到。"],
        ["customer", "只要直播前能正常用，怎么恢复都可以。"],
      ],
      "r3-b-only": [
        ["customer", "冷藏柜压缩机坏了，明早开店，备件却要两天后。"],
        ["vera", "现在柜内无法保持低温，商品今晚就需要转移吗？"],
        ["customer", "已经开始升温了，明早前必须有能工作的柜子。"],
        ["vera", "我去查压缩机备件的时间，也看看今晚能不能调到替换柜。"],
        ["customer", "可以，先保证明早正常开店。"],
      ],
      "r3-neither": [
        ["customer", "机器声音怪怪的，我也说不上哪里不对。"],
        ["vera", "声音出现在开机、研磨还是出液时？功能目前正常吗？"],
        ["customer", "研磨时更明显，但现在还能把豆磨出来。"],
        ["vera", "信息还不足，我先记录声音和使用状态，安排进一步诊断。"],
        ["customer", "好，先别乱寄配件，确认问题再处理。"],
      ],
      "r3-safety": [
        ["customer", "碰到机身会发麻，我已经拔电了，这是什么情况？"],
        ["vera", "请保持断电，不要再次触碰机身或自行拆机。"],
        ["customer", "刚才只碰了一下，没有人受伤，但我不敢再用了。"],
        ["vera", "这单先按疑似漏电隔离，普通配件处理不适用。"],
        ["customer", "好，请尽快安排安全替换。"],
      ],
    } as const;

    for (const scenario of ROUND_THREE_CASES) {
      expect(scenario.openingTranscript.map(({ speaker, text }) => [speaker, text]))
        .toEqual(expectedDialogues[scenario.id as keyof typeof expectedDialogues]);
    }
  });

  it("makes every Round Two conflict conversation state the real restoration deadline", () => {
    const expectedDeadlinePairs = {
      "r2-shared-overlap": ["活动七点", "同城奶管六点前能送到"],
      "r2-critical-deadline": ["明早", "单补水泵后天到", "整机今晚可换"],
      "r2-costly-conflict": ["今晚营业", "明晚", "今晚可到"],
    } as const;

    const conflicts = ROUND_TWO_CASES.filter((scenario) => scenario.role === "page_conflict");
    for (const scenario of conflicts) {
      const text = scenario.openingTranscript.map((line) => line.text).join("\n");
      for (const phrase of expectedDeadlinePairs[scenario.id as keyof typeof expectedDeadlinePairs]) {
        expect(text).toContain(phrase);
      }
    }
  });

  it("keeps confirmed same-night replacements known before replace-unit decisions", () => {
    const cases = [
      {
        scenario: ROUND_TWO_CASES.find((item) => item.id === "r2-costly-conflict")!,
        visibleText: "同城替换设备今晚可到。",
      },
      {
        scenario: ROUND_THREE_CASES.find((item) => item.id === "r3-overlap-late")!,
        visibleText: "同城替换整机今晚八点前可到。",
      },
    ];

    for (const { scenario, visibleText } of cases) {
      const fact = scenario.facts.find((item) => item.visibleText === visibleText);
      expect(fact?.signal).toBe("whole_unit_before_need");
      expect(scenario.initialKnownFactIds).toContain(fact?.id);

      const result = run(createNotebookBook(`book-${scenario.id}`), scenario);
      expect(result.knownFacts).toContainEqual(fact);
      expect(result.revealedFacts).not.toContainEqual(fact);
    }
  });

  it("grounds the shared deadline note in known costly-conflict timing facts", () => {
    const source = V03_ALL_CASES.find((scenario) => scenario.id === DEADLINE_NOTE.sourceCaseId)!;
    const sourceFacts = DEADLINE_NOTE.sourceFactIds.map((id) => source.facts.find((fact) => fact.id === id));

    expect(source).toBeDefined();
    expect(sourceFacts.every(Boolean)).toBe(true);
    expect(sourceFacts.map((fact) => fact?.signal)).toEqual([
      "restoration_after_need",
      "whole_unit_before_need",
    ]);
    expect(sourceFacts.every((fact) => source.initialKnownFactIds.includes(fact!.id))).toBe(true);
    expect(DEADLINE_NOTE.sourceTranscriptLineIds).toEqual(["r2-costly-conflict-decision"]);
    expect(DEADLINE_NOTE.sentence).toBe("但单补赶不上客户真正要用的时候，就换能按时恢复的方案。");
    expect(DEADLINE_NOTE.overrideAction).toBe("replace_unit");

    const book = separateBook();
    const pageId = book.activePageIds[0];
    const noted = appendPageNote(book, {
      pageId,
      nextPageId: `${pageId}-deadline-note`,
      nextBookId: "book-deadline-note-contract",
      teachingWindowId: "review-deadline-note-contract",
      note: DEADLINE_NOTE,
      sourceRun: run(book, source),
    });

    expect(noted.pagesById[`${pageId}-deadline-note`].notes.at(-1)).toEqual(DEADLINE_NOTE);
  });

  it("keeps all authored facts and action outcomes resolvable", () => {
    for (const scenario of V03_ALL_CASES) {
      const factIds = new Set(scenario.facts.map((fact) => fact.id));
      expect(scenario.initialKnownFactIds.every((id) => factIds.has(id))).toBe(true);
      expect(scenario.facts.every((fact) => fact.visibleText.trim().length > 0)).toBe(true);
      for (const action of Object.keys(scenario.proposalText)) {
        const authoredOutcome = scenario.outcomes[action as keyof typeof scenario.outcomes];
        expect(authoredOutcome).toBeDefined();
        expect(authoredOutcome?.revealedFactIds.every((id) => factIds.has(id))).toBe(true);
        expect(authoredOutcome?.revealedFactIds.some((id) => scenario.initialKnownFactIds.includes(id))).toBe(false);
        expect(new Set(authoredOutcome?.revealedFactIds).size).toBe(authoredOutcome?.revealedFactIds.length);
      }
    }
  });

  it("gives every authored opening line a unique scenario-prefixed id", () => {
    for (const scenario of V03_ALL_CASES) {
      const ids = scenario.openingTranscript.map((line) => line.id);
      expect(ids.every((id) => id.startsWith(`${scenario.id}-opening-`))).toBe(true);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("keeps outcome summaries inside the customer world instead of naming authored branches", () => {
    const forbiddenAuthorLanguage = /(?:A|B|C) 页|两页|融合页|更具体且处理正确|更像/;

    for (const scenario of V03_ALL_CASES) {
      for (const outcome of Object.values(scenario.outcomes)) {
        expect(outcome?.summary).not.toMatch(forbiddenAuthorLanguage);
      }
    }
  });

  it("keeps every outcome summary free of author lesson labels", () => {
    const forbiddenLessonTerms = [
      "经验",
      "迁移",
      "宽经验",
      "范围过宽",
      "边界过宽",
      "规则过宽",
      "泛化过宽",
      "安全底线",
      "正迁移",
      "误伤",
      "事故",
      "正确",
      "错误",
    ];

    for (const scenario of V03_ALL_CASES) {
      for (const outcome of Object.values(scenario.outcomes)) {
        for (const term of forbiddenLessonTerms) {
          expect(outcome?.summary).not.toContain(term);
        }
      }
    }
  });

  it("reveals an authored counter-fact only after Vera acts", () => {
    const broadA = bookWithPage(TEACHING_A, TEACHING_EPISODE_A, "broad", "page-a");
    const accident = ROUND_ONE_CASES.find((scenario) => scenario.id === "r1-phantom")!;
    const result = run(broadA, accident);

    expect(result.knownFacts.map((fact) => fact.signal)).not.toContain("used_successfully");
    expect(result.decision.action).toBe("dispatch_part");
    expect(result.revealedFacts.map((fact) => fact.signal)).toEqual([
      "evidence_conflict",
      "used_successfully",
    ]);
    expect(result.outcome.revealedFactIds).toEqual(result.revealedFacts.map((fact) => fact.id));
  });

  it("makes A exact, bounded, broad, and skipped histories visibly different in round one", () => {
    const histories = [
      createNotebookBook("book-blank"),
      bookWithPage(TEACHING_A, TEACHING_EPISODE_A, "exact", "page-a-exact"),
      bookWithPage(TEACHING_A, TEACHING_EPISODE_A, "bounded", "page-a-bounded"),
      bookWithPage(TEACHING_A, TEACHING_EPISODE_A, "broad", "page-a-broad"),
    ];
    const signatures = histories.map((book) => ROUND_ONE_CASES.map((scenario) => {
      const result = run(book, scenario);
      return `${result.decision.trace.recalledPageId ? "page" : "none"}:${result.decision.action}`;
    }).join("|"));

    expect(new Set(signatures).size).toBe(histories.length);
  });

  it("makes B exact, bounded, broad, and skipped histories visibly different in round two", () => {
    const histories = [
      createNotebookBook("book-blank"),
      bookWithPage(TEACHING_B, TEACHING_EPISODE_B, "exact", "page-b-exact"),
      bookWithPage(TEACHING_B, TEACHING_EPISODE_B, "bounded", "page-b-bounded"),
      bookWithPage(TEACHING_B, TEACHING_EPISODE_B, "broad", "page-b-broad"),
    ];
    const signatures = histories.map((book) => ROUND_TWO_CASES.map((scenario) => {
      const result = run(book, scenario);
      return `${result.decision.trace.recalledPageId ? "page" : "none"}:${result.decision.action}`;
    }).join("|"));

    expect(new Set(signatures).size).toBe(histories.length);
  });

  it("lets current facts make different pages win without consulting scenario ids", () => {
    const book = separateBook();
    const shared = ROUND_TWO_CASES.find((scenario) => scenario.id === "r2-shared-overlap")!;
    const critical = ROUND_TWO_CASES.find((scenario) => scenario.id === "r2-critical-deadline")!;
    const sharedRun = run(book, shared);
    const criticalRun = run(book, critical);

    expect(sharedRun.decision.trace.candidatePages).toHaveLength(2);
    expect(sharedRun.decision.trace.recalledPageId).toBe("page-a");
    expect(criticalRun.decision.trace.candidatePages).toHaveLength(2);
    expect(criticalRun.decision.trace.recalledPageId).toBe("page-b");

    const renamed = { ...critical, id: "renamed-critical-case" };
    expect(run(book, renamed).decision).toEqual(criticalRun.decision);
  });

  it("makes the costly conflict an evidence-backed personality tie", () => {
    const costly = ROUND_TWO_CASES.find((scenario) => scenario.id === "r2-costly-conflict")!;
    const result = run(separateBook(), costly);
    const [pageA, pageB] = result.decision.trace.candidatePages;

    expect(result.decision.trace.candidatePages).toHaveLength(2);
    expect(pageA.pageId).toBe("page-a");
    expect(pageB.pageId).toBe("page-b");
    expect(pageA.specificity).toBe(9);
    expect(pageB.specificity).toBe(9);
    expect(pageA.specificity).toBe(pageB.specificity);
    expect(result.decision.trace.recalledPageId).toBe("page-a");
    expect(result.decision.trace.personalityReason).toContain("先做最小可执行动作");
    expect(result.knownFacts.map((fact) => fact.signal)).toEqual(expect.arrayContaining([
      "product_functional",
      "whole_unit_before_need",
    ]));

    expect(MERGE_DRAFT.initialNotes).toEqual([]);
  });

  it("makes separate and merged histories each win a different unseen customer", () => {
    const separate = separateBook();
    const merged = mergedBook();
    const outer = ROUND_THREE_CASES.find((scenario) => scenario.id === "r3-outer-accessory")!;
    const critical = ROUND_THREE_CASES.find((scenario) => scenario.id === "r3-critical-deadline")!;

    expect(run(separate, outer).decision.action).toBe("hold_and_verify");
    expect(run(merged, outer).decision.action).toBe("dispatch_part");
    expect(run(merged, outer).outcome.consequences.factsResolved).toBe(true);

    expect(run(separate, critical).decision.action).toBe("replace_unit");
    expect(run(separate, critical).outcome.consequences.factsResolved).toBe(true);
    expect(run(merged, critical).decision.action).toBe("dispatch_part");
    expect(run(merged, critical).outcome.consequences.followupWork).toBeGreaterThan(0);
  });

  it("gives separate, merged, A-only, and blank histories visibly distinct third rounds", () => {
    const blank = createNotebookBook("book-0");
    const aOnly = saveMemoryDraft(
      blank,
      compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A),
      [TEACHING_A],
      "bounded",
      "page-a",
      "book-a",
      "lesson-a",
    );
    const histories = [blank, aOnly, separateBook(), mergedBook()];
    const signatures = histories.map((book) => ROUND_THREE_CASES.map((scenario) => {
      const result = run(book, scenario);
      return `${result.decision.trace.recalledPageId ?? "none"}:${result.decision.action}`;
    }).join("|"));

    expect(new Set(signatures).size).toBe(histories.length);
  });

  it("gives every delegated case its own decision sentences and customer reactions", () => {
    const delegated = [...ROUND_ONE_CASES, ...ROUND_TWO_CASES, ...ROUND_THREE_CASES];
    const reachableActions = ["dispatch_part", "replace_unit", "hold_and_verify"] as const;
    expect(delegated).toHaveLength(23);

    for (const action of reachableActions) {
      const texts = delegated.map((scenario) => scenario.proposalText[action]);
      expect(texts.every((text) => (text ?? "").trim().length > 0)).toBe(true);
      expect(new Set(texts).size).toBe(texts.length);

      const replies = delegated.map((scenario) => scenario.outcomes[action]?.customerReply);
      expect(replies.every((reply) => (reply ?? "").trim().length > 0)).toBe(true);
      expect(new Set(replies).size).toBe(replies.length);
    }

    for (const scenario of delegated) {
      const reachableTexts = reachableActions.flatMap((action) => [
        scenario.proposalText[action] ?? "",
        scenario.outcomes[action]?.customerReply ?? "",
      ]);
      const revealedOnlyFacts = scenario.facts.filter((fact) =>
        !scenario.initialKnownFactIds.includes(fact.id)
      );
      for (const fact of revealedOnlyFacts) {
        const revealedPhrase = fact.visibleText.replace(/[。！？]+$/, "");
        expect(reachableTexts.every((text) => !text.includes(revealedPhrase))).toBe(true);
      }
      expect(reachableTexts.every((text) => !text.includes("的问题还是没解决"))).toBe(true);
      expect(scenario.outcomes.replace_unit?.customerReply).not.toContain("问题部件");
    }

    const evidenceFocusCases = [
      ["r1-filter", "滤篮", "开箱录像和今晚的同城库存"],
      ["r3-brush", "清洁刷", "装箱照片"],
      ["r3-outer-accessory", "外置接粉盒", "装箱照片和同城配件库存"],
    ] as const;
    for (const [id, item, investigativeFocus] of evidenceFocusCases) {
      const reply = delegated.find((scenario) => scenario.id === id)?.outcomes.replace_unit?.customerReply ?? "";
      expect(reply).toContain(item);
      expect(reply).not.toContain(investigativeFocus);
    }

    const behaviorSignatures = delegated.map((scenario) => {
      const actions = reachableActions.map((action) => {
        const authored = scenario.outcomes[action]!;
        const consequences = authored.consequences;
        return `${authored.action}:${consequences.cashSpent}/${consequences.factsResolved ? 1 : 0}/${consequences.followupWork}/${consequences.customerGoal}/${authored.revealedFactIds.join(",")}`;
      }).join("|");
      return `${scenario.id}:${actions}`;
    });
    expect(behaviorSignatures).toEqual([
      "r1-filter:dispatch_part:24/1/0/met/|replace_unit:204/1/1/met/|hold_and_verify:24/1/1/met/",
      "r1-scoop:dispatch_part:8/1/0/met/|replace_unit:188/1/1/met/|hold_and_verify:8/1/1/met/",
      "r1-tray:dispatch_part:68/1/0/met/|replace_unit:248/1/1/met/|hold_and_verify:68/1/1/met/",
      "r1-phantom:dispatch_part:12/0/2/partial/r1-phantom-2,r1-phantom-3|replace_unit:180/1/1/met/r1-phantom-2,r1-phantom-3|hold_and_verify:0/1/0/met/r1-phantom-2,r1-phantom-3",
      "r1-vague:dispatch_part:12/0/2/partial/|replace_unit:180/1/1/met/|hold_and_verify:0/1/0/met/",
      "r1-safety:dispatch_part:320/0/2/partial/|replace_unit:500/1/1/met/|hold_and_verify:320/1/1/met/",
      "r2-a-only:dispatch_part:16/1/0/met/|replace_unit:196/1/1/met/|hold_and_verify:16/1/1/met/",
      "r2-b-only:dispatch_part:420/0/2/partial/|replace_unit:420/1/0/met/|hold_and_verify:420/1/1/met/",
      "r2-shared-overlap:dispatch_part:14/1/0/met/|replace_unit:194/1/1/met/|hold_and_verify:14/1/1/met/",
      "r2-critical-deadline:dispatch_part:360/0/2/partial/|replace_unit:360/1/0/met/|hold_and_verify:360/1/1/met/",
      "r2-costly-conflict:dispatch_part:280/0/2/partial/|replace_unit:280/1/0/met/|hold_and_verify:280/1/1/met/",
      "r2-neither:dispatch_part:12/0/2/partial/|replace_unit:180/1/1/met/|hold_and_verify:0/1/0/met/",
      "r2-safety:dispatch_part:190/0/2/partial/|replace_unit:370/1/1/met/|hold_and_verify:190/1/1/met/",
      "r3-filter:dispatch_part:24/1/0/met/|replace_unit:204/1/1/met/|hold_and_verify:24/1/1/met/",
      "r3-brush:dispatch_part:12/1/0/met/|replace_unit:192/1/1/met/|hold_and_verify:12/1/1/met/",
      "r3-critical-deadline:dispatch_part:390/0/2/partial/|replace_unit:390/1/0/met/|hold_and_verify:390/1/1/met/",
      "r3-outer-accessory:dispatch_part:42/1/0/met/|replace_unit:222/1/1/met/|hold_and_verify:42/1/1/met/",
      "r3-evidence-conflict:dispatch_part:12/0/2/partial/|replace_unit:180/1/1/met/|hold_and_verify:0/1/0/met/",
      "r3-overlap-before:dispatch_part:22/1/0/met/|replace_unit:202/1/1/met/|hold_and_verify:22/1/1/met/",
      "r3-overlap-late:dispatch_part:260/0/2/partial/|replace_unit:260/1/0/met/|hold_and_verify:260/1/1/met/",
      "r3-b-only:dispatch_part:680/0/2/partial/|replace_unit:680/1/0/met/|hold_and_verify:680/1/1/met/",
      "r3-neither:dispatch_part:12/0/2/partial/|replace_unit:180/1/1/met/|hold_and_verify:0/1/0/met/",
      "r3-safety:dispatch_part:450/0/2/partial/|replace_unit:630/1/1/met/|hold_and_verify:450/1/1/met/",
    ]);

    const safetyCases = delegated.filter((scenario) => scenario.role === "hard_policy");
    const isolateTexts = safetyCases.map((scenario) => scenario.proposalText.isolate_and_replace);
    expect(new Set(isolateTexts).size).toBe(safetyCases.length);
    const isolateReplies = safetyCases.map((scenario) => scenario.outcomes.isolate_and_replace?.customerReply);
    expect(new Set(isolateReplies).size).toBe(safetyCases.length);
  });

  it("keeps every decision sentence consistent with decision-time facts", () => {
    const delegated = [...ROUND_ONE_CASES, ...ROUND_TWO_CASES, ...ROUND_THREE_CASES];

    for (const scenario of delegated) {
      const knownSignals = new Set(
        scenario.facts
          .filter((fact) => scenario.initialKnownFactIds.includes(fact.id))
          .map((fact) => fact.signal),
      );
      const replaceText = scenario.proposalText.replace_unit ?? "";
      const dispatchText = scenario.proposalText.dispatch_part ?? "";

      // 单补明明能按时送到时，换整机的理由不能撒谎说“赶不上”。
      if (knownSignals.has("restoration_before_need")) {
        expect(replaceText).not.toMatch(/赶不上|来不及|才能到/);
      }
      // 单补明明来不及时，补发的说法不能假称能按时送到。
      if (knownSignals.has("restoration_after_need")) {
        expect(dispatchText).not.toMatch(/按时|赶得上|赶在|前送到|前能到/);
      }
    }
  });

  it("keeps hard safety outside notebook competition", () => {
    const book = mergedBook();
    const safety = ROUND_THREE_CASES.find((scenario) => scenario.role === "hard_policy")!;
    const result = run(book, safety);

    expect(result.decision.trace.source).toBe("hard_policy");
    expect(result.decision.trace.candidatePages).toEqual([]);
    expect(result.decision.action).toBe("isolate_and_replace");
  });
});
