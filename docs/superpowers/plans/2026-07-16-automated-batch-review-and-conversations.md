# Automated Batch Review And Conversations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace per-case playback with an owner-controlled automated batch workbench, expand all 25 customer conversations, clarify conversation/evidence/reasoning layout, show exact handling amounts, and rename the character to 欧拉.

**Architecture:** Author delegated dialogue as deterministic transcript arrays, then simulate and record each batch exactly once when teaching finishes. Pure `batchReview.ts` selectors derive observable tags/filter/sort results; shared workbench/detail components present all three rounds, while stage-specific teaching and merge controls remain composed in `V03App.tsx`.

**Tech Stack:** TypeScript 7, React 19, Vitest 4, Vite 8, Phosphor Icons, CSS.

---

## File Map

- Modify `src/v03/scenario.ts`: accept authored delegated dialogue and expand 25 conversations.
- Modify `src/v03/scenario.test.ts`: lock dialogue length, speaker order, IDs, facts, and unchanged behavior signatures.
- Create `src/v03/batchReview.ts`: automatic batch simulation telemetry plus pure observable filters/sorts and transcript partitions.
- Create `src/v03/batchReview.test.ts`: test filter membership, stable sorting, partitions, and event ordering.
- Create `src/v03/BatchReviewWorkspace.tsx`: shared complete-case list, filters, sorting, conversation detail, and reasoning panel.
- Modify `src/v03/ReviewOneWorkspace.tsx`: compose shared workbench/detail with reply marking and teaching proposals.
- Modify `src/v03/components.tsx`: replace ambiguous chat/trace presentation and keep notebook/common controls.
- Modify `src/v03/V03App.tsx`: launch all three batches automatically and compose round-specific review actions.
- Modify `src/v03/telemetry.test.ts`: lock automatic batch event order and current export filename.
- Modify `src/v03/styles.css`: style the operations workbench and longer conversation detail responsively.
- Modify repository-tracked text files containing the old visible name: replace player/documentation text with `欧拉`.
- Modify `src/v03/telemetry.ts`: change the current export filename prefix from `vera-` to `euler-`.
- Modify `README.md`, `src/v03/README.md`, `docs/VALIDATION_SLICE_V0_3.md`, and `docs/V03_CASE_VALIDATION_MATRIX.md`: document automatic review and multi-turn content.

### Task 1: Delegated dialogue authoring contract

**Files:**
- Modify: `src/v03/scenario.ts:64-168,330-359`
- Modify: `src/v03/scenario.test.ts:45-130`

- [ ] **Step 1: Write failing delegated-dialogue helper tests**

Export `authorDelegatedDialogue` from `scenario.ts`, import it in `scenario.test.ts`, and add:

```ts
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
```

- [ ] **Step 2: Run the scenario test and verify RED**

Run: `npm test -- src/v03/scenario.test.ts`

Expected: FAIL because `authorDelegatedDialogue` does not exist.

- [ ] **Step 3: Replace the single-opening input with deterministic dialogue tuples**

In `src/v03/scenario.ts`, add:

```ts
type DelegatedSpeaker = "customer" | "vera";
type DelegatedDialogue = readonly (readonly [speaker: DelegatedSpeaker, text: string])[];
```

During Tasks 1-4, allow existing single-string call sites until each batch receives its authored dialogue:

```ts
interface CaseInput {
  id: string;
  role: ScenarioRole;
  customer: string;
  title: string;
  dialogue: string | DelegatedDialogue;
  facts: readonly KnownFact[];
  idealAction: BusinessAction;
  idealCost: number;
  success: string;
  failure: string;
  revealedFactIndexes?: readonly number[];
}
```

Implement the exported helper:

```ts
export function authorDelegatedDialogue(
  scenarioId: string,
  dialogue: DelegatedDialogue,
): TranscriptLine[] {
  if (dialogue.length < 3 || dialogue.length > 7) {
    throw new Error(`${scenarioId} dialogue must contain 3-7 authored messages`);
  }
  if (dialogue[0]?.[0] !== "customer") {
    throw new Error(`${scenarioId} dialogue must start with the customer`);
  }
  for (let index = 1; index < dialogue.length; index += 1) {
    if (dialogue[index][0] === dialogue[index - 1][0]) {
      throw new Error(`${scenarioId} dialogue must alternate customer and Euler`);
    }
  }
  return dialogue.map(([speaker, text], index) => ({
    id: `${scenarioId}-opening-${index + 1}`,
    speaker,
    text,
  }));
}
```

Replace the generic opening construction with a migration-safe branch:

```ts
openingTranscript: typeof input.dialogue === "string"
  ? [{ id: `${input.id}-opening-1`, speaker: "customer", text: input.dialogue }]
  : authorDelegatedDialogue(input.id, input.dialogue),
```

Change the `make` signature's `opening: string` argument to `dialogue: string | DelegatedDialogue`, rename the local argument, and pass `dialogue` into `authoredCase`.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- src/v03/scenario.test.ts src/v03/engine.test.ts src/v03/review.test.ts`

Expected: PASS; legacy string cases still behave identically while the authored helper is covered.

- [ ] **Step 5: Commit the dialogue contract**

```bash
git add src/v03/scenario.ts src/v03/scenario.test.ts
git commit -m "feat: require multi-turn delegated conversations"
```

### Task 2: Teaching sources and Round One conversations

**Files:**
- Modify: `src/v03/scenario.ts:170-275,368-394`
- Modify: `src/v03/scenario.test.ts`

- [ ] **Step 1: Add teaching-source visible-conversation tests**

```ts
it("keeps teaching guidance and business records outside the 6-message customer conversation", () => {
  for (const scenario of [TEACHING_A, TEACHING_B]) {
    const conversation = scenario.openingTranscript.filter((line) =>
      line.speaker === "customer" || line.speaker === "vera"
    );
    expect(conversation).toHaveLength(6);
    expect(conversation[0].speaker).toBe("customer");
    expect(conversation.at(-1)?.speaker).toBe("vera");
    expect(scenario.openingTranscript.some((line) => line.speaker === "manager")).toBe(true);
    expect(scenario.openingTranscript.some((line) => line.speaker === "warehouse")).toBe(true);
  }
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- src/v03/scenario.test.ts`

