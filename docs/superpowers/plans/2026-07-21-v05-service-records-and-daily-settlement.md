# V0.5 Service Records and Daily Settlement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Promote service history to a first-level backoffice tab and replace the live result dashboard with operational signals, a complete daily settlement, and a separate post-shift analysis.

**Architecture:** Keep the existing deterministic shift engine as the source of truth. Add a pure `shiftReport` projection that computes every daily metric and traceable analysis item from `ShiftState`; render it through focused settlement and analysis components. `V05App` remains the state owner and switches automatically from operations to settlement when the clock reaches the shift end.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Testing Library, existing V0.4 workbench components

---

## File Structure

- Modify `src/v04/caseMaterials.ts`: add the fixed `service_history` backoffice section.
- Modify `src/v04/VerificationWorkbench.tsx`: render service history separately from customer basics.
- Modify `src/v04/ServiceFlowWorkspace.test.tsx`: verify the two tabs are peers and content ownership is correct.
- Modify `src/v05/types.ts`: retain route outcome fields needed by daily settlement.
- Modify `src/v05/engine.ts`: store repeat-case and incident results on completed tickets.
- Create `src/v05/shiftReport.ts`: pure daily-settlement and post-shift-analysis projections.
- Create `src/v05/shiftReport.test.ts`: cover every required metric and traceability output.
- Create `src/v05/ShiftReview.tsx`: render daily settlement and post-shift analysis.
- Modify `src/v05/V05App.tsx`: replace the five-card dashboard, auto-enter settlement, and navigate to analysis.
- Modify `src/App.test.tsx`: verify live/result separation and settlement navigation.
- Modify `src/v05/styles.css`: style the compact operational strip and review pages responsively.

### Task 1: Promote Service Records to a First-Level Tab

**Files:**
- Modify: `src/v04/caseMaterials.ts`
- Modify: `src/v04/VerificationWorkbench.tsx`
- Modify: `src/v04/ServiceFlowWorkspace.test.tsx`

- [ ] **Step 1: Write the failing tab-ownership test**

Add a test that renders `VerificationWorkbench`, clicks `客户信息`, verifies `基本信息` is present and `历史沟通与服务记录` is absent, then clicks `服务记录` and verifies the full history heading and first-record message are present.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- src/v04/ServiceFlowWorkspace.test.tsx`

Expected: FAIL because the `服务记录` tab does not exist and history is still nested under customer information.

- [ ] **Step 3: Add the fixed section and separate rendering**

Extend `CaseMaterialSection["id"]` with `service_history`, add it after `customer_info`, map `account` evidence to it, and remove `account` from `customer_info`. Render:

```tsx
{activeMaterialSection.id === "service_history" ? (
  <section className="v04-service-history" aria-label="历史沟通与服务记录">
    <h3>历史沟通与服务记录</h3>
    <p>{activeSectionArtifacts.length
      ? "该客户存在历史服务记录，可在下方打开原始记录。"
      : "当前账号没有历史售后工单，本次为首次记录。"}</p>
  </section>
) : null}
```

Keep the customer section limited to its basic profile.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- src/v04/ServiceFlowWorkspace.test.tsx`

Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/v04/caseMaterials.ts src/v04/VerificationWorkbench.tsx src/v04/ServiceFlowWorkspace.test.tsx
git commit -m "feat(v04): promote service records tab"
```

### Task 2: Build a Complete Daily Report Projection

**Files:**
- Modify: `src/v05/types.ts`
- Modify: `src/v05/engine.ts`
- Create: `src/v05/shiftReport.ts`
- Create: `src/v05/shiftReport.test.ts`

- [ ] **Step 1: Write failing report tests**

Build a deterministic fixture with completed owner/Euler tickets, an unsatisfied repeat case, an incident, and backlog. Assert the report exposes all fields:

```ts
expect(report).toMatchObject({
  arrivals: expect.any(Number),
  completed: expect.any(Number),
  backlog: expect.any(Number),
  onTime: expect.any(Number),
  overdue: expect.any(Number),
  onTimeRate: expect.any(Number),
  satisfied: expect.any(Number),
  repeatCases: expect.any(Number),
  incidents: expect.any(Number),
  ownerMinutes: expect.any(Number),
  humanTouchRate: expect.any(Number),
  autonomous: expect.any(Number),
  ownerTakeovers: expect.any(Number),
  eulerMinutesSaved: expect.any(Number),
  serviceFees: expect.any(Number),
  dispositionSpend: expect.any(Number),
  penalties: expect.any(Number),
  deliveryProfit: expect.any(Number),
});
```

Also assert every analysis item contains a `caseId` or `eventId` source.

- [ ] **Step 2: Run report tests and verify RED**

Run: `npm test -- src/v05/shiftReport.test.ts`

Expected: FAIL because the report module and retained route outcomes do not exist.

- [ ] **Step 3: Retain deterministic outcome fields**

Add `repeatCase` and `majorIncident` nullable fields to `ShiftTicket`, initialize them to `null`, and copy them from `CaseRoute` in `settleTicket`.

- [ ] **Step 4: Implement pure report functions**

Create:

```ts
export interface DailySettlement {
  readonly arrivals: number;
  readonly completed: number;
  readonly backlog: number;
  readonly onTime: number;
  readonly overdue: number;
  readonly onTimeRate: number;
  readonly satisfied: number;
  readonly repeatCases: number;
  readonly incidents: number;
  readonly ownerMinutes: number;
  readonly humanTouchRate: number;
  readonly autonomous: number;
  readonly ownerTakeovers: number;
  readonly eulerMinutesSaved: number;
  readonly serviceFees: number;
  readonly dispositionSpend: number;
  readonly penalties: number;
  readonly deliveryProfit: number;
}
export interface AnalysisItem {
  readonly id: string;
  readonly caseId?: string;
  readonly eventId?: string;
  readonly title: string;
  readonly detail: string;
  readonly recommendation: string;
}
export function buildDailySettlement(state: ShiftState): DailySettlement;
export function buildPostShiftAnalysis(state: ShiftState): readonly AnalysisItem[];
```

Use explicit formulas: `serviceFees = completed * 210`; `penalties = count(!onTime || !satisfied) * 120`; `deliveryProfit = serviceFees - dispositionSpend - penalties`; rates are zero when their denominator is zero.

- [ ] **Step 5: Run report and engine tests**

Run: `npm test -- src/v05/shiftReport.test.ts src/v05/engine.test.ts`

Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/v05/types.ts src/v05/engine.ts src/v05/shiftReport.ts src/v05/shiftReport.test.ts
git commit -m "feat(v05): add deterministic daily report"
```

