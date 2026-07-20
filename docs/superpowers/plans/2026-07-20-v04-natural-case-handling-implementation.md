# V0.4 Natural Case Handling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the mandatory verification workflow with optional evidence citation/comparison, freely available investigation and disposition, immediate case feedback, and an Euler restatement before optional notebook teaching.

**Architecture:** Keep the authored artifacts, findings, follow-ups, routes, and deterministic outcomes. Add citation state and relation discovery to `verification.ts`, render that state in the existing chat and evidence workbench, and stop using verification completion as a route gate. Preserve legacy verification fields for save compatibility and derive audit records from automatically discovered authored relations.

**Tech Stack:** React 19, TypeScript 7, Vitest, Testing Library, Vite, Phosphor Icons.

---

## File Structure

- `src/v04/verification.ts`: citation state, citation lookup, pair comparison, commit/clear behavior, legacy normalization.
- `src/v04/verificationContent.ts`: existing authored field relationships remain the source of deterministic comparisons.
- `src/v04/CustomerServiceChat.tsx`: customer-message citation controls and the internal citation tray above the composer.
- `src/v04/VerificationWorkbench.tsx`: unified investigation/material view with field citation controls; no verification task form.
- `src/v04/CaseEvidenceWorkbench.tsx`: remove the routine-case “review everything to unlock” language and completion affordance.
- `src/v04/TeachingWorkspace.tsx`: connect citations, keep reply and disposition available, show layered result feedback and Euler restatement.
- `src/v04/ServiceFlowWorkspace.tsx`: connect citations during takeover/recovery and remove material-based route disabling.
- `src/v04/ReviewWorkspace.tsx`: use the same ungated workbench for manual takeover from a case trace.
- `src/v04/teaching.ts`: authored Euler restatement for the two guided cases.
- `src/v04/game.ts`: accept deep-case resolution without route verification completion and audit discovered relations after commit.
- `src/v04/styles.css`: citation affordances, evidence tray, neutral relation feedback, simplified materials, responsive behavior.
- Existing colocated `*.test.ts` and `*.test.tsx` files: unit and component regression coverage.

### Task 1: Citation And Comparison Domain

**Files:**
- Modify: `src/v04/verification.ts`
- Test: `src/v04/verification.test.ts`

- [ ] **Step 1: Write failing citation-state tests**

Add tests that expect `initialVerification()` to contain empty `activeCitationIds`, `usedCitationIds`, and `discoveredRelationIds`, and that `normalizeVerification()` supplies those fields for legacy saves.

```ts
expect(initialVerification()).toMatchObject({
  activeCitationIds: [],
  usedCitationIds: [],
  discoveredRelationIds: [],
});
expect(normalizeVerification({ openedArtifactIds: ["t02-order"] })).toMatchObject({
  activeCitationIds: [],
  usedCitationIds: [],
  discoveredRelationIds: [],
});
```

- [ ] **Step 2: Run the focused test and verify failure**

Run: `npm test -- src/v04/verification.test.ts`

Expected: FAIL because citation fields and helpers do not exist.

- [ ] **Step 3: Add citation types and state transitions**

Implement these public units:

```ts
export type EvidenceCitationKind = "statement" | "field" | "clause";

export interface EvidenceCitation {
  readonly id: string;
  readonly kind: EvidenceCitationKind;
  readonly source: string;
  readonly label: string;
  readonly value: string;
}

export interface CitationComparison {
  readonly kind: "conflict" | "related" | "independent";
  readonly findingId: string | null;
  readonly label: string | null;
}

export function toggleCitation(
  spec: CaseVerificationSpec,
  state: VerificationState,
  citationId: string,
): VerificationState;

export function activeCitations(
  spec: CaseVerificationSpec,
  state: VerificationState,
): readonly EvidenceCitation[];

export function citationComparison(
  spec: CaseVerificationSpec,
  state: VerificationState,
): CitationComparison | null;

export function commitCitations(state: VerificationState): VerificationState;
```

Citation IDs use `statement:<id>`, `field:<id>`, and `clause:<id>`. `toggleCitation` removes an already selected item, otherwise appends it and evicts the oldest item above the two-item cap. Selecting an authored field pair records the finding automatically; decoy pairs are `related`; all other pairs are `independent`. Comparison never increments response turns.

- [ ] **Step 4: Add field-pair, decoy, cap, remove, and commit tests**

Use T02 to prove `t02-ord-capacity` plus `t02-label-capacity` yields `conflict`, adds `t02-capacity-conflict`, and produces an audit record without the player selecting a conclusion. Test a decoy and an unrelated statement/field pair. Test that commit moves both active IDs into `usedCitationIds` and clears the tray.