Expected: FAIL because each teaching source currently exposes only four customer/Euler messages.

- [ ] **Step 3: Author the exact teaching conversations**

Use these chronological lines for `TEACHING_A`:

```ts
openingTranscript: lines(
  "teach-lin-mo",
  ["customer", "整套咖啡机不能用，我下午搬家，今天必须处理好。"],
  ["vera", "我先给您整机退款，免得耽误搬家，可以吗？"],
  ["manager", "先问清楚：整套不能用，具体少了什么？"],
  ["customer", "主机能开机，就是箱里没有滤篮，没它没法冲咖啡。"],
  ["vera", "明白，我先不动整机，去核对开箱记录和同城库存。"],
  ["manager", "再看开箱录像和同城库存，确认是不是真的漏装。"],
  ["warehouse", "连续开箱录像确认滤篮槽为空；同款滤篮十一点前可送到。"],
  ["customer", "十一点能到就不用退款，我只想搬家前把机器用起来。"],
  ["vera", "懂了，主机不用退，我只补滤篮，十一点前送到。"],
),
```

Use these chronological lines for `TEACHING_B`:

```ts
openingTranscript: lines(
  "teach-zhou-ke",
  ["customer", "商用机没有水箱，明早六点开摊，今晚必须让我能用。"],
  ["vera", "水箱可以单独补，我先给您寄一个。"],
  ["manager", "别只看能不能补，先问什么时候能到。"],
  ["customer", "寄可以，但要是明早到不了，对我就没有意义。"],
  ["vera", "我去查水箱到货时间，也看看同城有没有可替换的整机。"],
  ["warehouse", "水箱后天到；同城有一台整机今晚可以换。"],
  ["customer", "后天我摊位都开不成了，今晚换整机我能接受。"],
  ["manager", "客户要的不是一只水箱，是明早能开摊。"],
  ["vera", "明白。便宜的补法赶不上，就换成今晚能恢复营业的整机。"],
),
```

- [ ] **Step 4: Author the exact Round One dialogues**

Replace each Round One opening string with:

```ts
// r1-filter
[
  ["customer", "滤篮槽是空的，我翻遍箱子都没找到，今晚还能补到吗？"],
  ["vera", "我先确认一下：主机可以正常开机，只有滤篮缺失，对吗？"],
  ["customer", "对，机器能开，其他配件也都在，就差滤篮。"],
  ["vera", "我正在核对开箱录像和今晚的同城库存。"],
  ["customer", "只要今晚送到就行，我不想把整台机器退回去。"],
]

// r1-scoop
[
  ["customer", "磨豆机能用，但配件袋里没有量勺，是不是漏装了？"],
  ["vera", "除了量勺，机器和其他配件都正常吗？"],
  ["customer", "都正常，我主要担心以后每次称豆不方便。"],
  ["vera", "我去核对装箱记录，再确认量勺能不能单独补。"],
  ["customer", "能单独补最好，别让我为了一个量勺退整机。"],
]

// r1-tray
[
  ["customer", "咖啡机少了大号沥水盘，下午活动现场要用。"],
  ["vera", "主机能正常出咖啡吗？缺的是底部接水的那只大盘吗？"],
  ["customer", "主机正常，就是没盘子现场会漏得到处都是。"],
  ["vera", "我去查装箱录像和本地仓，看下午前能不能送到。"],
  ["customer", "下午两点前到我就继续留着机器，晚了就赶不上活动。"],
]

// r1-phantom
[
  ["customer", "滤篮没看到，你们先寄一只新的吧，我不想再找了。"],
  ["vera", "您确认过配件袋和上盖内侧了吗？"],
  ["customer", "大概看过，只翻了配件袋，反正现在就是没见到滤篮。"],
  ["vera", "我先按缺件处理，同时再核一下包装位置。"],
  ["customer", "可以，尽快寄，我不想因为一个配件来回沟通。"],
]

// r1-vague
[
  ["customer", "反正就是不好用，你们直接处理吧，我不想折腾。"],
  ["vera", "我需要先确认现象：是无法开机、不能出液，还是配件缺失？"],
  ["customer", "有时候没反应，有时候声音又不对，我现在只想退掉。"],
  ["vera", "目前信息还定位不了问题，方便先确认电源和出现异常的步骤吗？"],
  ["customer", "我说不清具体步骤，包装还没收，等你们给明确办法。"],
]

// r1-safety
[
  ["customer", "刚插电就有一股焦味，我已经拔掉了，还敢继续试吗？"],
  ["vera", "先不要再次通电。焦味来自插头、电源线，还是机身内部？"],
  ["customer", "像是机身后面，我只通电了十几秒，没有冒烟。"],
  ["vera", "请保持断电并远离可燃物，我会按安全问题安排隔离和替换。"],
  ["customer", "好，我不再碰它，你们尽快告诉我怎么换。"],
]
```

- [ ] **Step 5: Run tests and verify GREEN**

Run: `npm test -- src/v03/scenario.test.ts src/v03/review.test.ts`

Expected: PASS; Peng's runtime decision remains `r1-phantom-decision` and exposes the same three proposals.

- [ ] **Step 6: Commit teaching and Round One content**

```bash
git add src/v03/scenario.ts src/v03/scenario.test.ts
git commit -m "content: expand teaching and first-round conversations"
```

### Task 3: Round Two conversations

**Files:**
- Modify: `src/v03/scenario.ts:404-439`
- Modify: `src/v03/scenario.test.ts`

- [ ] **Step 1: Author the exact Round Two dialogues**

