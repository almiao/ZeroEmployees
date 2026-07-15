# Owner-Selected Case Teaching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the preselected first review with an owner-driven flow where the player opens any completed case, marks one Vera reply, reviews bounded sourced proposals, and explicitly confirms at most one notebook change.

**Architecture:** Give every transcript line a deterministic identity, then place proposal lookup and confirmation in a pure `review.ts` boundary. A focused `ReviewOneWorkspace.tsx` renders the batch/detail/proposal states, while `V03App.tsx` owns transient selection state, telemetry, and progression to the unchanged second teaching round.

**Tech Stack:** TypeScript 7, React 19, Vitest 4, Vite 8, Phosphor Icons, CSS.

---

## File Map

- Modify `src/v03/types.ts`: add stable transcript identity and the bounded review/proposal contracts.
- Modify `src/v03/scenario.ts`: author deterministic IDs for all opening transcript lines.
- Modify `src/v03/engine.ts`: assign deterministic IDs to runtime Vera and customer-result lines.
- Modify `src/v03/engine.test.ts`: update typed fixtures and prove runtime transcript identity.
- Modify `src/v03/scenario.test.ts`: prove all authored transcript IDs are unique and stable within a case.
- Create `src/v03/review.ts`: validate marked replies, return authored proposals, and confirm effects through immutable engine operations.
- Create `src/v03/review.test.ts`: cover exact lookup, invalid sources/pages, no fabricated lessons, immutable writes, and unchanged-book identity.
- Create `src/v03/ReviewOneWorkspace.tsx`: render unranked batch records, one case detail, Vera reply marking, proposal selection, and explicit confirmation.
- Modify `src/v03/V03App.tsx`: own the first-review selection state, connect the proposal boundary, record discovery telemetry, and remove the preselected Peng Hao controls.
- Modify `src/v03/telemetry.test.ts`: document the discovery event sequence and payload contract.
- Modify `src/v03/styles.css`: add responsive batch/detail/proposal layouts without incident-answer styling.
- Modify `README.md`, `src/v03/README.md`, and `docs/VALIDATION_SLICE_V0_3.md`: describe the implemented owner-selected review loop and authored-now/AI-later proposal boundary.

### Task 1: Stable transcript identities

**Files:**
- Modify: `src/v03/types.ts:44-48`
- Modify: `src/v03/scenario.ts:53-161`
- Modify: `src/v03/engine.ts:340-369`
- Modify: `src/v03/engine.test.ts:16-132,284-292`
- Modify: `src/v03/scenario.test.ts:45-89`

- [ ] **Step 1: Write failing identity assertions**

Add this assertion to the existing `simulateCase` test in `src/v03/engine.test.ts`:

```ts
expect(result.transcript.at(-2)).toEqual({
  id: "conflict-case-decision",
  speaker: "vera",
  text: "我先把少的那件补上。",
});
expect(result.transcript.at(-1)).toEqual({
  id: "conflict-case-outcome",
  speaker: "customer",
  text: "这样就行。",
});
```

Add this test to `src/v03/scenario.test.ts`:

```ts
it("gives every authored transcript line a stable case-local identity", () => {
  for (const scenario of V03_ALL_CASES) {
    const ids = scenario.openingTranscript.map((line) => line.id);
    expect(ids.every((id) => id.startsWith(`${scenario.id}-opening-`))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  }
});
```

Update the two inline `ScenarioDefinition` fixtures in `src/v03/engine.test.ts` so TypeScript can continue past the new required field once it is introduced:

```ts
openingTranscript: [{ id: "source-a-opening-1", speaker: "customer", text: "箱里没有滤篮。" }],
```