### Task 3: Render Daily Settlement and Post-Shift Analysis

**Files:**
- Create: `src/v05/ShiftReview.tsx`
- Modify: `src/v05/V05App.tsx`
- Modify: `src/App.test.tsx`

- [ ] **Step 1: Write failing review-flow tests**

Test `DailySettlementView` with a complete report and assert every metric label is present. Test the analysis view contains traceable case references. In the app test, assert live operations do not show `当前交付利润`, `欧拉已省`, or the five-card region.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- src/App.test.tsx src/v05/shiftReport.test.ts`

Expected: FAIL because the live dashboard remains and review components do not exist.

- [ ] **Step 3: Implement focused review components**

Create `DailySettlementView` with grouped sections for volume/SLA, quality/labor, AI collaboration, and finance. Include labels for every `DailySettlement` field. Add a `进入后置分析` command.

Create `PostShiftAnalysisView` that renders each `AnalysisItem` with its source reference and a `确认调整并开始下一班` command.

- [ ] **Step 4: Wire automatic shift closure**

In `V05App`, derive `shiftEnded = shift.currentMinute >= shift.endMinute`. When ended, render settlement unless the player has selected analysis. Resetting the next shift clears analysis mode and creates a fresh shift.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run: `npm test -- src/App.test.tsx src/v05/shiftReport.test.ts`

Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/v05/ShiftReview.tsx src/v05/V05App.tsx src/App.test.tsx
git commit -m "feat(v05): add daily settlement review flow"
```

### Task 4: Replace the Live Result Dashboard with Operational Signals

**Files:**
- Modify: `src/v05/V05App.tsx`
- Modify: `src/v05/styles.css`
- Modify: `src/App.test.tsx`

- [ ] **Step 1: Write failing operational-signal assertions**

Assert the live app shows `当前队列`, `最近 SLA`, `老板状态`, `欧拉后台`, and `当前风险`, while accumulated profit, SLA percentage, attention minutes, and saved minutes are absent.

- [ ] **Step 2: Run App tests and verify RED**

Run: `npm test -- src/App.test.tsx`

Expected: FAIL because the compact signal fields do not exist.

- [ ] **Step 3: Implement the compact strip**

Derive the nearest due unfinished ticket, overdue count, and current safety-risk count from arrived tickets. Until asynchronous owner/Euler work is modeled, label their state honestly as `可介入` and `待命`, rather than inventing completion times.

- [ ] **Step 4: Add responsive styling**

Replace `.shift-strip` with `.operations-strip`; use five compact columns on wide screens, two columns on mobile, and stable wrapping without clipped labels.

- [ ] **Step 5: Run App tests and verify GREEN**

Run: `npm test -- src/App.test.tsx`

Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/v05/V05App.tsx src/v05/styles.css src/App.test.tsx
git commit -m "refactor(v05): show operational signals during shift"
```

### Task 5: Full Verification, Security Scan, Merge, and Restart

- [ ] **Step 1: Run all automated tests**

Run: `npm test`

Expected: all test files PASS with zero failures.

- [ ] **Step 2: Run a clean production build**

Run: `npx tsc -b --force && npm run build`

Expected: TypeScript and Vite exit 0.

- [ ] **Step 3: Submit every modified business-code file to sec-code**

Use `--source codex` and submit `caseMaterials.ts`, `VerificationWorkbench.tsx`, `types.ts`, `engine.ts`, `shiftReport.ts`, `ShiftReview.tsx`, `V05App.tsx`, and `App.tsx` if modified.

- [ ] **Step 4: Browser QA**

At `1440x1000` and `390x844`, verify the service-record tab, compact operational strip, complete daily metrics, analysis traceability, and absence of overlap.

- [ ] **Step 5: Merge the branch into main**

Use `git merge --ff-only codex/service-records-tab`, rerun tests/build on `main`, then delete the merged branch.

- [ ] **Step 6: Restart and verify service**

Run `launchctl kickstart -k gui/501/com.zeroemployees.vite5175` and verify `http://127.0.0.1:5175/` returns HTTP 200.
