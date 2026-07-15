# V0.3 Notebook Conflict Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a playable V0.3 in `src/v03` where two sourced notebook pages form across three rounds, collide during delegated work, can be deliberately left alone or merged at the player's initiative, and produce distinct deterministic third-round outcomes.

**Architecture:** Preserve `src/v022` as a historical snapshot. V0.3 gets an immutable `NotebookBookVersion`, a fact-driven multi-page decision kernel, authored scenario packs, a stage-based React experience, and a local telemetry recorder. Player-facing components render people, notebook sentences, uses, and traces; internal signals, specificity, and personality tie-breaks never appear as editable rules.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Vitest 4, Phosphor icons, browser-local JSON export.

---

## File Structure

- Create `src/v03/types.ts`: V0.3 facts, pages, immutable book snapshots, candidates, traces, merge proposals, simulations, and authored scenario contracts.
- Create `src/v03/engine.ts`: teaching compilation, page/book mutation, deterministic multi-page recall, simulation, note append, merge proposal/acceptance, and rollback.
- Create `src/v03/engine.test.ts`: TDD coverage for no-teach, two-page candidates, personality tie-breaks, merge costs, immutability, and rollback.
- Create `src/v03/scenario.ts`: two live-coaching sources and three delegated batches with authored outcomes.
- Create `src/v03/scenario.test.ts`: behavior matrix and anti-fake-branch coverage across A-only, B-only, conflict, neither, separate, merged, and skipped histories.
- Create `src/v03/telemetry.ts`: ordered local event recorder and JSON export.
- Create `src/v03/telemetry.test.ts`: ordering and no-result-leak assertions.
- Create `src/v03/components.tsx`: V0.3 frame, two-page notebook, dialogue, case file, outcome, trace, and buttons.
- Create `src/v03/V03App.tsx`: three-round state machine and all player actions.
- Create `src/v03/styles.css`: responsive V0.3 visual system extending the quiet notebook/operations aesthetic.
- Create `src/v03/README.md`: implementation boundary and run chain.
- Modify `src/App.tsx`: load `V03App`.
- Modify `README.md`: mark V0.3 as current playable only after tests and browser verification pass.

### Task 1: Immutable Two-Page Notebook Model

**Files:**
- Create: `src/v03/types.ts`
- Create: `src/v03/engine.ts`
- Create: `src/v03/engine.test.ts`

- [ ] **Step 1: Write failing book and no-teach tests**

Define tests that construct a blank book, save A, save B, skip teaching without changing identity, and reject duplicate active pages:

```ts
const blank = createNotebookBook("book-0");
const withA = saveMemoryDraft(blank, draftA, "bounded", "page-a", "book-1");
const withAB = saveMemoryDraft(withA, draftB, "bounded", "page-b", "book-2");

expect(blank.activePageIds).toEqual([]);
expect(withAB.activePageIds).toEqual(["page-a", "page-b"]);
expect(skipTeaching(withAB)).toBe(withAB);
expect(withAB.pagesById["page-a"].parentPageIds).toEqual([]);
```

- [ ] **Step 2: Run the focused test and verify red**

Run: `npm test -- --run src/v03/engine.test.ts`

Expected: FAIL because `src/v03/engine` and its exports do not exist.

- [ ] **Step 3: Implement the minimum immutable model**

Add exact contracts used by all later tasks:

```ts
export type MemoryScope = "exact" | "bounded" | "broad";

export interface NotebookPageVersion {
  id: string;
  familyId: string;
  parentPageIds: readonly string[];
  sourceCaseIds: readonly string[];
  sourceFactIds: readonly string[];
  sentence: string;
  selectedPhrase: string;
  requiredSignals: readonly FactSignal[];
  requiredTags: readonly string[];
  preferredAction: BusinessAction;
  notes: readonly PageNote[];
  personalityFit: "direct_resolution" | "cautious_verification" | "neutral";
}

export interface NotebookBookVersion {
  id: string;
  parentId: string | null;
  activePageIds: readonly string[];
  pagesById: Readonly<Record<string, NotebookPageVersion>>;
  teachingUsed: boolean;
}
```

Implement `createNotebookBook`, `compileMemoryDraft`, `saveMemoryDraft`, `skipTeaching`, and validation that produces new frozen-shaped objects without mutating parents.