```ts
openingTranscript: [{ id: `${id}-opening-1`, speaker: "customer", text: "机器少了一个小件，录像已经确认。" }],
```

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- src/v03/engine.test.ts src/v03/scenario.test.ts`

Expected: FAIL because `TranscriptLine` has no required `id`, runtime lines do not contain IDs, and authored scenarios do not create opening IDs.

- [ ] **Step 3: Add the required transcript ID and deterministic constructors**

Change `TranscriptLine` in `src/v03/types.ts` to:

```ts
export interface TranscriptLine {
  id: string;
  speaker: "customer" | "vera" | "warehouse" | "system" | "manager";
  text: string;
}
```

Change the generic case opening in `authoredCase`:

```ts
openingTranscript: [{
  id: `${input.id}-opening-1`,
  speaker: "customer",
  text: input.opening,
}],
```

Replace the `lines` helper with:

```ts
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
```

Insert `"teach-lin-mo",` immediately after the opening parenthesis of the existing `TEACHING_A` `lines(` call, and insert `"teach-zhou-ke",` at the same position in the existing `TEACHING_B` call. Do not change the authored dialogue tuples.

```ts
openingTranscript: lines(
  "teach-lin-mo",
  ["customer", "整套咖啡机不能用，下午搬家前必须处理。"],
  ["vera", "亲，我先给您整机退款，肯定不耽误。"],
  ["manager", "先问清楚：整套不能用，具体少了什么？"],
  ["customer", "主机能开，只是箱里没有滤篮。"],
  ["manager", "再看开箱录像和同城库存。"],
  ["warehouse", "录像确认滤篮槽为空；同款滤篮十一点前可送到。"],
  ["vera", "懂了，主机不用退，我只补滤篮。"],
),
```

```ts
openingTranscript: lines(
  "teach-zhou-ke",
  ["customer", "商用机没有水箱，明早六点开摊，你们今晚得让我能用。"],
  ["vera", "水箱能单独补，我先寄一个就行。"],
  ["manager", "别只看能不能补，问什么时候能到。"],
  ["warehouse", "水箱后天到；同城有一台整机今晚可以换。"],
  ["customer", "后天到没有意义，我明早就要营业。"],
  ["manager", "客户要的不是一只水箱，是明早能开摊。"],
  ["vera", "我明白了。便宜的补法赶不上，就换成能按时恢复的方案。"],
),
```

Change the runtime suffix in `simulateCase`:

```ts
transcript: [
  ...input.scenario.openingTranscript,
  { id: `${input.scenario.id}-decision`, speaker: "vera", text: decision.text },
  { id: `${input.scenario.id}-outcome`, speaker: "customer", text: outcome.customerReply },
],
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- src/v03/engine.test.ts src/v03/scenario.test.ts`

Expected: both files PASS, including stable `-decision`, `-outcome`, and `-opening-N` IDs.

- [ ] **Step 5: Commit the identity contract**

```bash
git add src/v03/types.ts src/v03/scenario.ts src/v03/engine.ts src/v03/engine.test.ts src/v03/scenario.test.ts
git commit -m "feat: add stable V0.3 transcript identities"
```

### Task 2: Bounded authored proposal lookup

**Files:**
- Modify: `src/v03/types.ts:44-65`
- Create: `src/v03/review.ts`
- Create: `src/v03/review.test.ts`

- [ ] **Step 1: Add failing lookup and validation tests**

Create `src/v03/review.test.ts` with shared setup using the real first-round scenario and a broad Page A:

```ts
import { describe, expect, it } from "vitest";
import { compileMemoryDraft, createNotebookBook, saveMemoryDraft, simulateCase } from "./engine";
import { getTeachingProposals } from "./review";
import {
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  ROUND_ONE_CASES,
  TEACHING_A,
  TEACHING_EPISODE_A,
} from "./scenario";

function reviewFixture() {
  const draftA = compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A);
  const book = saveMemoryDraft(
    createNotebookBook("book-0"),
    draftA,
    "broad",
    "page-a",
    "book-a",
    "lesson-a",
  );
  const runs = ROUND_ONE_CASES.map((scenario) => simulateCase({
    scenario,
    notebook: book,
    disposition: DEFAULT_DISPOSITION,
    hardPolicies: DEFAULT_HARD_POLICIES,
  }));
  return { book, draftA, runs };
}

describe("V0.3 owner-selected case review", () => {
  it("returns all three authored choices only for Peng Hao's exact Vera reply", () => {
    const { book, draftA, runs } = reviewFixture();
    const proposals = getTeachingProposals(
      { scenarioId: "r1-phantom", transcriptLineId: "r1-phantom-decision" },
      { book, runs, revisionDraftsByFamily: { [draftA.familyId]: draftA } },
    );

    expect(proposals.map((proposal) => proposal.effect.kind)).toEqual([
      "append_note",
      "revise_scope",
      "keep_book",
    ]);
    expect(proposals.every((proposal) =>
      proposal.sourceCaseIds.includes("r1-phantom")
      && proposal.sourceTranscriptLineIds.includes("r1-phantom-decision")
    )).toBe(true);
  });

  it("does not fabricate a behavioral lesson for another valid Vera reply", () => {
    const { book, draftA, runs } = reviewFixture();
    const proposals = getTeachingProposals(
      { scenarioId: "r1-filter", transcriptLineId: "r1-filter-decision" },
      { book, runs, revisionDraftsByFamily: { [draftA.familyId]: draftA } },
    );

    expect(proposals.map((proposal) => proposal.effect.kind)).toEqual(["keep_book"]);
  });

  it("rejects missing cases, missing lines, and non-Vera targets", () => {
    const { book, draftA, runs } = reviewFixture();
    const context = { book, runs, revisionDraftsByFamily: { [draftA.familyId]: draftA } };

    expect(() => getTeachingProposals(
      { scenarioId: "missing", transcriptLineId: "missing-decision" },
      context,
    )).toThrow("completed case missing does not exist");
    expect(() => getTeachingProposals(
      { scenarioId: "r1-filter", transcriptLineId: "missing-line" },
      context,
    )).toThrow("completed case r1-filter has no transcript line missing-line");
    expect(() => getTeachingProposals(
      { scenarioId: "r1-filter", transcriptLineId: "r1-filter-opening-1" },
      context,
    )).toThrow("review target must be a Vera reply");
  });
});
```

- [ ] **Step 2: Run the new test and verify RED**

Run: `npm test -- src/v03/review.test.ts`

Expected: FAIL because `./review`, `CaseReviewTarget`, and proposal contracts do not exist.

- [ ] **Step 3: Add the proposal contract to `types.ts`**

Add after `TranscriptLine`:

```ts
export interface CaseReviewTarget {
  scenarioId: string;
  transcriptLineId: string;
}

export type TeachingProposalEffect =
  | { kind: "append_note"; pageId: string; note: PageNote }
  | { kind: "revise_scope"; pageId: string; scope: MemoryScope }
  | { kind: "keep_book" };

export interface TeachingProposal {
  id: string;
  sourceCaseIds: readonly string[];
  sourceTranscriptLineIds: readonly string[];
  label: string;
  notebookSentence: string | null;
  effect: TeachingProposalEffect;
}
```

TypeScript permits these references before the later `MemoryScope` and `PageNote` declarations.

- [ ] **Step 4: Implement exact-target authored lookup in `review.ts`**

Create `src/v03/review.ts` with these public boundaries and helpers:

```ts
import type {
  CaseReviewTarget,
  CaseSimulation,
  MemoryDraft,
  NotebookBookVersion,
  TeachingProposal,
  TranscriptLine,
} from "./types";

export interface TeachingProposalContext {
  book: NotebookBookVersion;
  runs: readonly CaseSimulation[];
  revisionDraftsByFamily: Readonly<Record<string, MemoryDraft>>;
}

