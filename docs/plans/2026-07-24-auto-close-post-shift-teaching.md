# Auto-Close and Post-Shift Teaching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically close a fully handled shift, settle it through Hengjian, and offer teaching for multiple eligible cases before post-shift analysis.

**Architecture:** Keep close validation and playbook mutation in the V0.5 engine. Let `V05App` coordinate the automatic close effect and the `settlement -> teaching -> analysis` review state machine, while `ShiftReview` owns the post-shift teaching presentation.

**Tech Stack:** TypeScript, React 19, Vitest, Testing Library, Vite

---

### Task 1: Make teaching a post-shift engine transition

**Files:**
- Modify: `src/v05/engine.test.ts`
- Modify: `src/v05/engine.ts`

- [ ] **Step 1: Write the failing post-shift teaching tests**

Replace the existing lesson test with coverage that closes and settles C01 before teaching, then asserts time and owner effort remain unchanged:

```ts
it("records a matching owner lesson after settlement without using shift time", () => {
  let state = ownerFreezeDecision(runEulerCycle(createC01Shift()), "C01", "reship_part");
  state = closeShiftForSettlement(state);
  const outcome = C01.settlement.outcomes[0];
  state = applyHengjianJudgment(state, "C01", {
    outcomeId: outcome.id,
    redLineHit: null,
    citedEvidenceIds: outcome.auditBasis,
    auditNote: "结算完成。",
    source: "deepseek",
    model: "deepseek-test",
  });
  const minute = state.currentMinute;
  const ownerMinutes = state.ownerMinutesSpent;

  const taught = teachFromCase(state, "C01");

  expect(taught.playbook[0]).toMatchObject({ sourceCaseId: "C01", action: "reship_part" });
  expect(taught.currentMinute).toBe(minute);
  expect(taught.ownerMinutesSpent).toBe(ownerMinutes);
  expect(teachFromCase(taught, "C01")).toBe(taught);
});
```