- [ ] **Step 4: Run focused tests and verify green**

Run: `npm test -- --run src/v03/engine.test.ts`

Expected: PASS for book creation, page save, duplicate rejection, and no-teach identity.

- [ ] **Step 5: Commit the model**

```bash
git add src/v03/types.ts src/v03/engine.ts src/v03/engine.test.ts
git commit -m "feat: add immutable V0.3 notebook book"
```

### Task 2: Fact-Driven Multi-Page Recall and Conflict

**Files:**
- Modify: `src/v03/types.ts`
- Modify: `src/v03/engine.ts`
- Modify: `src/v03/engine.test.ts`

- [ ] **Step 1: Write failing candidate and conflict tests**

Cover A-only, B-only, neither, a specificity winner, and a same-specificity personality winner. Rename a scenario id and assert the same trace:

```ts
const trace = consultNotebook(bookAB, conflictScenario, conflictFacts, directDisposition);
expect(trace.candidatePages.map((item) => item.pageId)).toEqual(["page-a", "page-b"]);
expect(trace.recalledPageId).toBe("page-b");
expect(trace.personalityReason).toContain("尽快兑现");

const renamed = { ...conflictScenario, id: "renamed-without-semantic-meaning" };
expect(consultNotebook(bookAB, renamed, conflictFacts, directDisposition)).toEqual(trace);
```

- [ ] **Step 2: Run the focused test and verify red**

Run: `npm test -- --run src/v03/engine.test.ts`

Expected: FAIL because `consultNotebook`, candidate traces, and book simulation are missing.

- [ ] **Step 3: Implement candidate collection and stable selection**

Implement this ordering without exposing it as player configuration:

```ts
const candidates = activePages(book)
  .map((page) => matchPage(page, knownFacts, disposition))
  .filter((value): value is NotebookCandidate => value !== null);

const selected = [...candidates].sort((left, right) =>
  right.specificity - left.specificity
  || personalityRank(right.personalityFit, disposition) - personalityRank(left.personalityFit, disposition)
  || left.pageId.localeCompare(right.pageId)
)[0] ?? null;
```

Hard policy runs first. The selected page then applies sourced evidence/restoration notes. `NotebookTrace` stores all candidates, selected page, matched facts, downweighted facts, and personality reason.

- [ ] **Step 4: Implement book-based `decideNext` and `simulateCase`**

Replace the single page input with:

```ts
export interface SimulationInput {
  scenario: ScenarioDefinition;
  disposition: BaseDisposition;
  notebook: NotebookBookVersion;
  hardPolicies: readonly HardPolicy[];
  startingKnownFacts?: KnownFacts;
  maxSteps?: number;
}
```

Return `bookVersionId`, candidate traces, transcript, final facts, and authored outcome.

- [ ] **Step 5: Run focused tests and verify green**

Run: `npm test -- --run src/v03/engine.test.ts`

Expected: PASS for all recall and conflict cases, including scenario-id rename.

- [ ] **Step 6: Commit conflict selection**

```bash
git add src/v03/types.ts src/v03/engine.ts src/v03/engine.test.ts
git commit -m "feat: add deterministic notebook conflicts"
```

### Task 3: Player-Initiated Merge With Real Cost

**Files:**
- Modify: `src/v03/types.ts`
- Modify: `src/v03/engine.ts`
- Modify: `src/v03/engine.test.ts`

- [ ] **Step 1: Write failing merge validation tests**

Assert merge requires two active pages, a real prior conflict, a cited shared success, and a cited conflict cost. Assert proposing/accepting consumes teaching, old pages stay immutable, and the fused page has two parents:

```ts
const proposal = proposeMerge(bookAB, {
  sourcePageIds: ["page-a", "page-b"],
  sharedSuccessCaseId: "shared-success",
  conflictCaseId: "page-collision",
  observedRuns,
  draftId: "merge-draft",
});
const merged = acceptMerge(bookAB, proposal, "bounded", "page-c", "book-c");

expect(merged.activePageIds).toEqual(["page-c"]);
expect(merged.pagesById["page-c"].parentPageIds).toEqual(["page-a", "page-b"]);
expect(merged.pagesById["page-a"]).toBe(bookAB.pagesById["page-a"]);
expect(merged.teachingUsed).toBe(true);
```