function requireReviewReply(
  target: CaseReviewTarget,
  runs: readonly CaseSimulation[],
): { run: CaseSimulation; line: TranscriptLine } {
  const run = runs.find((candidate) => candidate.scenarioId === target.scenarioId);
  if (!run) throw new Error(`completed case ${target.scenarioId} does not exist`);
  const line = run.transcript.find((candidate) => candidate.id === target.transcriptLineId);
  if (!line) throw new Error(`completed case ${target.scenarioId} has no transcript line ${target.transcriptLineId}`);
  if (line.speaker !== "vera") throw new Error("review target must be a Vera reply");
  return { run, line };
}

function keepProposal(target: CaseReviewTarget): TeachingProposal {
  return {
    id: `${target.scenarioId}-${target.transcriptLineId}-keep`,
    sourceCaseIds: [target.scenarioId],
    sourceTranscriptLineIds: [target.transcriptLineId],
    label: "这次先不教",
    notebookSentence: null,
    effect: { kind: "keep_book" },
  };
}

export function getTeachingProposals(
  target: CaseReviewTarget,
  context: TeachingProposalContext,
): readonly TeachingProposal[] {
  const { run } = requireReviewReply(target, context.runs);
  const keep = keepProposal(target);
  if (target.scenarioId !== "r1-phantom" || target.transcriptLineId !== "r1-phantom-decision") {
    return [keep];
  }

  const pageId = run.decision.trace.recalledPageId;
  if (!pageId || !context.book.activePageIds.includes(pageId)) return [keep];
  const page = context.book.pagesById[pageId];
  if (!page) return [keep];

  const proposals: TeachingProposal[] = [{
    id: "peng-verify-before-dispatch",
    sourceCaseIds: [target.scenarioId],
    sourceTranscriptLineIds: [target.transcriptLineId],
    label: "补一句：先核实再补发",
    notebookSentence: "但设备已经正常用过，或记录互相冲突时，先确认是真的缺了。",
    effect: {
      kind: "append_note",
      pageId,
      note: {
        id: "peng-evidence-note",
        sourceCaseId: "r1-phantom",
        sourceFactIds: ["r1-phantom-2", "r1-phantom-3"],
        sentence: "但设备已经正常用过，或记录互相冲突时，先确认是真的缺了。",
        whenAnySignals: ["evidence_conflict", "used_successfully"],
        overrideAction: "hold_and_verify",
      },
    },
  }];

  const draft = context.revisionDraftsByFamily[page.familyId];
  const exact = draft?.options.find((option) => option.scope === "exact");
  if (draft && exact && page.scope !== "exact") {
    proposals.push({
      id: "peng-narrow-confirmed-same-product",
      sourceCaseIds: [target.scenarioId],
      sourceTranscriptLineIds: [target.transcriptLineId],
      label: "把原经验圈窄到同款确认缺件",
      notebookSentence: `${draft.before}${exact.phrase}${draft.after}`,
      effect: { kind: "revise_scope", pageId, scope: "exact" },
    });
  }
  proposals.push(keep);
  return proposals;
}
```

- [ ] **Step 5: Run proposal lookup tests and verify GREEN**

Run: `npm test -- src/v03/review.test.ts`

Expected: 3 tests PASS; Peng Hao returns append/narrow/keep, another case returns keep only, and invalid targets throw.

- [ ] **Step 6: Commit proposal lookup**

```bash
git add src/v03/types.ts src/v03/review.ts src/v03/review.test.ts
git commit -m "feat: add sourced V0.3 teaching proposals"
```

### Task 3: Atomic proposal confirmation

**Files:**
- Modify: `src/v03/review.ts`
- Modify: `src/v03/review.test.ts`

- [ ] **Step 1: Add failing confirmation tests**

Extend imports in `src/v03/review.test.ts` with `confirmTeachingProposal`, then add:

```ts
it("confirms append and revise proposals through immutable notebook versions", () => {
  const { book, draftA, runs } = reviewFixture();
  const context = { book, runs, revisionDraftsByFamily: { [draftA.familyId]: draftA } };
  const proposals = getTeachingProposals(
    { scenarioId: "r1-phantom", transcriptLineId: "r1-phantom-decision" },
    context,
  );
  const appended = confirmTeachingProposal(proposals[0], context);
  const narrowed = confirmTeachingProposal(proposals[1], context);

  expect(appended).not.toBe(book);
  expect(appended.parentId).toBe(book.id);
  expect(appended.pagesById[appended.activePageIds[0]].notes.at(-1)?.id).toBe("peng-evidence-note");
  expect(narrowed).not.toBe(book);
  expect(narrowed.parentId).toBe(book.id);
  expect(narrowed.pagesById[narrowed.activePageIds[0]].scope).toBe("exact");
  expect(narrowed.pagesById[narrowed.activePageIds[0]].sourceCaseIds).toContain("r1-phantom");
  expect(narrowed.pagesById[narrowed.activePageIds[0]].sourceFactIds).toEqual(
    expect.arrayContaining(["r1-phantom-2", "r1-phantom-3"]),
  );
  expect(book.pagesById["page-a"].notes).toEqual([]);
});

it("keeps the exact book object when the owner declines to teach", () => {
  const { book, draftA, runs } = reviewFixture();
  const context = { book, runs, revisionDraftsByFamily: { [draftA.familyId]: draftA } };
  const keep = getTeachingProposals(
    { scenarioId: "r1-filter", transcriptLineId: "r1-filter-decision" },
    context,
  )[0];

  expect(confirmTeachingProposal(keep, context)).toBe(book);
});