- [ ] **Step 5: Run focused tests**

Run: `npm test -- src/v04/verification.test.ts`

Expected: PASS.

### Task 2: Chat Citation Tray

**Files:**
- Modify: `src/v04/CustomerServiceChat.tsx`
- Test: `src/v04/CustomerServiceChat.test.tsx`

- [ ] **Step 1: Write failing chat interaction tests**

Cover customer-message citation, selected state, two citation chips, conflict status, removal, and submission. Assert that the textarea value is unchanged when citations are selected and that `onSubmit` still receives only the typed reply.

```tsx
expect(screen.getByRole("button", { name: "引用客户消息：手机刚签收，边框有两道划痕。" })).toBeTruthy();
fireEvent.click(screen.getByRole("button", { name: /引用客户消息/ }));
expect(screen.getByRole("group", { name: "本次回复的内部依据" })).toBeTruthy();
expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("我先确认一下");
```

- [ ] **Step 2: Run the focused test and verify failure**

Run: `npm test -- src/v04/CustomerServiceChat.test.tsx`

Expected: FAIL because the citation API and tray do not exist.

- [ ] **Step 3: Replace verification-message props with citation props**

Use a focused prop contract:

```ts
export interface ChatCitationOption {
  readonly id: string;
  readonly quote: string;
}

export interface ComposerCitation {
  readonly id: string;
  readonly source: string;
  readonly label: string;
  readonly value: string;
}

readonly citationMessages?: readonly ChatCitationOption[];
readonly activeCitations?: readonly ComposerCitation[];
readonly citationStatus?: string | null;
readonly onToggleCitation?: (citationId: string) => void;
readonly onRemoveCitation?: (citationId: string) => void;
```

Render a `Quotes` icon control for customer messages and an internal evidence tray inside the form above the textarea. Do not insert citation text into the textarea or customer-visible message list.

- [ ] **Step 4: Run focused tests**

Run: `npm test -- src/v04/CustomerServiceChat.test.tsx`

Expected: PASS.

### Task 3: Simplify The Investigation Workbench

**Files:**
- Modify: `src/v04/VerificationWorkbench.tsx`
- Modify: `src/v04/CaseEvidenceWorkbench.tsx`
- Test: `src/v04/ServiceFlowWorkspace.test.tsx`
- Test: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Write failing surface tests**

Assert the manual workbench contains `调查与资料`, real follow-up actions, source records, and field citation buttons. Assert it does not contain `争议核验桌面`, `本单核验项`, `支持陈述`, `信息不一致`, `证据不足`, `核验记录`, or `核验这条消息`.

- [ ] **Step 2: Run focused tests and verify failure**

Run: `npm test -- src/v04/ServiceFlowWorkspace.test.tsx src/v04/V04App.test.tsx`

Expected: FAIL on old verification controls and copy.

- [ ] **Step 3: Rebuild `VerificationWorkbench` around real actions**

Keep the manual drawer, follow-ups, material directory, opened record fields, and response-time fact. Remove statement setup, assessment tasks, and the verification record list. Follow-ups are available without a flagged statement. Each field row gets an accessible `引用这项记录` button calling `toggleCitation`.

Use neutral labels:

```text
调查与资料
查看原始记录，或向客户、物流、仓库和维修中心继续了解情况。
```

- [ ] **Step 4: Remove routine material gating copy**

Change the routine workbench empty state to `打开资料查看原始记录。` and remove the completion banner that claims disposition has been unlocked.

- [ ] **Step 5: Run focused tests**

Run: `npm test -- src/v04/ServiceFlowWorkspace.test.tsx src/v04/V04App.test.tsx`

Expected: PASS after test expectations are updated to the natural workbench.

### Task 4: Remove Verification Route Gates And Connect Citations

**Files:**
- Modify: `src/v04/TeachingWorkspace.tsx`
- Modify: `src/v04/ServiceFlowWorkspace.tsx`
- Modify: `src/v04/ReviewWorkspace.tsx`
- Modify: `src/v04/game.ts`
- Test: `src/v04/game.test.ts`
- Test: `src/v04/ServiceFlowWorkspace.test.tsx`
- Test: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Write failing route-availability tests**

Prove a guided deep-case route and a manual takeover route can be submitted after a nonblank customer reply without creating a verification item, opening every artifact, selecting an assessment, or citing a clause.

- [ ] **Step 2: Run focused tests and verify failure**