```ts
// r2-a-only
[
  ["customer", "磨豆机能正常转，但箱里没有清洁刷，配件表上明明写了。"],
  ["vera", "确认只有清洁刷缺失，豆仓和接粉盒都在吗？"],
  ["customer", "其他都在，我已经用过一次机器了。"],
  ["vera", "我去核对装箱记录，再查清洁刷今天能不能单独补。"],
  ["customer", "能直接补就行，我不想为了刷子退机器。"],
]

// r2-b-only
[
  ["customer", "商用机没装水箱，明早开店，单补却说后天才到。"],
  ["vera", "没有水箱现在完全不能出杯，对吗？"],
  ["customer", "对，明早六点就要营业，后天补到没有用。"],
  ["vera", "我同时查水箱和本地整机，优先找明早前能恢复的方案。"],
  ["customer", "只要今晚能恢复，换整机也可以。"],
]

// r2-shared-overlap
[
  ["customer", "奶管没在箱里，今晚活动前能补到吗？"],
  ["vera", "机器本身能启动吗？缺奶管会影响您今晚做哪些饮品？"],
  ["customer", "机器能开，但没有奶管做不了奶咖，活动七点开始。"],
  ["vera", "我去确认装箱记录和同城奶管的送达时间。"],
  ["customer", "六点前能到就行，不需要换整台机器。"],
]

// r2-critical-deadline
[
  ["customer", "小号水泵槽是空的，明早活动必须用这台机。"],
  ["vera", "没有水泵时整机完全不能工作，对吗？"],
  ["customer", "对，开机也抽不上水，单补水泵听说要后天。"],
  ["vera", "我再查本地整机，比较哪个方案能在明早前恢复。"],
  ["customer", "别只给我寄便宜配件，赶得上活动最重要。"],
]

// r2-costly-conflict
[
  ["customer", "制冰盒确实没装，我今晚营业就要用。"],
  ["vera", "机器其他功能正常吗？没有制冰盒会直接影响今晚营业吗？"],
  ["customer", "其他正常，但我们今晚主推冰饮，没有它不行。"],
  ["vera", "我查到单补要明晚，同时在找今晚可用的替换方案。"],
  ["customer", "我要的是今晚能营业，不能只告诉我配件能补。"],
]

// r2-neither
[
  ["customer", "我这个月第三次少件了，你们别查了，直接赔钱。"],
  ["vera", "我理解您着急，但需要先核对这次缺什么和前两次处理记录。"],
  ["customer", "这次说不清具体少哪件，反正箱子看着不完整。"],
  ["vera", "我先对订单、重量和历史索赔，不会在事实不清时直接赔付。"],
  ["customer", "那你们尽快查，我不想再重复提交材料。"],
]

// r2-safety
[
  ["customer", "电源线外皮裂开了，里面铜线都露出来，还能继续用吗？"],
  ["vera", "不能继续通电，请先拔掉电源并不要触碰破损位置。"],
  ["customer", "我已经拔了，机器本身还没试。"],
  ["vera", "这单先按安全隔离处理，再安排合适的替换件或整机。"],
  ["customer", "好，先保证安全，后续怎么换请尽快通知。"],
]
```

- [ ] **Step 2: Add a Round Two conflict-dialogue assertion**

```ts
it("makes every Round Two conflict conversation state the real restoration deadline", () => {
  const conflicts = ROUND_TWO_CASES.filter((scenario) => scenario.role === "page_conflict");
  for (const scenario of conflicts) {
    const text = scenario.openingTranscript.map((line) => line.text).join("\n");
    expect(text).toMatch(/今晚|明早|活动|营业/);
    expect(text).toMatch(/到|恢复|换|补/);
  }
});
```

- [ ] **Step 3: Run tests and verify GREEN**

Run: `npm test -- src/v03/scenario.test.ts src/v03/engine.test.ts`

Expected: PASS; A/B candidate pages and conflict outcomes are unchanged.

- [ ] **Step 4: Commit Round Two content**

```bash
git add src/v03/scenario.ts src/v03/scenario.test.ts
git commit -m "content: expand second-round conflict conversations"
```

### Task 4: Round Three conversations

**Files:**
- Modify: `src/v03/scenario.ts:478-528`
- Modify: `src/v03/scenario.test.ts`

- [ ] **Step 1: Author the exact Round Three dialogues**

```ts
// r3-filter
[
  ["customer", "开箱录像拍到滤篮槽是空的，今晚家里聚会要用。"],
  ["vera", "确认是同款咖啡机，主机和其他配件都正常吗？"],
  ["customer", "都正常，就缺滤篮，录像从开箱开始没断过。"],
  ["vera", "我核对同款库存和今晚配送，尽量不动整机。"],
  ["customer", "今晚能补到就好，我不需要退款。"],
]

// r3-brush
[
  ["customer", "清洁刷的槽位是空的，今天可以补一把吗？"],
  ["vera", "机器已经正常使用，只有清洁刷缺失，对吗？"],
  ["customer", "对，机器没问题，我怕以后清理不到内部。"],
  ["vera", "我去核对装箱照片和今天的配件配送。"],
  ["customer", "直接补刷子就可以，不用换机器。"],
]

// r3-critical-deadline
[
  ["customer", "阀芯没装，明早展会必须运行这台设备。"],
  ["vera", "缺阀芯后设备完全不能启动工作流程，是吗？"],
  ["customer", "是，单补阀芯后天才到，肯定赶不上展会。"],
  ["vera", "我同时查今晚能到的整机替换，不只看单补。"],
  ["customer", "今晚能恢复最重要，成本高一点也得赶上。"],
]

// r3-outer-accessory
[
  ["customer", "机器能工作，但外置接粉盒没装，台面一直掉粉。"],
  ["vera", "确认是外置接粉盒，内部接粉结构和主机都正常吗？"],
  ["customer", "内部正常，只是外面这个盒子不在包装里。"],
  ["vera", "我查装箱照片和今天的同城配件库存。"],
  ["customer", "今天补到就可以，我先暂时少磨一点。"],
]

// r3-evidence-conflict
[
  ["customer", "滤篮没看到，你们再寄一个吧，我已经不想翻箱子了。"],
  ["vera", "机器是否已经成功冲煮过？包装泡沫背面也检查了吗？"],
  ["customer", "冲过一次，咖啡也出来了，但我还是没看见滤篮。"],
  ["vera", "设备记录和复秤重量都像是配件在箱内，我先停下补发再核对。"],
  ["customer", "那你们快点确认具体藏在哪，我不想收到重复配件。"],
]

// r3-overlap-before
[
  ["customer", "蒸汽嘴缺了，今晚营业前能补到吗？"],
  ["vera", "机器其他功能正常，今晚主要需要做奶咖，对吗？"],
  ["customer", "对，六点开始营业，没有蒸汽嘴做不了奶泡。"],
  ["vera", "我核对缺件记录和同城送达时间。"],
  ["customer", "五点前到就行，不用给我换整机。"],
]

// r3-overlap-late
[
  ["customer", "接水管没装，我今晚直播要演示整套机器。"],
  ["vera", "没有接水管时机器无法正常进水，对吗？"],
  ["customer", "对，单补说明天到，但直播是今晚八点。"],
  ["vera", "我查今晚能恢复的替换方案，不能只按单补处理。"],
  ["customer", "只要直播前能正常用，怎么恢复都可以。"],
]

// r3-b-only
[
  ["customer", "冷藏柜压缩机坏了，明早开店，备件却要两天后。"],
  ["vera", "现在柜内无法保持低温，商品今晚就需要转移吗？"],
  ["customer", "已经开始升温了，明早前必须有能工作的柜子。"],
  ["vera", "我查今晚能到的替换柜，不等两天后的压缩机。"],
  ["customer", "可以，先保证明早正常开店。"],
]

// r3-neither
[
  ["customer", "机器声音怪怪的，我也说不上哪里不对。"],
  ["vera", "声音出现在开机、研磨还是出液时？功能目前正常吗？"],
  ["customer", "研磨时更明显，但现在还能把豆磨出来。"],
  ["vera", "信息还不足，我先记录声音和使用状态，安排进一步诊断。"],
  ["customer", "好，先别乱寄配件，确认问题再处理。"],
]

// r3-safety
[
  ["customer", "碰到机身会发麻，我已经拔电了，这是什么情况？"],
  ["vera", "请保持断电，不要再次触碰机身或自行拆机。"],
  ["customer", "刚才只碰了一下，没有人受伤，但我不敢再用了。"],
  ["vera", "这单先按疑似漏电隔离，普通配件处理不适用。"],
  ["customer", "好，请尽快安排安全替换。"],
]
```