Add a second assertion that an ended but unsettled `decision_frozen` ticket cannot be taught.

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- src/v05/engine.test.ts`

Expected: FAIL because `teachFromCase` rejects ended shifts and requires `decision_frozen`.

- [ ] **Step 3: Implement the minimal post-shift rule**

Change `teachFromCase` to require an ended shift and a completed, owner-handled ticket, then append only the matching page and event:

```ts
export function teachFromCase(state: ShiftState, caseId: string): ShiftState {
  if (state.currentMinute < state.endMinute) return state;
  const ticket = state.tickets.find((item) => item.caseSpec.id === caseId);
  const lesson = ticket?.caseSpec.lessons?.find(({ action }) => action === ticket.frozenDecision?.action);
  const page = lesson && ticket ? makePlaybookPage(ticket.caseSpec.id, lesson) : null;
  if (!ticket || ticket.status !== "completed" || ticket.frozenDecision?.handledBy !== "owner" || !page) return state;
  if (state.playbook.some((candidate) => candidate.sourceCaseId === caseId)) return state;
  return event(
    { ...state, playbook: [...state.playbook, page] },
    "good",
    "欧拉学会一条可复用做法",
    "已写入小本本，下一班的同类工单可先按这页核验。",
    state.endMinute,
  );
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- src/v05/engine.test.ts`

Expected: PASS with zero failures.

- [ ] **Step 5: Commit the engine transition**

```bash
git add src/v05/engine.ts src/v05/engine.test.ts
git commit -m "feat: move teaching after shift settlement"
```

### Task 2: Add the multi-case teaching view

**Files:**
- Modify: `src/v05/ShiftReview.test.tsx`
- Modify: `src/v05/ShiftReview.tsx`
- Modify: `src/v05/styles.css`

- [ ] **Step 1: Write failing component tests**

Create two completed owner-handled tickets based on `createC01Shift()`-style state fixtures and render the wished-for component:

```tsx
render(
  <PostShiftTeachingView
    tickets={tickets}
    playbook={[]}
    onTeach={onTeach}
    onContinue={onContinue}
  />,
);
expect(screen.getByRole("heading", { name: "班后教学" })).toBeTruthy();
expect(screen.getAllByRole("button", { name: "教会欧拉" })).toHaveLength(2);
fireEvent.click(screen.getAllByRole("button", { name: "教会欧拉" })[0]);
expect(onTeach).toHaveBeenCalledWith(tickets[0].caseSpec.id);
fireEvent.click(screen.getByRole("button", { name: "跳过教学，进入后置分析" }));
expect(onContinue).toHaveBeenCalledOnce();
```

Add coverage that a source case already present in `playbook` is displayed as taught and has no active teaching button. Update the daily settlement expectation from `进入后置分析` to `进入班后教学`.

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- src/v05/ShiftReview.test.tsx`

Expected: FAIL because `PostShiftTeachingView` does not exist and the settlement button still names analysis.

- [ ] **Step 3: Implement `PostShiftTeachingView`**

Export a component with this interface:

```ts
export function PostShiftTeachingView({ tickets, playbook, onTeach, onContinue }: {
  readonly tickets: readonly ShiftTicket[];
  readonly playbook: readonly PlaybookPage[];
  readonly onTeach: (caseId: string) => void;
  readonly onContinue: () => void;
})
```

Filter tickets to completed owner decisions with a lesson matching the frozen action. Render one un-nested article per eligible case with its case ID, title, matching lesson title and sentence, plus an icon button labelled `教会欧拉`. Cases already represented in `playbook` render `已写入小本本`. The footer action reads `完成教学，进入后置分析` when every eligible case is taught, otherwise `跳过教学，进入后置分析`.

Change the daily settlement footer button to `进入班后教学`. Add restrained `.v05-teaching-list`, `.v05-teaching-case`, and responsive button styles beside the existing review styles.

- [ ] **Step 4: Run the focused component test and verify GREEN**

Run: `npm test -- src/v05/ShiftReview.test.tsx`

Expected: PASS with zero failures.

- [ ] **Step 5: Commit the review view**

```bash
git add src/v05/ShiftReview.tsx src/v05/ShiftReview.test.tsx src/v05/styles.css
git commit -m "feat: add multi-case post-shift teaching"
```

### Task 3: Wire automatic close and the review state machine

**Files:**
- Modify: `src/v06/V06App.test.tsx`
- Modify: `src/v05/V05App.tsx`

- [ ] **Step 1: Make the V0.6 integration test expect automatic close**

In the existing Hengjian integration test, remove the click on `提交衡鉴并收班`. After `确认并执行`, wait directly for `早班日结`, click `进入班后教学`, and assert `班后教学` appears before `后置分析`:

```ts
expect(await screen.findByRole("heading", { name: "早班日结" })).toBeTruthy();
expect(screen.queryByRole("button", { name: "提交衡鉴并收班" })).toBeNull();
fireEvent.click(screen.getByRole("button", { name: "进入班后教学" }));
expect(screen.getByRole("heading", { name: "班后教学" })).toBeTruthy();
fireEvent.click(screen.getByRole("button", { name: /进入后置分析/ }));
expect(screen.getByRole("heading", { name: "后置分析" })).toBeTruthy();
```

- [ ] **Step 2: Run the integration test and verify RED**

Run: `npm test -- src/v06/V06App.test.tsx`

Expected: FAIL because the app remains in the active shift until the manual close button is clicked.

- [ ] **Step 3: Implement the automatic close effect and three review modes**

In `V05App.tsx`:

- change `reviewMode` to `"settlement" | "teaching" | "analysis"`;
- add an effect after `canCloseShift` is computed:

```ts
useEffect(() => {
  if (!canCloseShift) return;
  setShift((current) => closeShiftForSettlement(current));
}, [canCloseShift]);
```

- route ended shifts through `DailySettlementView`, `PostShiftTeachingView`, and `PostShiftAnalysisView`;
- pass `shift.tickets`, `shift.playbook`, and `caseId => setShift(current => teachFromCase(current, caseId))` to teaching;
- remove the in-shift `canTeach` calculation and teaching button;
- replace the conditional manual-close footer action with the existing reset action only.

- [ ] **Step 4: Run focused integration and engine/component regression**

Run: `npm test -- src/v06/V06App.test.tsx src/v05/ShiftReview.test.tsx src/v05/engine.test.ts`

Expected: PASS with zero failures.

- [ ] **Step 5: Commit the application flow**

```bash
git add src/v05/V05App.tsx src/v06/V06App.test.tsx
git commit -m "feat: auto-close shifts before teaching"
```

### Task 4: Verify behavior, build, and security reporting

**Files:**
- Verify: `src/v05/engine.ts`
- Verify: `src/v05/ShiftReview.tsx`
- Verify: `src/v05/V05App.tsx`
- Verify: `src/v05/styles.css`

- [ ] **Step 1: Run all automated tests**

Run: `npm test`

Expected: all tests PASS with zero failures.

- [ ] **Step 2: Run the production build**

Run: `npm run build`

Expected: TypeScript and Vite complete with exit code 0.

- [ ] **Step 3: Complete required security scans**

Run once for each modified business code file:

```bash
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/engine.ts --risks "" --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/ShiftReview.tsx --risks "" --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/V05App.tsx --risks "" --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/styles.css --risks "" --summary ""
```

Expected: every submission succeeds.

- [ ] **Step 4: Verify the runtime flow in the browser**

At `http://127.0.0.1:5175/?case=C13`, complete the case and confirm the app automatically shows Hengjian settlement, then `早班日结`, then `班后教学`, then `后置分析`. Verify teaching a case changes it to `已写入小本本`, and verify mobile and desktop layouts have no overlap.

- [ ] **Step 5: Confirm repository state**

Run: `git status --short --branch`

Expected: `main` contains the implementation commits and has no uncommitted implementation files.