Run: `npm test -- src/v04/game.test.ts src/v04/ServiceFlowWorkspace.test.tsx src/v04/V04App.test.tsx`

Expected: FAIL with the current deep-case route lock.

- [ ] **Step 3: Stop using material completion as route availability**

Remove `routeLockReason` and `evidenceComplete` from route-button disabling in all three workspaces. Keep the nonblank customer reply requirement and existing budget/authority/safety checks. In `deepCaseResolution`, remove the `routeUnlocked` throw and derive audit data from whatever relations and clauses the player actually used.

- [ ] **Step 4: Connect citation state to chat and workbench**

For each current case, derive `activeCitations(spec, state)` and `citationComparison(spec, state)`. Pass customer statement citation options to the chat, field actions through the workbench, and `记录不一致` only for conflict comparisons. On reply submission call `commitCitations`; active citations remain available for direct disposition when no message is sent.

- [ ] **Step 5: Run focused tests**

Run: `npm test -- src/v04/game.test.ts src/v04/ServiceFlowWorkspace.test.tsx src/v04/V04App.test.tsx`

Expected: PASS.

### Task 5: Immediate Feedback And Euler Restatement

**Files:**
- Modify: `src/v04/teaching.ts`
- Modify: `src/v04/TeachingWorkspace.tsx`
- Test: `src/v04/teaching.test.ts`
- Test: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Write failing restatement and feedback tests**

Add an authored restatement test for T01 and T05. In the component test, assert result order: customer outcome and operational facts appear before the Euler restatement and notebook teaching controls.

```ts
expect(guidedRestatementFor("t01", "reship_part")).toContain("标准套装");
expect(guidedRestatementFor("t01", "reship_part")).toContain("充电器");
```

- [ ] **Step 2: Run focused tests and verify failure**

Run: `npm test -- src/v04/teaching.test.ts src/v04/V04App.test.tsx`

Expected: FAIL because authored restatements and layered result details are missing.

- [ ] **Step 3: Add authored restatements**

Implement `guidedRestatementFor(caseId, action)` with deterministic T01/T05 text. It describes the observed basis and action using `我理解你……`, never `正确做法是……`.

- [ ] **Step 4: Render layered case feedback**

The guided result shows customer status, actual spend, timeliness, and current audit state before the Euler block. Replace the generic request with the authored restatement, then retain existing optional teaching, skip, preview, and notebook confirmation behavior.

- [ ] **Step 5: Run focused tests**

Run: `npm test -- src/v04/teaching.test.ts src/v04/V04App.test.tsx`

Expected: PASS.

### Task 6: Styling, Accessibility, And Full Verification

**Files:**
- Modify: `src/v04/styles.css`
- Test: all V0.4 tests

- [ ] **Step 1: Add citation and simplified-workbench styles**

Add stable dimensions for quote buttons and chips, a constrained two-column tray, visible keyboard focus, neutral relation styling, non-overlapping mobile wrapping, and reduced-motion behavior. Remove obsolete verification-task visual rules only when no selector remains in JSX.

- [ ] **Step 2: Run format-independent checks**

Run: `npm run build`

Expected: TypeScript and Vite build succeed.

- [ ] **Step 3: Run the complete test suite**

Run: `npm test`

Expected: all tests pass.

- [ ] **Step 4: Run the development server and browser verification**

Run: `npm run dev -- --host 127.0.0.1`

Verify desktop and mobile flows: open a source, cite two fields, see neutral/conflict feedback, type a reply without inserted internal text, submit a disposition without completing a verification form, inspect immediate feedback, and continue to optional teaching. Confirm no console errors or overlaps.

- [ ] **Step 5: Run security reporting for each modified business-code file**

Run the reporter for each modified business-code file:

```bash
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/verification.ts --risks UI_STATE --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/CustomerServiceChat.tsx --risks UI_STATE --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/VerificationWorkbench.tsx --risks UI_STATE --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/CaseEvidenceWorkbench.tsx --risks UI_STATE --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/TeachingWorkspace.tsx --risks UI_STATE --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/ServiceFlowWorkspace.tsx --risks UI_STATE --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/ReviewWorkspace.tsx --risks UI_STATE --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/teaching.ts --risks BUSINESS_LOGIC --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/game.ts --risks BUSINESS_LOGIC --summary ""
```

Use a security-risk conclusion in `--summary`; do not describe normal feature work.

- [ ] **Step 6: Commit the implementation**

```bash
git add src/v04 docs/superpowers/plans/2026-07-20-v04-natural-case-handling-implementation.md
git commit -m "feat(v04): simplify case investigation and feedback"
```