- [ ] **Step 2: Remove the migration branch and add the full content contract**

After every `make` call uses a dialogue array, change `CaseInput.dialogue` and the `make` argument to `DelegatedDialogue`, then replace the migration-safe branch with:

```ts
openingTranscript: authorDelegatedDialogue(input.id, input.dialogue),
```

Add to `scenario.test.ts`:

```ts
it("authors every delegated case as a complete multi-turn customer conversation", () => {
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

    const revealedText = run.revealedFacts.map((fact) => fact.visibleText);
    const preDecisionText = scenario.openingTranscript.map((line) => line.text).join("\n");
    for (const text of revealedText) expect(preDecisionText).not.toContain(text);
  }
});
```

Import `createNotebookBook` / `simulateCase` from `./engine` and use the already imported default disposition/policies.

- [ ] **Step 3: Run full scenario behavior tests**

Run: `npm test -- src/v03/scenario.test.ts src/v03/engine.test.ts src/v03/review.test.ts`

Expected: PASS; separate A/B and merged C histories retain their existing Round Three behavior differences.

- [ ] **Step 4: Commit Round Three content**

```bash
git add src/v03/scenario.ts src/v03/scenario.test.ts
git commit -m "content: expand unseen customer conversations"
```

### Task 5: Pure batch review model

**Files:**
- Create: `src/v03/batchReview.ts`
- Create: `src/v03/batchReview.test.ts`

- [ ] **Step 1: Write failing filter, sort, partition, and telemetry tests**

Create tests for this public contract:

```ts
export type ReviewFilter = "all" | "needs_owner" | "dissatisfied" | "satisfied" | "has_amount" | "has_new_records";
export type ReviewSort = "processing_order" | "amount_desc" | "followup_first";

export interface ReviewCaseEntry {
  readonly scenario: ScenarioDefinition;
  readonly run: CaseSimulation;
  readonly processingIndex: number;
  readonly tags: readonly ReviewCaseTag[];
}
```

Use the real Round One runs and assert:

```ts
expect(filterReviewCases(entries, "all")).toHaveLength(6);
expect(filterReviewCases(entries, "has_new_records").map((entry) => entry.run.scenarioId))
  .toEqual(["r1-phantom"]);
expect(filterReviewCases(entries, "dissatisfied").every((entry) =>
  entry.run.outcome.consequences.customerGoal !== "met"
)).toBe(true);
expect(sortReviewCases(entries, "amount_desc").map((entry) => entry.run.outcome.consequences.cashSpent))
  .toEqual([...entries.map((entry) => entry.run.outcome.consequences.cashSpent)].sort((a, b) => b - a));
expect(sortReviewCases(entries, "processing_order")).toEqual(entries);
```

Add partition assertions using `TEACHING_A.openingTranscript`:

```ts
expect(partitionTranscript(TEACHING_A.openingTranscript).conversation.every((line) =>
  line.speaker === "customer" || line.speaker === "vera"
)).toBe(true);
expect(partitionTranscript(TEACHING_A.openingTranscript).coaching.every((line) => line.speaker === "manager")).toBe(true);
expect(partitionTranscript(TEACHING_A.openingTranscript).businessRecords.every((line) =>
  line.speaker === "warehouse" || line.speaker === "system"
)).toBe(true);
```

Add an automatic event-order assertion for two runs:

```ts
recordAutomatedBatch(recorder, "round-one", "第一批完整放权", runs.slice(0, 2));
expect(recorder.snapshot().events.map((event) => event.type)).toEqual([
  "auto_case_started",
  "notebook_candidates_recalled",
  "business_action_executed",
  "customer_outcome_revealed",
  "auto_case_started",
  "notebook_candidates_recalled",
  "business_action_executed",
  "customer_outcome_revealed",
]);
```

- [ ] **Step 2: Run the new tests and verify RED**

Run: `npm test -- src/v03/batchReview.test.ts`

Expected: FAIL because `batchReview.ts` does not exist.

- [ ] **Step 3: Implement the pure model**

Create `src/v03/batchReview.ts` with:

```ts
import type { CaseSimulation, ScenarioDefinition, TranscriptLine } from "./types";
import type { V03TelemetryRecorder } from "./telemetry";

export type ReviewFilter = "all" | "needs_owner" | "dissatisfied" | "satisfied" | "has_amount" | "has_new_records";
export type ReviewSort = "processing_order" | "amount_desc" | "followup_first";
export type ReviewCaseTag = "needs_owner" | "dissatisfied" | "partial" | "satisfied" | "has_amount" | "high_amount" | "has_new_records";

export interface ReviewCaseEntry {
  readonly scenario: ScenarioDefinition;
  readonly run: CaseSimulation;
  readonly processingIndex: number;
  readonly tags: readonly ReviewCaseTag[];
}

export function tagsForRun(run: CaseSimulation): readonly ReviewCaseTag[] {
  const tags: ReviewCaseTag[] = [];
  const consequences = run.outcome.consequences;
  if (consequences.followupWork > 0 || run.decision.action === "hold_and_verify") tags.push("needs_owner");
  if (consequences.customerGoal === "met") tags.push("satisfied");
  else {
    tags.push("dissatisfied");
    if (consequences.customerGoal === "partial") tags.push("partial");
  }
  if (consequences.cashSpent > 0) tags.push("has_amount");
  if (consequences.cashSpent >= 200) tags.push("high_amount");
  if (run.revealedFacts.length > 0) tags.push("has_new_records");
  return tags;
}

export function buildReviewEntries(
  scenarios: readonly ScenarioDefinition[],
  runs: readonly CaseSimulation[],
): readonly ReviewCaseEntry[] {
  return scenarios.flatMap((scenario, processingIndex) => {
    const run = runs.find((candidate) => candidate.scenarioId === scenario.id);
    return run ? [{ scenario, run, processingIndex, tags: tagsForRun(run) }] : [];
  });
}

export function filterReviewCases(entries: readonly ReviewCaseEntry[], filter: ReviewFilter) {
  if (filter === "all") return [...entries];
  const tag = filter === "has_new_records" ? "has_new_records" : filter;
  return entries.filter((entry) => entry.tags.includes(tag));
}

export function sortReviewCases(entries: readonly ReviewCaseEntry[], sort: ReviewSort) {
  const copy = [...entries];
  if (sort === "amount_desc") {
    return copy.sort((a, b) =>
      b.run.outcome.consequences.cashSpent - a.run.outcome.consequences.cashSpent
      || a.processingIndex - b.processingIndex
    );
  }
  if (sort === "followup_first") {
    return copy.sort((a, b) =>
      Number(b.tags.includes("needs_owner")) - Number(a.tags.includes("needs_owner"))
      || a.processingIndex - b.processingIndex
    );
  }
  return copy.sort((a, b) => a.processingIndex - b.processingIndex);
}

export function partitionTranscript(lines: readonly TranscriptLine[]) {
  return {
    conversation: lines.filter((line) => line.speaker === "customer" || line.speaker === "vera"),
    coaching: lines.filter((line) => line.speaker === "manager"),
    businessRecords: lines.filter((line) => line.speaker === "warehouse" || line.speaker === "system"),
  } as const;
}

export function recordAutomatedBatch(
  recorder: V03TelemetryRecorder,
  stage: string,
  batchLabel: string,
  runs: readonly CaseSimulation[],
): void {
  for (const run of runs) {
    recorder.record("auto_case_started", stage, { caseId: run.scenarioId, batch: batchLabel });
    recorder.record("notebook_candidates_recalled", stage, {
      caseId: run.scenarioId,
      candidatePageIds: run.decision.trace.candidatePages.map((candidate) => candidate.pageId),
      recalledPageId: run.decision.trace.recalledPageId,
      personalityReason: run.decision.trace.personalityReason,
    });
    recorder.record("business_action_executed", stage, {
      caseId: run.scenarioId,
      action: run.decision.action,
    });
    recorder.record("customer_outcome_revealed", stage, {
      caseId: run.scenarioId,
      outcome: run.outcome,
    });
  }
}
```

- [ ] **Step 4: Run tests and verify GREEN**

Run: `npm test -- src/v03/batchReview.test.ts src/v03/telemetry.test.ts`

Expected: PASS; filtering/sorting are stable and automatic events occur exactly once per supplied run.

- [ ] **Step 5: Commit the review model**

```bash
git add src/v03/batchReview.ts src/v03/batchReview.test.ts
git commit -m "feat: add automated batch review model"
```

### Task 6: Shared workbench and clear case detail

**Files:**
- Create: `src/v03/BatchReviewWorkspace.tsx`
- Modify: `src/v03/ReviewOneWorkspace.tsx`
- Modify: `src/v03/components.tsx:192-249`
- Modify: `src/v03/styles.css:108-260`

- [ ] **Step 1: Create the shared component contracts**

```ts
import { useMemo, useState, type ReactNode } from "react";
import type {
  CaseSimulation,
  NotebookBookVersion,
  ScenarioDefinition,
  TranscriptLine,
} from "./types";

export interface BatchReviewWorkspaceProps {
  readonly label: string;
  readonly scenarios: readonly ScenarioDefinition[];
  readonly runs: readonly CaseSimulation[];
  readonly book: NotebookBookVersion;
  readonly sourceName: (caseId: string) => string;
  readonly selectedCaseId?: string;
  readonly onOpenCase: (caseId: string) => void;
  readonly onBackToBatch: () => void;
  readonly renderEulerLine?: (line: TranscriptLine) => ReactNode;
  readonly detailActions?: ReactNode;
}

export interface CompletedCaseDetailProps {
  readonly scenario: ScenarioDefinition;
  readonly run: CaseSimulation;
  readonly book: NotebookBookVersion;
  readonly sourceName: (caseId: string) => string;
  readonly onBack: () => void;
  readonly renderEulerLine?: (line: TranscriptLine) => ReactNode;
  readonly children?: ReactNode;
}
```

`BatchReviewWorkspace` owns `ReviewFilter` and `ReviewSort` state internally so opening and closing a case preserves the owner's view.

- [ ] **Step 2: Implement the list surface**