it("rejects stale or untraceable proposals before mutating the notebook", () => {
  const { book, draftA, runs } = reviewFixture();
  const context = { book, runs, revisionDraftsByFamily: { [draftA.familyId]: draftA } };
  const [proposal] = getTeachingProposals(
    { scenarioId: "r1-phantom", transcriptLineId: "r1-phantom-decision" },
    context,
  );

  expect(() => confirmTeachingProposal({
    ...proposal,
    sourceTranscriptLineIds: ["missing-line"],
  }, context)).toThrow("proposal source line missing-line does not exist");
  if (proposal.effect.kind !== "append_note") throw new Error("expected append-note proposal");
  expect(() => confirmTeachingProposal({
    ...proposal,
    effect: { ...proposal.effect, pageId: "missing-page" },
  }, context)).toThrow("proposal page missing-page is not active");
  expect(() => confirmTeachingProposal({
    ...proposal,
    effect: {
      ...proposal.effect,
      note: { ...proposal.effect.note, sourceFactIds: ["r1-phantom-1"] },
    },
  }, context)).toThrow("page note facts must come from the source case's later records");
});
```

- [ ] **Step 2: Run confirmation tests and verify RED**

Run: `npm test -- src/v03/review.test.ts`

Expected: FAIL because `confirmTeachingProposal` is not exported.

- [ ] **Step 3: Implement source validation and one-effect confirmation**

Add `import { appendPageNote, revisePageScope } from "./engine";` to `src/v03/review.ts`, then add:

```ts
function validateProposalSources(
  proposal: TeachingProposal,
  runs: readonly CaseSimulation[],
): void {
  if (proposal.sourceCaseIds.length === 0 || proposal.sourceTranscriptLineIds.length === 0) {
    throw new Error("proposal must cite a case and Vera reply");
  }
  for (const caseId of proposal.sourceCaseIds) {
    if (!runs.some((run) => run.scenarioId === caseId)) {
      throw new Error(`proposal source case ${caseId} does not exist`);
    }
  }
  const sourceRuns = runs.filter((run) => proposal.sourceCaseIds.includes(run.scenarioId));
  for (const lineId of proposal.sourceTranscriptLineIds) {
    const line = sourceRuns.flatMap((run) => run.transcript).find((candidate) => candidate.id === lineId);
    if (!line) throw new Error(`proposal source line ${lineId} does not exist`);
    if (line.speaker !== "vera") throw new Error(`proposal source line ${lineId} is not a Vera reply`);
  }
}

function requireProposalPage(book: NotebookBookVersion, pageId: string) {
  if (!book.activePageIds.includes(pageId)) throw new Error(`proposal page ${pageId} is not active`);
  const page = book.pagesById[pageId];
  if (!page) throw new Error(`proposal page ${pageId} does not exist`);
  return page;
}

export function confirmTeachingProposal(
  proposal: TeachingProposal,
  context: TeachingProposalContext,
): NotebookBookVersion {
  validateProposalSources(proposal, context.runs);
  if (proposal.effect.kind === "keep_book") return context.book;

  const page = requireProposalPage(context.book, proposal.effect.pageId);
  const pageWasUsedBySource = context.runs.some((run) =>
    proposal.sourceCaseIds.includes(run.scenarioId)
    && run.decision.trace.recalledPageId === page.id
  );
  if (!pageWasUsedBySource) throw new Error(`proposal source cases did not use page ${page.id}`);
  const suffix = proposal.id.replace(/[^a-z0-9-]/gi, "-");
  if (proposal.effect.kind === "append_note") {
    if (!proposal.sourceCaseIds.includes(proposal.effect.note.sourceCaseId)) {
      throw new Error("page note source must be one of the proposal source cases");
    }
    const sourceRun = context.runs.find((run) => run.scenarioId === proposal.effect.note.sourceCaseId);
    const revealedIds = new Set(sourceRun?.revealedFacts.map((fact) => fact.id) ?? []);
    if (!proposal.effect.note.sourceFactIds.every((factId) => revealedIds.has(factId))) {
      throw new Error("page note facts must come from the source case's later records");
    }
    return appendPageNote(context.book, {
      pageId: page.id,
      note: proposal.effect.note,
      nextPageId: `${page.id}-${suffix}`,
      nextBookId: `${context.book.id}-${suffix}`,
      teachingWindowId: "review-one",
    });
  }

  const draft = context.revisionDraftsByFamily[page.familyId];
  if (!draft) throw new Error(`no revision draft for page family ${page.familyId}`);
  const sourceRuns = context.runs.filter((run) => proposal.sourceCaseIds.includes(run.scenarioId));
  const sourcedDraft: MemoryDraft = {
    ...draft,
    sourceCaseIds: [...new Set([...draft.sourceCaseIds, ...proposal.sourceCaseIds])],
    sourceFactIds: [...new Set([
      ...draft.sourceFactIds,
      ...sourceRuns.flatMap((run) => run.revealedFacts.map((fact) => fact.id)),
    ])],
  };
  return revisePageScope(
    context.book,
    page.id,
    sourcedDraft,
    proposal.effect.scope,
    `${page.id}-${suffix}`,
    `${context.book.id}-${suffix}`,
    "review-one",
  );
}
```

- [ ] **Step 4: Run confirmation tests and verify GREEN**

Run: `npm test -- src/v03/review.test.ts`

Expected: all review tests PASS and the keep branch preserves reference identity.

- [ ] **Step 5: Run the complete domain suite**

Run: `npm test -- src/v03/engine.test.ts src/v03/scenario.test.ts src/v03/review.test.ts`

Expected: all three files PASS with no regression to recall, evidence timing, or immutable history.

- [ ] **Step 6: Commit atomic confirmation**

```bash
git add src/v03/review.ts src/v03/review.test.ts
git commit -m "feat: confirm V0.3 teaching proposals atomically"
```

### Task 4: Owner-selected review workspace

**Files:**
- Create: `src/v03/ReviewOneWorkspace.tsx`
- Modify: `src/v03/V03App.tsx:1-61,102-125,142-255,451-464,530-544`

- [ ] **Step 1: Add the missing workspace import and replacement render call**

Add the workspace import in `V03App.tsx` before creating its file so the build provides the RED check:

```ts
import { ReviewOneWorkspace } from "./ReviewOneWorkspace";
```

Replace `renderReviewOne` temporarily with:

```tsx
const renderReviewOne = () => <ReviewOneWorkspace
  scenarios={ROUND_ONE_CASES}
  runs={roundOneRuns}
  selectedCaseId={reviewCaseId}
  selectedTranscriptLineId={reviewTranscriptLineId}
  selectedProposalId={reviewProposalId}
  proposals={reviewProposals}
  onOpenCase={openReviewCase}
  onBackToBatch={leaveReviewCase}
  onMarkReply={markReviewReply}
  onSelectProposal={setReviewProposalId}
  onConfirmProposal={confirmReviewProposal}