- [ ] **Step 2: Run tests and verify red**

Run: `npm test -- --run src/v03/engine.test.ts`

Expected: FAIL because merge APIs do not exist.

- [ ] **Step 3: Implement proposal, acceptance, note alternative, and rollback**

`proposeMerge` validates evidence and produces Vera-authored sentence options. `acceptMerge` replaces both active ids with C but retains A/B in `pagesById`. `appendPageNote` and `strikePage` consume the same teaching window, making merge mutually exclusive with other teaching. `rollbackBook` returns the previous immutable snapshot.

- [ ] **Step 4: Run focused tests and verify green**

Run: `npm test -- --run src/v03/engine.test.ts`

Expected: PASS for invalid proposals, accepted merge, rejected merge identity, alternative teaching, and rollback.

- [ ] **Step 5: Commit merge mechanics**

```bash
git add src/v03/types.ts src/v03/engine.ts src/v03/engine.test.ts
git commit -m "feat: add player-initiated notebook merge"
```

### Task 4: Three Authored Rounds and Behavior Matrix

**Files:**
- Create: `src/v03/scenario.ts`
- Create: `src/v03/scenario.test.ts`
- Modify: `src/v03/engine.test.ts`

- [ ] **Step 1: Write failing scenario-matrix tests**

Define constants `V03_TEACHING_CASES`, `V03_ROUND_ONE_CASES`, `V03_ROUND_TWO_CASES`, and `V03_ROUND_THREE_CASES`. Assert unique customers/facts and these semantic roles:

```ts
expect(V03_TEACHING_CASES).toHaveLength(2);
expect(V03_ROUND_ONE_CASES).toHaveLength(6);
expect(V03_ROUND_TWO_CASES).toHaveLength(7);
expect(V03_ROUND_THREE_CASES).toHaveLength(10);
expect(V03_ROUND_TWO_CASES.filter((item) => item.role === "page_conflict").length).toBeGreaterThanOrEqual(2);
```

Run separate, merged, A-only, B-only, and blank histories. Require at least one third-round win for separate pages and one for merged pages, plus at least one new merged-page mistake.

- [ ] **Step 2: Run scenario tests and verify red**

Run: `npm test -- --run src/v03/scenario.test.ts`

Expected: FAIL because scenario exports are missing.

- [ ] **Step 3: Author two coaching sources**

Keep Lin Mo as A: verified replaceable missing item. Add B around restoring the customer's real goal before a deadline, with a different preferred action and partial overlap. Each source has 5–8 meaningful transcript/reveal steps and three human-readable scope options.

- [ ] **Step 4: Author three delegated batches**

Round one contains A positive transfer, A overreach, and no-page opportunity cost. Round two contains A-only, B-only, neither, two conflicts choosing different pages, and one costly result. Round three contains 10 unseen customers that distinguish separate, merged, single-page, and blank histories.

Every action referenced by the engine has an authored outcome; every fact/route id resolves; no scenario stores an answer flag.

- [ ] **Step 5: Run scenario and engine tests**

Run: `npm test -- --run src/v03/engine.test.ts src/v03/scenario.test.ts`

Expected: PASS with a non-dominating matrix.

- [ ] **Step 6: Commit authored rounds**

```bash
git add src/v03/scenario.ts src/v03/scenario.test.ts src/v03/engine.test.ts
git commit -m "feat: author V0.3 three-round case matrix"
```

### Task 5: Ordered V0.3 Telemetry

**Files:**
- Create: `src/v03/telemetry.ts`
- Create: `src/v03/telemetry.test.ts`

- [ ] **Step 1: Write failing event-order tests**

Assert `notebook_candidates_recalled` precedes `business_action_executed`, which precedes `customer_outcome_revealed`. Assert merge records source pages and cited cases but does not include unseen third-round results before reveal.

- [ ] **Step 2: Run telemetry tests and verify red**

Run: `npm test -- --run src/v03/telemetry.test.ts`

Expected: FAIL because the recorder is missing.

- [ ] **Step 3: Implement local recorder and export**

Use monotonic `atMs`, sequence numbers, wall time, stage, and JSON-safe payloads. Export schema `v03-1` with book history, teaching choices, runs, merge proposal, final reflection, and events.