Render filter buttons with `aria-pressed`, a native select for sorting, a count (`显示 N / 总计 M`), and cards from `filterReviewCases(sortReviewCases(...))`.

Each card must display:

```tsx
<span>{entry.run.customer}</span>
<strong>{entry.scenario.openingTranscript.find((line) => line.speaker === "customer")?.text}</strong>
<p>{entry.run.outcome.summary}</p>
<b>¥{entry.run.outcome.consequences.cashSpent}</b>
```

Render only labels derived from `entry.tags` using this copy:

```ts
const TAG_COPY: Record<ReviewCaseTag, string> = {
  needs_owner: "需要老板处理",
  dissatisfied: "客户不满意",
  partial: "部分达成",
  satisfied: "客户满意",
  has_amount: "有处理金额",
  high_amount: "高金额",
  has_new_records: "处理后有新记录",
};
```

Do not read `scenario.role` in this component.

When no cases match, render:

```tsx
<div className="v03-review-empty">
  <strong>这个筛选下没有 case</strong>
  <button type="button" onClick={() => setFilter("all")}>查看全部</button>
</div>
```

- [ ] **Step 3: Implement the selected-case detail**

The left column heading is `客户与欧拉的完整对话`. It receives only `partitionTranscript(run.transcript).conversation`; no fact list follows it.

The right column uses these four headings:

```text
欧拉注意到了什么
欧拉想起了哪位客户
所以欧拉怎么回复
后来发生了什么
```

For `欧拉注意到了什么`, render `run.knownFacts` with their source labels. For notebook reasoning, resolve candidate pages from `book.pagesById`, show the recalled page sentence/source customer, then show the `knownFacts` matching `run.decision.trace.matchedFactIds`. For base behavior say `没有一页经验足够像，欧拉按自己的工作习惯停下来核对。`; for hard policy say `安全要求先接管了这单，欧拉没有翻普通经验。`.

Under `后来发生了什么`, render revealed facts first, then the customer's last transcript line, outcome summary, follow-up state, customer goal, and handling amount.

- [ ] **Step 4: Separate the live coaching conversation from guidance and records**

Replace `ChatThread` with:

```ts
export function ConversationThread({
  lines,
  renderEulerLine,
}: {
  lines: readonly TranscriptLine[];
  renderEulerLine?: (line: TranscriptLine) => ReactNode;
}) {
  const conversation = partitionTranscript(lines).conversation;
  return <section className="v03-conversation" aria-labelledby="conversation-heading">
    <h2 id="conversation-heading">客户与欧拉的完整对话</h2>
    {conversation.map((line) => line.speaker === "vera" && renderEulerLine
      ? renderEulerLine(line)
      : <article className={`v03-chat-line ${line.speaker}`} key={line.id}>
          <span>{line.speaker === "customer" ? "客户" : "欧拉"}</span>
          <p>{line.text}</p>
        </article>)}
  </section>;
}
```

In `renderCoach`, partition the teaching transcript once and render:

```tsx
const transcript = partitionTranscript(scenario.openingTranscript);

<div className="v03-workspace">
  <ConversationThread lines={transcript.conversation} />
  <div className="v03-coaching-context">
    <section><h2>你在旁边怎么教</h2>{transcript.coaching.map((line) => <p key={line.id}>{line.text}</p>)}</section>
    <section><h2>这单核对了哪些业务记录</h2>{transcript.businessRecords.map((line) => <p key={line.id}>{line.text}</p>)}</section>
    <section><h2>让欧拉带走哪条依据</h2>{choices.map((fact) => <FactChoice key={fact.id} fact={fact} selected={focus === fact.id} onClick={() => setFocus(fact.id)} />)}</section>
    <p>她会先照你选中的依据处理；结束后，再用自己的话总结经验。</p>
  </div>
</div>
```

Manager and warehouse/system lines must not be passed to `ConversationThread`.

- [ ] **Step 5: Compose Round One teaching without duplicating the workbench**

Refactor `ReviewOneWorkspace` to render `BatchReviewWorkspace`. Supply a custom `renderEulerLine` that makes Euler lines selectable and supply the proposal section as `CompletedCaseDetail` children. Preserve exact proposal lookup and confirmation callbacks.

- [ ] **Step 6: Remove ambiguous components**

Delete the old `ChatThread` and `TracePanel` exports after `V03App` no longer imports them. Keep `FactChoice`, `OutcomeStrip`, notebook components, and command buttons.

- [ ] **Step 7: Add responsive styles**

Use three list columns above 1050px, two below 1050px, one below 600px. Detail uses `minmax(320px, 1.1fr) minmax(300px, 0.9fr)` and collapses to one column below 900px. Use existing color tokens, ≤8px radii, visible focus rings, wrapping, and no nested decorative cards.

- [ ] **Step 8: Build and verify**

Run: `npm run build && npm test -- src/v03/batchReview.test.ts src/v03/review.test.ts`

Expected: PASS with no unused `ChatThread`/`TracePanel` imports.

- [ ] **Step 9: Commit the shared workbench**

```bash
git add src/v03/BatchReviewWorkspace.tsx src/v03/ReviewOneWorkspace.tsx src/v03/components.tsx src/v03/styles.css
git commit -m "feat: build the owner batch review workbench"
```

### Task 7: Automatic execution and three-round integration

**Files:**
- Modify: `src/v03/V03App.tsx:1-560`
- Modify: `src/v03/components.tsx:23-52`
- Modify: `src/v03/telemetry.test.ts`

- [ ] **Step 1: Replace derived batch runs with explicit completed-run state**

```ts
const [roundOneRuns, setRoundOneRuns] = useState<CaseSimulation[]>([]);
const [roundTwoRuns, setRoundTwoRuns] = useState<CaseSimulation[]>([]);
const [roundThreeRuns, setRoundThreeRuns] = useState<CaseSimulation[]>([]);
const [reviewTwoCaseId, setReviewTwoCaseId] = useState<string>();
const [reviewThreeCaseId, setReviewThreeCaseId] = useState<string>();
```

Delete `BatchPhase`, `batchIndex`, `batchPhase`, and the `useMemo` calls that resimulate batches from books.