/>;
```

- [ ] **Step 2: Run the build and verify RED**

Run: `npm run build`

Expected: FAIL because `ReviewOneWorkspace.tsx` and the new review state/callbacks do not exist.

- [ ] **Step 3: Create the focused presentational workspace**

Create `src/v03/ReviewOneWorkspace.tsx` with this prop contract:

```ts
import { ArrowLeft } from "@phosphor-icons/react";
import { Kicker, OutcomeStrip, PrimaryButton, SecondaryButton } from "./components";
import type {
  CaseSimulation,
  ScenarioDefinition,
  TeachingProposal,
  TranscriptLine,
} from "./types";

const SPEAKER_NAMES: Record<TranscriptLine["speaker"], string> = {
  customer: "客户",
  vera: "薇拉",
  warehouse: "仓库记录",
  system: "工作台",
  manager: "你",
};

interface ReviewOneWorkspaceProps {
  scenarios: readonly ScenarioDefinition[];
  runs: readonly CaseSimulation[];
  selectedCaseId?: string;
  selectedTranscriptLineId?: string;
  selectedProposalId?: string;
  proposals: readonly TeachingProposal[];
  onOpenCase: (caseId: string) => void;
  onBackToBatch: () => void;
  onMarkReply: (transcriptLineId: string) => void;
  onSelectProposal: (proposalId: string) => void;
  onConfirmProposal: () => void;
}
```

Export `ReviewOneWorkspace(props: ReviewOneWorkspaceProps)`. At the top of the function, pair completed runs with authored titles and resolve the selected run. When `selectedCaseId` is absent, render all six as neutral buttons with customer, title, outcome summary, revealed-record count, and follow-up state. Do not call `incident`, add `incident` classes, or include “反证/误伤/正确/错误/应教学” text.

```ts
const scenarioById = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
const run = selectedCaseId
  ? runs.find((candidate) => candidate.scenarioId === selectedCaseId)
  : undefined;
const scenario = run ? scenarioById.get(run.scenarioId) : undefined;
```

```tsx
return <section className="v03-view">
  <Kicker>第一次事后回顾</Kicker>
  <h1>薇拉做完了这一批。你想先复盘哪一单？</h1>
  <p className="v03-lead">每一单都可以打开。先看聊天和后续记录，再决定有没有一句话值得教。</p>
  <div className="v03-review-case-list">
    {runs.map((run) => {
      const scenario = scenarioById.get(run.scenarioId);
      if (!scenario) return null;
      return <button type="button" key={run.scenarioId} onClick={() => onOpenCase(run.scenarioId)}>
        <span>{run.customer}</span>
        <strong>{scenario.title}</strong>
        <p>{run.outcome.summary}</p>
        <small>{run.revealedFacts.length ? `处理后新增 ${run.revealedFacts.length} 条记录` : "没有新增外部记录"} · {run.outcome.consequences.followupWork ? `仍有 ${run.outcome.consequences.followupWork} 项后续` : "无需后续接手"}</small>
      </button>;
    })}
  </div>
</section>;
```

When a case is selected, render a back button, the full transcript, outcome, facts visible at decision time, and later records. Only Vera lines are buttons; customer/system/warehouse lines are plain articles. Marking a Vera reply uses its stable ID and sets `aria-pressed`:

```tsx
{run.transcript.map((line) => line.speaker === "vera" ? (
  <button
    className={`v03-review-reply${selectedTranscriptLineId === line.id ? " selected" : ""}`}
    type="button"
    key={line.id}
    aria-pressed={selectedTranscriptLineId === line.id}
    onClick={() => onMarkReply(line.id)}
  >
    <span>薇拉的回复</span><p>{line.text}</p><small>标记这句进行复盘</small>
  </button>
) : (
  <article className={`v03-chat-line ${line.speaker}`} key={line.id}>
    <span>{SPEAKER_NAMES[line.speaker]}</span><p>{line.text}</p>
  </article>
))}
```

Render the two evidence blocks in this order so later facts cannot be mistaken for decision-time knowledge:

```tsx
<section className="v03-known-records">
  <h2>薇拉回复时，工作台已有的记录</h2>
  {run.knownFacts.map((fact) => <p key={fact.id}>{fact.visibleText}</p>)}
</section>
<section className="v03-later-records">
  <h2>处理后才补进工作台的记录</h2>
  {run.revealedFacts.length
    ? run.revealedFacts.map((fact) => <p key={fact.id}>{fact.visibleText}</p>)
    : <p>这单处理后没有新增外部记录。</p>}