- [ ] **Step 4: Run telemetry tests and verify green**

Run: `npm test -- --run src/v03/telemetry.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit telemetry**

```bash
git add src/v03/telemetry.ts src/v03/telemetry.test.ts
git commit -m "feat: add V0.3 telemetry export"
```

### Task 6: Three-Round React Experience

**Files:**
- Create: `src/v03/components.tsx`
- Create: `src/v03/V03App.tsx`
- Create: `src/v03/styles.css`
- Create: `src/v03/README.md`

- [ ] **Step 1: Build the frame and active notebook**

Render a stable desktop/mobile frame with round progress, Vera identity, current batch count, and zero/two/one fused active pages. Notebook pages show sentence, sources, notes, and named uses, never internal tags or scores.

- [ ] **Step 2: Build reusable coaching flow**

The two source cases use the same state machine: reveal facts through authored dialogue, rewrite the draft using selected facts, let Vera propose a sentence, then accept, circle scope, resay, or skip.

- [ ] **Step 3: Build delegated batch playback**

For each batch, present customer facts, candidate memories in Vera's words, selected page, executed response, and outcome in order. Existing results cannot be changed. Normal cases advance compactly; conflicts and failures receive full detail.

- [ ] **Step 4: Build review and teaching alternatives**

Round-one review permits note, scope revision, or no teaching. Round-two review exposes merge only after the player opens both pages and selects one shared success plus one conflict cost. The same teaching window also offers keep separate, note one page, strike one page, or no teaching.

- [ ] **Step 5: Build player-initiated merge conversation**

The button text is “这两页也许是一回事，和薇拉重新聊聊”. Vera proposes the merged sentence and names both source customers. The player can accept, circle, resay, or abandon. No UI says rules, priority, coverage, or recommended.

- [ ] **Step 6: Build third-round settlement and export**

Show named highlights, incidents, active notebook history, and a short reflection asking what the player expects Vera to do next and whether they want another batch. Export JSON from the end screen.

- [ ] **Step 7: Verify responsive behavior manually**

Run: `npm run dev -- --host 127.0.0.1`

Expected: app loads without console errors; notebook, actions, and text fit at 1440x900, 1024x768, and 390x844.

- [ ] **Step 8: Commit UI**

```bash
git add src/v03/components.tsx src/v03/V03App.tsx src/v03/styles.css src/v03/README.md
git commit -m "feat: build V0.3 three-round experience"
```

### Task 7: Switch Current App and Verify End to End

**Files:**
- Modify: `src/App.tsx`
- Modify: `README.md`

- [ ] **Step 1: Load V0.3 from the application entry**

```ts
import { V03App } from "./v03/V03App";

export default V03App;
```

- [ ] **Step 2: Run all automated tests**

Run: `npm test`

Expected: all V0, V0.2, V0.2.1, V0.2.2, and V0.3 tests pass.

- [ ] **Step 3: Run production build**

Run: `npm run build`

Expected: TypeScript and Vite exit 0.

- [ ] **Step 4: Browser QA the full primary path**

Exercise: save A, delegate round one, leave A unchanged, save B, inspect both pages, cite shared success and conflict cost, merge into C, delegate round three, export JSON. Repeat a shorter path that skips B and confirms no fake conflict/merge UI.

Expected: no console errors, every branch changes book/run state, export schema is `v03-1`, and no hidden result appears before execution.

- [ ] **Step 5: Update current-playable documentation**

Change README current playable from V0.2.2 to V0.3 only after Steps 2–4 pass. Preserve `src/v022` as the historical entry documented in `src/v022/README.md`.

- [ ] **Step 6: Commit the release candidate**

```bash
git add src/App.tsx README.md
git commit -m "feat: make V0.3 the current playable slice"
```

## Final Verification

- [ ] `npm test` reports zero failures.
- [ ] `npm run build` exits 0.
- [ ] `git diff --check` exits 0.
- [ ] Desktop and mobile browser paths complete without console errors.
- [ ] Separate, merged, single-page, and blank histories produce distinct deterministic third-round outcomes.
- [ ] Merge is absent before a real conflict and never labeled as recommended.
- [ ] No player-facing internal tags, weights, priorities, correctness, or coverage appear.
- [ ] V0.2.2 remains runnable from its source snapshot and its tests remain unchanged.