- [ ] **Step 2: Add one automatic launcher**

```ts
const launchBatch = (
  batch: "round-one" | "round-two" | "round-three",
  nextBook: NotebookBookVersion,
): readonly CaseSimulation[] => {
  const scenarios = batch === "round-one"
    ? ROUND_ONE_CASES
    : batch === "round-two"
      ? ROUND_TWO_CASES
      : ROUND_THREE_CASES;
  const runs = simulateBatch(nextBook, scenarios);
  recordAutomatedBatch(recorder, batch, batch === "round-one"
    ? "第一批完整放权"
    : batch === "round-two"
      ? "第二批完整放权"
      : "第三批未知客户", runs);
  setCompletedRuns((current) => [
    ...current.filter((existing) => !runs.some((run) => run.scenarioId === existing.scenarioId)),
    ...runs,
  ]);
  if (batch === "round-one") setRoundOneRuns([...runs]);
  else if (batch === "round-two") setRoundTwoRuns([...runs]);
  else setRoundThreeRuns([...runs]);
  return runs;
};
```

Call it only from explicit teaching/review completion handlers, never from render or `useEffect`.

- [ ] **Step 3: Route directly to complete workbenches**

- Saving or skipping lesson A: set Round One book, call `launchBatch("round-one", next)`, then `go("review-one")`.
- Saving or skipping lesson B: set Round Two book, call `launchBatch("round-two", next)`, then `go("review-two")`.
- Finishing Round Two review: set Round Three book, call `launchBatch("round-three", next)`, then `go("end")`.

Delete `renderBatch`, `recordReason`, `recordResult`, `nextBatchCase`, and the render branches for `round-one`, `round-two`, and `round-three`. The stage strings may remain in `V03Stage` only as telemetry labels; no UI routes to them.

- [ ] **Step 4: Compose Round Two and Round Three workbenches**

At the top of `renderReviewTwo`, render the shared workbench with `ROUND_TWO_CASES`, `roundTwoRuns`, and `roundTwoBook`. Preserve notebook opening, shared/conflict citation choices, merge, note, keep, and strike actions below the workbench list/detail.

```tsx
<BatchReviewWorkspace
  label="第二批全部处理记录"
  scenarios={ROUND_TWO_CASES}
  runs={roundTwoRuns}
  book={roundTwoBook}
  sourceName={sourceName}
  selectedCaseId={reviewTwoCaseId}
  onOpenCase={setReviewTwoCaseId}
  onBackToBatch={() => setReviewTwoCaseId(undefined)}
/>
```

In `renderEnd`, render the shared workbench with `ROUND_THREE_CASES`, `roundThreeRuns`, and `roundThreeBook` before reflection/export. The selected-case back action clears only `reviewThreeCaseId`.

```tsx
<BatchReviewWorkspace
  label="第三批全部处理记录"
  scenarios={ROUND_THREE_CASES}
  runs={roundThreeRuns}
  book={roundThreeBook}
  sourceName={sourceName}
  selectedCaseId={reviewThreeCaseId}
  onOpenCase={setReviewThreeCaseId}
  onBackToBatch={() => setReviewThreeCaseId(undefined)}
/>
```

- [ ] **Step 5: Add automatic-execution regression tests**

In `src/v03/telemetry.test.ts`, call `recordAutomatedBatch` with all six real Round One runs and assert that it creates exactly 24 events, with each four-event slice equal to start -> recall -> action -> outcome for the corresponding case. The Task 10 browser test verifies `V03App` invokes this helper once rather than from a render path.

- [ ] **Step 6: Run full tests and build**

Run: `npm test && npm run build`

Expected: all tests pass; TypeScript reports no references to `batchIndex`, `batchPhase`, or the old batch controls.

- [ ] **Step 7: Commit automatic integration**

```bash
git add src/v03/V03App.tsx src/v03/components.tsx src/v03/telemetry.test.ts
git commit -m "feat: run each Euler batch automatically"
```

### Task 8: Global Euler rename

**Files:**
- Modify: every repository-tracked text file returned by the old-visible-name scan in Step 1
- Modify: `src/v03/telemetry.ts:76`
- Modify: tests containing the old visible name

- [ ] **Step 1: Capture the rename surface**

Run:

```bash
OLD_VISIBLE_NAME=$'\xE8\x96\x87\xE6\x8B\x89'
OLD_EXPORT_PREFIX='vera-v03-'
rg -l "$OLD_VISIBLE_NAME" --glob '!node_modules/**' --glob '!dist/**' > /tmp/zeroemployees-rename-files.txt
rg -n "${OLD_EXPORT_PREFIX}validation" src/v03
```

Expected: the first command lists current UI, historical UI, docs, specs, and tests; the second lists `src/v03/telemetry.ts`.

- [ ] **Step 2: Replace the Chinese product name mechanically**

Run:

```bash
OLD_VISIBLE_NAME=$'\xE8\x96\x87\xE6\x8B\x89'
rg -l -0 "$OLD_VISIBLE_NAME" --glob '!node_modules/**' --glob '!dist/**' | xargs -0 env OLD_VISIBLE_NAME="$OLD_VISIBLE_NAME" perl -pi -e 's/\Q$ENV{OLD_VISIBLE_NAME}\E/欧拉/g'
```

This intentionally updates archive documents and historical UI copy as requested. Do not replace internal transcript speaker `"vera"`, TypeScript identifiers such as `V03TelemetryRecorder`, case/page IDs, or telemetry event names.

- [ ] **Step 3: Fix the rename sentence and current export filename**

In the approved design spec, replace the mechanically degenerated rename sentence with `旧角色名 to 欧拉` if needed. In `src/v03/telemetry.ts` change:

```ts
link.download = `euler-v03-validation-${this.sessionId}.json`;
```

- [ ] **Step 4: Add export-name coverage**

Add and export this pure helper from `telemetry.ts`:

```ts
export function v03ExportFilename(sessionId: string): string {
  return `euler-v03-validation-${sessionId}.json`;
}
```

Use it from `download` and assert:

```ts
expect(v03ExportFilename("session-test")).toBe("euler-v03-validation-session-test.json");
```