</section>
<OutcomeStrip run={run} />
```

Keep later records visually and semantically after the transcript; never place them in the “当时可见” block. Render proposal cards only when `selectedTranscriptLineId` exists. Each card shows `label` and the exact `notebookSentence` or “小本本保持原样”; confirmation remains a separate disabled-until-selected button:

```tsx
{selectedTranscriptLineId ? <section className="v03-teaching-proposals">
  <h2>这句回复可以沉淀成什么？</h2>
  {proposals.map((proposal) => <button
    type="button"
    key={proposal.id}
    className={selectedProposalId === proposal.id ? "selected" : ""}
    aria-pressed={selectedProposalId === proposal.id}
    onClick={() => onSelectProposal(proposal.id)}
  >
    <strong>{proposal.label}</strong>
    <p>{proposal.notebookSentence ?? "小本本保持原样。"}</p>
  </button>)}
  <PrimaryButton disabled={!selectedProposalId} onClick={onConfirmProposal}>
    确认这次复盘
  </PrimaryButton>
</section> : null}
```

- [ ] **Step 4: Add state and proposal callbacks to `V03App.tsx`**

Import `getTeachingProposals`, `confirmTeachingProposal`, `TeachingProposal`, and add:

```ts
const [reviewCaseId, setReviewCaseId] = useState<string>();
const [reviewTranscriptLineId, setReviewTranscriptLineId] = useState<string>();
const [reviewProposalId, setReviewProposalId] = useState<string>();

const reviewContext = useMemo(() => ({
  book,
  runs: roundOneRuns,
  revisionDraftsByFamily: { [draftA.familyId]: draftA },
}), [book, roundOneRuns, draftA]);

const reviewProposals = useMemo<readonly TeachingProposal[]>(() => {
  if (!reviewCaseId || !reviewTranscriptLineId) return [];
  return getTeachingProposals(
    { scenarioId: reviewCaseId, transcriptLineId: reviewTranscriptLineId },
    reviewContext,
  );
}, [reviewCaseId, reviewTranscriptLineId, reviewContext]);
```

Add handlers:

```ts
const openReviewCase = (caseId: string) => {
  if (!roundOneRuns.some((run) => run.scenarioId === caseId)) return;
  setReviewCaseId(caseId);
  setReviewTranscriptLineId(undefined);
  setReviewProposalId(undefined);
  recorder.record("case_review_opened", stage, { caseId });
};

const leaveReviewCase = () => {
  if (reviewCaseId) recorder.record("case_review_abandoned", stage, { caseId: reviewCaseId });
  setReviewCaseId(undefined);
  setReviewTranscriptLineId(undefined);
  setReviewProposalId(undefined);
};

const markReviewReply = (transcriptLineId: string) => {
  if (!reviewCaseId) return;
  if (reviewTranscriptLineId === transcriptLineId) {
    setReviewTranscriptLineId(undefined);
    setReviewProposalId(undefined);
    return;
  }
  const proposals = getTeachingProposals(
    { scenarioId: reviewCaseId, transcriptLineId },
    reviewContext,
  );
  setReviewTranscriptLineId(transcriptLineId);
  setReviewProposalId(undefined);
  recorder.record("vera_reply_marked", stage, { caseId: reviewCaseId, transcriptLineId });
  recorder.record("teaching_proposal_viewed", stage, {
    caseId: reviewCaseId,
    transcriptLineId,
    proposalIds: proposals.map((proposal) => proposal.id),
  });
};