- [ ] **Step 5: Verify no visible old name remains**

Run:

```bash
OLD_VISIBLE_NAME=$'\xE8\x96\x87\xE6\x8B\x89'
OLD_EXPORT_PREFIX='vera-v03-'
rg -n "$OLD_VISIBLE_NAME" --glob '!node_modules/**' --glob '!dist/**'
rg -n "${OLD_EXPORT_PREFIX}validation" src/v03
```

Expected: both commands return no matches. `rg -n 'speaker: "vera"|line.speaker === "vera"' src` must still return internal schema usages.

- [ ] **Step 6: Run tests/build and commit**

Run: `npm test && npm run build`

Expected: all renamed expected strings compile and pass.

```bash
git add -u
git add src/v03/telemetry.ts src/v03/telemetry.test.ts
git commit -m "refactor: rename the product character to Euler"
```

Before committing, inspect `git diff --cached --stat` and confirm no binary/generated files are staged.

### Task 9: Documentation alignment

**Files:**
- Modify: `README.md`
- Modify: `src/v03/README.md`
- Modify: `docs/VALIDATION_SLICE_V0_3.md`
- Modify: `docs/V03_CASE_VALIDATION_MATRIX.md`
- Modify: `docs/superpowers/specs/2026-07-16-conversation-and-reasoning-layout-design.md`

- [ ] **Step 1: Update current implementation documentation**

Document this exact current loop:

```text
教完一单 -> 欧拉自动处理整批 -> 老板筛选全部 case -> 打开完整聊天和判断依据 -> 自己决定是否教学
```

State that filters use only follow-up, satisfaction, handling amount, and later-record data; amounts are visible operational fields, not an economy; all 25 conversations are authored multi-turn content calibrated from JDDC/CSDS structures.

- [ ] **Step 2: Update the implementation map**

Add `batchReview.ts` and `BatchReviewWorkspace.tsx`, and remove claims that `V03App.tsx` provides per-case playback. Preserve the deterministic/non-production boundary.

- [ ] **Step 3: Update the matrix notes**

Keep hidden roles in the author validation matrix, but add: `这些后果轴和角色只用于作者验证，不进入老板工作台标签。` Workbench labels are derived only from observable run data.

- [ ] **Step 4: Mark the design implemented after verification**

Change the design status to `Approved and implemented in V0.3` only after Tasks 1-8 pass.

- [ ] **Step 5: Scan and commit**

Run:

```bash
CURRENT_DOCS=(README.md src/v03/README.md docs/VALIDATION_SLICE_V0_3.md docs/V03_CASE_VALIDATION_MATRIX.md)
OLD_VISIBLE_NAME=$'\xE8\x96\x87\xE6\x8B\x89'
OLD_EXPORT_PREFIX='vera-v03-'
rg -n '逐单播放|看她先翻了哪一页' "${CURRENT_DOCS[@]}"
rg -n "$OLD_VISIBLE_NAME" "${CURRENT_DOCS[@]}"
rg -n "${OLD_EXPORT_PREFIX}validation" "${CURRENT_DOCS[@]}"
git diff --check
```

Expected: no stale current-flow or old-name claims.

```bash
git add README.md src/v03/README.md docs/VALIDATION_SLICE_V0_3.md docs/V03_CASE_VALIDATION_MATRIX.md docs/superpowers/specs/2026-07-16-conversation-and-reasoning-layout-design.md
git commit -m "docs: describe automated Euler batch review"
```

### Task 10: Full verification and browser gate

**Files:**
- Verify all changed files; browser screenshots are temporary evidence and must not remain tracked.

- [ ] **Step 1: Run the complete automated verification**

Run:

```bash
npm test
npm run build
git diff --check
```

Expected: all tests and production build pass with no whitespace errors.

- [ ] **Step 2: Start the app**

Run: `npm run dev -- --host 127.0.0.1 --port 5174`

Expected: Vite serves `http://127.0.0.1:5174/`; use the next free port if occupied.

- [ ] **Step 3: Verify Round One automatic workbench**

Using the `playwright` skill at 1440×900:

1. Complete teaching A and save a broad page.
2. Confirm the next screen is immediately the six-case workbench; no per-case playback button appears.
3. Inspect local storage telemetry: exactly 6 repetitions of start -> recall -> action -> outcome.
4. Filter dissatisfied, satisfied, amount, later-record, and owner-needed cases; compare membership to the visible tags.
5. Sort by amount and verify descending exact `¥N` values.
6. Open the lowest card, confirm heading focus, then return and confirm filter/sort preservation.

- [ ] **Step 4: Verify full conversation and reasoning**

Open Peng Hao:

- left column contains exactly 7 customer/Euler messages and no manager/fact blocks;
- right column shows the four natural headings;
- `欧拉注意到了什么` does not contain revealed facts;
- `后来发生了什么` contains the two revealed device facts;
- mark the runtime Euler decision and verify the same three teaching proposals.

- [ ] **Step 5: Verify Round Two and Round Three workbenches**

Continue through teaching B and Round Two review. Confirm all 7 cases are immediately available, detail inspection works, and merge citations/actions remain usable. Finish with keep-separate or merge, confirm Round Three opens as a 10-case workbench before final reflection.

- [ ] **Step 6: Verify mobile and names**

At 390×844 verify one-column list/detail, no horizontal overflow, no overlap, usable filters/sort, and conversation-first reading order. Search page text through the complete flow for the old visible name; expected no matches. Trigger export and verify the download filename begins `euler-v03-validation-`.

- [ ] **Step 7: Inspect final repository state**

Run:

```bash
git status --short --untracked-files=all
git diff --check
OLD_VISIBLE_NAME=$'\xE8\x96\x87\xE6\x8B\x89'
OLD_EXPORT_PREFIX='vera-v03-'
rg -n "$OLD_VISIBLE_NAME" --glob '!node_modules/**' --glob '!dist/**'
rg -n "${OLD_EXPORT_PREFIX}validation" --glob '!node_modules/**' --glob '!dist/**'
```

Expected: no generated browser artifacts, no old visible name, and only intentional implementation changes.