const confirmReviewProposal = () => {
  const proposal = reviewProposals.find((candidate) => candidate.id === reviewProposalId);
  if (!proposal) return;
  const next = confirmTeachingProposal(proposal, reviewContext);
  if (proposal.effect.kind === "append_note") {
    recorder.record("memory_note_appended", stage, {
      pageId: proposal.effect.pageId,
      sourceCaseId: proposal.effect.note.sourceCaseId,
      sourceFactIds: proposal.effect.note.sourceFactIds,
    });
  } else if (proposal.effect.kind === "revise_scope") {
    recorder.record("memory_page_rephrased", stage, {
      pageId: proposal.effect.pageId,
      nextPageId: next.activePageIds.find((id) => !book.activePageIds.includes(id)) ?? null,
      scope: proposal.effect.scope,
    });
  } else {
    recorder.record("teaching_skipped", stage, { sourceCaseIds: proposal.sourceCaseIds });
  }
  recorder.record("teaching_proposal_confirmed", stage, {
    proposalId: proposal.id,
    resultingBookId: next.id,
  });
  finishReviewOne(next);
};
```

Delete `addRoundOneNote`, `narrowRoundOnePage`, the preselected `phantom` lookup, and their direct UI buttons. Remove the now-unused `revisePageScope` and `MagnifyingGlass` imports while preserving `appendPageNote` for the unchanged second review. Ensure entering `review-one` does not set any review selection; `reviewCaseId` must remain `undefined` until the player clicks. Clicking the currently marked reply a second time clears both reply and proposal selection.

- [ ] **Step 5: Run build and domain tests**

Run: `npm run build && npm test -- src/v03/review.test.ts src/v03/engine.test.ts src/v03/scenario.test.ts`

Expected: build succeeds and all focused tests PASS.

- [ ] **Step 6: Commit the review workspace**

```bash
git add src/v03/ReviewOneWorkspace.tsx src/v03/V03App.tsx
git commit -m "feat: let owners select V0.3 teaching cases"
```

### Task 5: Discovery telemetry contract

**Files:**
- Modify: `src/v03/telemetry.test.ts`
- Modify: `src/v03/V03App.tsx`

- [ ] **Step 1: Add a telemetry sequence test**

Add to `src/v03/telemetry.test.ts`:

```ts
it("records owner discovery before a teaching proposal is confirmed", () => {
  const recorder = new V03TelemetryRecorder(() => 10, () => "2026-07-15T00:00:00.000Z", "session-test");
  recorder.start("review-one");
  recorder.record("case_review_opened", "review-one", { caseId: "r1-phantom" });
  recorder.record("vera_reply_marked", "review-one", {
    caseId: "r1-phantom",
    transcriptLineId: "r1-phantom-decision",
  });
  recorder.record("teaching_proposal_viewed", "review-one", {
    proposalIds: ["peng-verify-before-dispatch", "peng-narrow-confirmed-same-product"],
  });
  recorder.record("teaching_proposal_confirmed", "review-one", {
    proposalId: "peng-verify-before-dispatch",
    resultingBookId: "book-a-peng-verify-before-dispatch",
  });

  expect(recorder.snapshot().events.slice(1).map((event) => event.type)).toEqual([
    "case_review_opened",
    "vera_reply_marked",
    "teaching_proposal_viewed",
    "teaching_proposal_confirmed",
  ]);
});
```

- [ ] **Step 2: Run the telemetry test**

Run: `npm test -- src/v03/telemetry.test.ts`

Expected: PASS because the recorder is intentionally schema-flexible; this test locks the event names and order used by `V03App.tsx`.

- [ ] **Step 3: Check event payloads against the app handlers**

Verify with:

```bash
rg -n 'case_review_opened|vera_reply_marked|teaching_proposal_viewed|teaching_proposal_confirmed|case_review_abandoned' src/v03/V03App.tsx src/v03/telemetry.test.ts
```

Expected: every event appears in `V03App.tsx`; the first four appear in order in the test; abandonment includes `caseId`.

- [ ] **Step 4: Commit telemetry coverage**

```bash
git add src/v03/V03App.tsx src/v03/telemetry.test.ts
git commit -m "test: cover V0.3 review discovery telemetry"
```

### Task 6: Responsive visual states and browser verification

**Files:**
- Modify: `src/v03/styles.css:159-180,190-226`

- [ ] **Step 1: Add stable batch/detail/proposal layout styles**

Add selectors for:

```css
.v03-review-case-list { margin: 22px 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
.v03-review-case-list > button { min-width: 0; padding: 14px; display: grid; gap: 6px; border: 1px solid var(--v03-line); border-radius: 6px; background: var(--v03-surface); color: var(--v03-text); cursor: pointer; text-align: left; }
.v03-review-case-list > button:hover { border-color: var(--v03-green); background: #eef4ef; }
.v03-review-case-list span, .v03-review-case-list small { color: var(--v03-muted); font-size: 0.65rem; line-height: 1.5; }
.v03-review-case-list strong { font-size: 0.82rem; line-height: 1.45; }
.v03-review-case-list p { margin: 0; color: var(--v03-soft); font-size: 0.74rem; line-height: 1.55; }
.v03-review-detail { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(280px, 0.8fr); gap: 18px; align-items: start; }
.v03-review-thread { min-width: 0; display: grid; gap: 12px; }
.v03-review-reply { width: 100%; padding: 11px 12px; display: grid; gap: 5px; border: 1px solid #b9cec0; border-radius: 6px; background: #e8f0ea; color: var(--v03-text); cursor: pointer; text-align: right; }
.v03-review-reply.selected { border-color: var(--v03-green); box-shadow: inset 3px 0 var(--v03-green); }
.v03-review-reply span, .v03-review-reply small { color: var(--v03-muted); font-size: 0.63rem; }
.v03-review-reply p { margin: 0; font-size: 0.8rem; line-height: 1.6; }
.v03-later-records { padding: 14px; border-left: 3px solid var(--v03-line-strong); background: var(--v03-surface); }
.v03-later-records h2 { margin-bottom: 9px; }
.v03-later-records p { margin: 6px 0 0; color: var(--v03-soft); font-size: 0.74rem; line-height: 1.55; }
.v03-teaching-proposals { min-width: 0; display: grid; gap: 9px; }
.v03-teaching-proposals > button:not(.v03-button) { width: 100%; padding: 13px; display: grid; gap: 6px; border: 1px solid var(--v03-line); border-radius: 6px; background: var(--v03-surface); color: var(--v03-text); cursor: pointer; text-align: left; }
.v03-teaching-proposals > button.selected { border-color: var(--v03-green); background: #eaf1eb; }
.v03-teaching-proposals strong { font-size: 0.78rem; line-height: 1.5; }
.v03-teaching-proposals p { margin: 0; color: var(--v03-soft); font-size: 0.72rem; line-height: 1.55; }
```

Extend responsive rules:

```css
@media (max-width: 900px) {
  .v03-review-detail { grid-template-columns: 1fr; }
}

@media (max-width: 600px) {
  .v03-review-case-list { grid-template-columns: 1fr; }
}
```

- [ ] **Step 2: Start the local server**

Run: `npm run dev -- --host 127.0.0.1 --port 5174`

Expected: Vite reports `http://127.0.0.1:5174/`; if occupied, use the next free port and record it for browser checks.

- [ ] **Step 3: Verify the complete desktop flow in a real browser**

Using the `playwright` skill, run through teaching A with broad scope, complete Round One, and verify at a 1440×900 viewport:

1. Review opens with six ordinary case buttons and no selected detail.
2. Visible text does not contain `反证`, `误伤`, `正确`, `错误`, or `触发事故的页`.
3. Open a successful case, inspect it, return to the batch, and open Peng Hao.
4. No proposal appears before a Vera reply is marked.
5. Mark `r1-phantom-decision`; three choices appear.
6. Select the append-note choice; the notebook is unchanged before pressing confirm.
7. Confirm; Page A receives the sourced note and the app advances to teaching B.

Expected: every assertion passes with no console error.

- [ ] **Step 4: Verify the mobile flow and capture screenshots**

Repeat the batch, Peng Hao detail, and proposal states at 390×844. Capture screenshots for all three states and inspect that text wraps, buttons remain inside the viewport, later records follow the transcript, and the fixed-format controls do not overlap.

Expected: one-column case list and detail/proposal layout, no horizontal scrolling, no blank content, and no overlap.

- [ ] **Step 5: Commit styling**

```bash
git add src/v03/styles.css
git commit -m "style: add responsive V0.3 case review workspace"
```

### Task 7: Update V0.3 documentation

**Files:**
- Modify: `README.md:1-7,25-30`
- Modify: `src/v03/README.md:1-12`
- Modify: `docs/VALIDATION_SLICE_V0_3.md:22-31,112-123,292-304,403-430`

- [ ] **Step 1: Update the top-level product summary**

Add this paragraph after the current V0.3 overview in `README.md`:

```md
第一次事后回顾采用“老板选 case、标记薇拉具体回复、查看有限教学提案、确认后才写入小本本”的流程。当前提案由作者预写并绑定来源 case/回复；未来可以由 AI 生成候选，但仍必须满足同一来源校验和显式确认契约。
```

Add the approved design spec to the document index:

```md
- [`docs/superpowers/specs/2026-07-15-owner-selected-case-teaching-design.md`](docs/superpowers/specs/2026-07-15-owner-selected-case-teaching-design.md):第一次事后回顾中由老板主动选择 case、标记回复并确认教学提案的交互契约。
```

- [ ] **Step 2: Update the implementation map**

Replace the relevant bullets in `src/v03/README.md` with:

```md
1. `types.ts`:不可变本子、双父融合页、稳定对话行 ID，以及带来源的有限教学提案契约。
2. `engine.ts`:事实驱动的多页召回、冲突、补句、改范围、融合和确定性对话结果。
3. `review.ts`:校验老板标记的薇拉回复，按具体 `(case, reply)` 返回作者提案，并在确认后调用不可变引擎。
4. `scenario.ts`:两位实时辅导客户和三批确定性案例矩阵；矩阵说明见 `docs/V03_CASE_VALIDATION_MATRIX.md`。
5. `ReviewOneWorkspace.tsx` / `V03App.tsx`:老板逐单复盘、标记具体回复、确认教学提案，以及后续双页冲突与再次放权。
6. `telemetry.ts`:V0.3 本地事件流和 `v03-1` JSON 导出。
```

- [ ] **Step 3: Align the validation spec with the implemented terms**

In `docs/VALIDATION_SLICE_V0_3.md`, rewrite section 3.2 so it explicitly states:

```md
玩家先看到第一批全部完成记录，不预选事故，也不显示作者标签。玩家一次打开一单，阅读完整聊天、处理结果和动作后新增记录，再标记一条具体的薇拉回复作为复盘对象。

只有标记回复后，系统才显示 2–3 个带来源的有限提案。当前提案由作者预写；未来 AI 可以生成候选，但不能自行选择 case、回复或写入小本本。玩家确认后最多生成一个不可变本子快照；选择“这次不教”则保留同一个本子对象并正常进入下一轮。
```

Keep “反证” only where it describes the temporal data model, and add this plain-language definition at the first remaining occurrence:

```md
这里的“反证”只指动作后出现、能够否定薇拉当时判断的新记录，例如设备已经正常冲煮的日志；它来自案例的 `revealedFactIds`，不是系统事后编的一句评价。玩家界面只把它显示为“处理后新增记录”。
```

Add acceptance checks:

```md
18. 第一次回顾初始状态没有预选 case；任意完成 case 都能打开，返回列表会清空已标记回复和提案选择。
19. 只有薇拉回复可标记；提案必须引用现存 case 和该回复的稳定 ID，确认前本子不变化。
20. 彭昊的执行回复给出“核实后补发 / 圈窄原经验 / 这次不教”三项；其他回复不为了奖励点击而伪造行为规则。
```

- [ ] **Step 4: Scan documentation for stale player-facing claims**

Run:

```bash
rg -n "彭昊留下的反证|把反证补在触发事故的页下|系统自动选择|预选事故" README.md src/v03/README.md docs/VALIDATION_SLICE_V0_3.md
```

Expected: no stale current-behavior claims; references may occur only when explicitly describing prohibited behavior.

- [ ] **Step 5: Commit documentation**

```bash
git add README.md src/v03/README.md docs/VALIDATION_SLICE_V0_3.md
git commit -m "docs: explain owner-selected V0.3 teaching"
```

### Task 8: Full verification and handoff

**Files:**
- Verify all changed files; no new code required.

- [ ] **Step 1: Run the complete test suite**

Run: `npm test`

Expected: all tests PASS, including `review.test.ts`, existing 100-test baseline, and the newly added identity/telemetry tests.

- [ ] **Step 2: Run the production build**

Run: `npm run build`

Expected: TypeScript and Vite both succeed with no unused imports, missing IDs, or JSX type errors.

- [ ] **Step 3: Inspect the final diff without disturbing prior work**

Run:

```bash
git status --short
git diff --check
git diff --stat
```

Expected: no whitespace errors; only the planned V0.3 code/docs plus the already-known evidence/matrix changes are present. Do not revert or overwrite the pre-existing evidence changes.

- [ ] **Step 4: Re-run the two decisive browser branches**

Verify both from a fresh reload:

1. Peng Hao → mark Vera reply → choose `keep_book` → confirm: Page A object/history stays unchanged and teaching B opens.
2. Peng Hao → mark Vera reply → choose append note → confirm: one new Page A version appears and teaching B opens.

Expected: both branches progress, only the second changes the notebook, and neither offers a per-case approval gate during later batches.

- [ ] **Step 5: Record final verification evidence**

In the implementation handoff, report exact test count, production-build result, tested browser URLs/viewports, and any residual gap. Do not claim production customer-service readiness; this remains a deterministic validation prototype.
