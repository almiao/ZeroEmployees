# V0.5 Multi-Turn Owner Workbench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hide future complaints and replace V0.5's direct final-action picker with a V0.4-structured, multi-turn owner workbench where Euler only recommends the current reply and next verification step.

**Architecture:** Keep the V0.5 shift header, metrics, event clock, and arrived-ticket queue. Add a focused V0.5 owner-workflow adapter around the existing V0.4 `CustomerServiceChat`, `VerificationWorkbench`, verification data, and standard order operations. Refactor the copilot contract so both owner and Euler receive only the currently revealed snapshot and the model cannot return a final order action.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Testing Library, existing V0.4 workbench components

---

## File Structure

- Create `src/v05/OwnerWorkbench.tsx`: compose the V0.4 chat and company-backoffice structure for the selected V0.5 ticket.
- Create `src/v05/ownerWorkflow.ts`: build per-ticket revealed conversation/facts and adapt V0.4 verification state to V0.5 copilot requests.
- Create `src/v05/ownerWorkflow.test.ts`: verify progressive disclosure and shared owner/AI snapshots.
- Modify `src/v05/types.ts`: replace final-action copilot plans with current-turn suggestions.
- Modify `src/v05/copilot.ts`: build requests from revealed facts and validate current-turn suggestions.
- Modify `src/v05/copilot.test.ts`: prove hidden answers and unrevealed facts never enter the request.
- Modify `vite.config.ts`: enforce the new server-side request/response schema and prompt.
- Modify `src/v04/VerificationWorkbench.tsx`: accept optional caller-provided suggested replies while preserving V0.4 defaults.
- Modify `src/v05/V05App.tsx`: hide incoming tickets, host per-ticket workflow state, and render `OwnerWorkbench`.
- Modify `src/v05/engine.ts`: expose an arrived-ticket selector and keep selection valid when time advances.
- Modify `src/v05/engine.test.ts`: verify future tickets remain internal until arrival.
- Modify `src/App.tsx`: load V0.4 scoped workbench styles before V0.5 overrides.
- Modify `src/v05/styles.css`: replace the three-column case/action picker with queue plus V0.4-structured owner workspace.
- Modify `src/App.test.tsx`: test hidden future tickets, multi-turn reply assistance, and absence of direct final routes.

### Task 1: Refactor the Copilot Contract to Current-Turn Assistance

**Files:**
- Modify: `src/v05/types.ts`
- Modify: `src/v05/copilot.ts`
- Modify: `src/v05/copilot.test.ts`
- Modify: `vite.config.ts`

- [ ] **Step 1: Write failing client contract tests**

Replace the existing valid-plan fixture with a turn suggestion and assert that neither request nor response contains a final action:

```ts
const revealedFacts = [{
  id: "t01-fact-1",
  source: "customer" as const,
  text: scenario.transcript[0].text,
}];
const request = buildCopilotRequest(scenario, profile, [], revealedFacts);
const valid = {
  inputHash: request.inputHash,
  model: "test-model",
  suggestion: {
    replyDraft: "收到，我先核对本单订单版本和现有开箱材料。",
    replyPurpose: "先确认已受理，并说明当前核验范围。",
    nextCheck: "核对订单版本与当前已提交照片。",
    manualClauseId: "3.1",
    citedFactIds: ["t01-fact-1"],
  },
};
const goodFetcher = vi.fn(async () => new Response(JSON.stringify(valid), { status: 200 }));

expect(request.case).not.toHaveProperty("allowedActions");
expect(JSON.stringify(request)).not.toContain("efficientAction");
expect(JSON.stringify(request)).not.toContain("outcome");
expect(await requestCopilotSuggestion(
  scenario,
  profile,
  [],
  revealedFacts,
  new AbortController().signal,
  goodFetcher as typeof fetch,
)).toMatchObject({
  source: "ai",
  replyDraft: valid.suggestion.replyDraft,
});
```

- [ ] **Step 2: Run the focused tests and verify failure**

Run: `npm test -- src/v05/copilot.test.ts`

Expected: FAIL because `requestCopilotSuggestion` and the turn-suggestion fields do not exist.

- [ ] **Step 3: Replace the client types and parser**

Define the new public result in `src/v05/types.ts`:

```ts
export interface CopilotTurnSuggestion {
  readonly replyDraft: string;
  readonly replyPurpose: string;
  readonly nextCheck: string;
  readonly manualClauseId: string;
  readonly citedFactIds: readonly string[];
  readonly source: "ai" | "local_fallback";
  readonly model?: string;
}
```

Change the request case payload in `src/v05/copilot.ts` to contain only `id`, `customer`, `title`, and caller-provided revealed facts. Remove `allowedActions`, `recommendedAction`, and route-derived fields. Validate exact response keys `replyDraft`, `replyPurpose`, `nextCheck`, `manualClauseId`, and `citedFactIds`.

- [ ] **Step 4: Replace the server schema and prompt**

In `vite.config.ts`, make the V0.5 request parser accept this exact case shape:

```ts
case: {
  id: string;
  customer: string;
  title: string;
  facts: readonly { id: string; source: string; text: string }[];
}
```

Make the provider prompt explicitly state:

```text
你只帮助老板处理当前客服回合。推荐现在回复客户的表达和下一项核验；
不得推荐退款、补发、换新、维修等最终订单动作，不得猜测未提供的事实。
```

Reject any response with extra keys or citations outside the current request.

- [ ] **Step 5: Run focused tests**

Run: `npm test -- src/v05/copilot.test.ts`

Expected: all V0.5 copilot tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/v05/types.ts src/v05/copilot.ts src/v05/copilot.test.ts vite.config.ts
git commit -m "refactor(v05): constrain copilot to current turn"
```

### Task 2: Build Progressive Owner Workflow State

**Files:**
- Create: `src/v05/ownerWorkflow.ts`
- Create: `src/v05/ownerWorkflow.test.ts`
- Modify: `src/v05/engine.ts`
- Modify: `src/v05/engine.test.ts`

- [ ] **Step 1: Write failing progressive-disclosure tests**

Test that a new owner case starts with only the opening customer message and initially available records, then reveals the authored response only after the matching follow-up:

```ts
const ticket = createInitialShift().tickets[0];
const initial = createOwnerWorkflow(ticket.scenario);

expect(initial.conversation).toHaveLength(1);
expect(initial.conversation[0].speaker).toBe("customer");
expect(copilotFactsFor(initial, ticket.scenario).some((fact) => fact.text.includes("照片发了"))).toBe(false);

const replied = applyFollowUp(
  initial,
  ticket.scenario,
  "t01-ask-full-box",
  "请补充完整包装照片。",
);
expect(replied.conversation.at(-1)).toMatchObject({
  speaker: "customer",
  text: expect.stringContaining("数据线已经找到"),
});
expect(copilotFactsFor(replied, ticket.scenario).some((fact) => fact.text.includes("数据线已经找到"))).toBe(true);
```

Also test `arrivedTickets(state)` excludes every `incoming` ticket and includes it only after the event clock reaches `arrivesAt`.

- [ ] **Step 2: Run focused tests and verify failure**

Run: `npm test -- src/v05/ownerWorkflow.test.ts src/v05/engine.test.ts`

Expected: FAIL because owner workflow helpers and `arrivedTickets` do not exist.

- [ ] **Step 3: Implement the workflow adapter**

Create immutable workflow state using V0.4's authored verification data:

```ts
export interface OwnerWorkflowState {
  readonly verification: VerificationState;
  readonly conversation: readonly CustomerServiceLine[];
  readonly sentReplies: readonly string[];
  readonly suggestion: CopilotTurnSuggestion | null;
}

export function createOwnerWorkflow(scenario: AftersalesCaseDefinition): OwnerWorkflowState;
export function applyFollowUp(
  state: OwnerWorkflowState,
  scenario: AftersalesCaseDefinition,
  followUpId: string,
  ownerReply: string,
): OwnerWorkflowState;
export function copilotFactsFor(
  state: OwnerWorkflowState,
  scenario: AftersalesCaseDefinition,
): readonly CopilotFact[];
```

Only include opened initial artifacts, explicitly asked follow-up responses, and conversation lines already shown. Never derive facts from routes or future transcript lines.

- [ ] **Step 4: Add the arrived-ticket selector**

In `src/v05/engine.ts` export:

```ts
export function arrivedTickets(state: ShiftState): readonly ShiftTicket[] {
  return state.tickets.filter((ticket) => ticket.status !== "incoming");
}
```

Keep authored incoming tickets in engine state so deterministic arrival and SLA logic remain unchanged.

- [ ] **Step 5: Run focused tests**

Run: `npm test -- src/v05/ownerWorkflow.test.ts src/v05/engine.test.ts`

Expected: all focused tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/v05/ownerWorkflow.ts src/v05/ownerWorkflow.test.ts src/v05/engine.ts src/v05/engine.test.ts
git commit -m "feat(v05): add progressive owner workflow"
```

### Task 3: Make V0.4 Workbench Suggestions Injectable

**Files:**
- Modify: `src/v04/VerificationWorkbench.tsx`
- Test: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Write a failing compatibility test**

Render `VerificationWorkbench` with caller-provided suggestions and assert they replace the defaults without changing existing V0.4 behavior when omitted:

```tsx
<VerificationWorkbench
  spec={spec}
  state={initialVerification()}
  onChange={() => undefined}
  suggestedReplies={[{
    reply: "我先核对订单版本。",
    purpose: "避免提前承诺最终方案。",
  }]}
/>
```

Expected assertions: the custom reply and purpose are visible; the old generic reply is absent in this render; existing V0.4 integration tests still pass without the prop.

- [ ] **Step 2: Run the V0.4 focused test and verify failure**

Run: `npm test -- src/v04/V04App.test.tsx`

Expected: FAIL because `suggestedReplies` is not an accepted prop.

- [ ] **Step 3: Add the optional prop with backward-compatible defaults**

Add:

```ts
export interface WorkbenchSuggestedReply {
  readonly reply: string;
  readonly purpose: string;
}
```

Use the supplied list when present; otherwise preserve the current generated V0.4 suggestions. Keep “填入输入框”, feedback, correction, materials, manuals, and order-operation tabs unchanged.

- [ ] **Step 4: Run V0.4 tests**

Run: `npm test -- src/v04/V04App.test.tsx`

Expected: PASS with both compatibility and custom-suggestion coverage.

- [ ] **Step 5: Commit**

```bash
git add src/v04/VerificationWorkbench.tsx src/v04/V04App.test.tsx
git commit -m "refactor(v04): allow injected assistant replies"
```

### Task 4: Replace the V0.5 Case Panel with the V0.4-Structured Workbench

**Files:**
- Create: `src/v05/OwnerWorkbench.tsx`
- Modify: `src/v05/V05App.tsx`
- Modify: `src/App.tsx`
- Modify: `src/v05/styles.css`
- Modify: `src/App.test.tsx`

- [ ] **Step 1: Write failing application tests**

Add assertions for the approved interface:

```ts
expect(screen.queryByText("即将进入的新工单")).not.toBeInTheDocument();
expect(screen.queryByText(/稍后进入/)).not.toBeInTheDocument();
expect(screen.getByRole("region", { name: "客户会话" })).toBeInTheDocument();
expect(screen.getByRole("region", { name: "公司处理后台" })).toBeInTheDocument();
expect(screen.getByRole("tab", { name: /订单信息/ })).toBeInTheDocument();
expect(screen.queryByText("建议处置")).not.toBeInTheDocument();
expect(screen.queryByRole("button", { name: /补发配件.*预算/ })).not.toBeInTheDocument();
```

Mock the copilot endpoint with a turn suggestion, request analysis, and assert the reply draft can be filled into the V0.4 composer.

- [ ] **Step 2: Run application tests and verify failure**

Run: `npm test -- src/App.test.tsx`

Expected: FAIL because future tickets and the direct route grid are still rendered.

- [ ] **Step 3: Implement `OwnerWorkbench`**

Compose:

```tsx
<section className="v05-owner-workspace" aria-label="人工处理工作台">
  <CustomerServiceChat
    customer={ticket.scenario.customer}
    subject={ticket.scenario.title}
    agentLabel="你"
    lines={workflow.conversation}
    status="等待老板处理"
    ariaLabel="客户会话"
    footerNote="回复、追问和订单操作会推进班次"
    composer={composer}
  />
  <aside className="v04-service-console" aria-label="公司处理后台">
    <VerificationWorkbench
      spec={verificationSpecForScenario(ticket.scenario)}
      state={workflow.verification}
      onChange={onVerificationChange}
      suggestedReplies={suggestion ? [{
        reply: suggestion.replyDraft,
        purpose: suggestion.replyPurpose,
      }] : undefined}
      onUseSuggestedReply={setReplyDraft}
      orderOperations={operations}
      executeOperationDisabled={!selectedAction}
      onExecuteOperation={executeOperation}
    />
  </aside>
</section>
```

Build `operations` with `standardOrderOperations`; do not render `scenario.routes` directly. Resolve the selected business operation only when the player confirms it.

- [ ] **Step 4: Wire V0.5 state and hide incoming tickets**

In `V05App.tsx`:

- derive the queue from `arrivedTickets(shift)`;
- select the first arrived ticket when the previous selection is unavailable;
- replace total progress with “本班已处理” and “当前队列” metrics;
- remove `future`, `future-case`, `route-grid`, and the separate final-action copilot panel;
- keep the playbook and event panels below the workbench;
- keep the AI request inside the workbench and store suggestions by case.

- [ ] **Step 5: Load and constrain the V0.4 styles**

In `src/App.tsx`, load `./v04/styles.css` before `./v05/styles.css`. Add `v04-shell` to the V0.5 root so existing V0.4 variables resolve, then override its nested min-height/background in V0.5:

```css
.v05-shell.v04-shell { min-height: 100vh; background: #edf1ee; }
.workspace-grid { grid-template-columns: minmax(225px, .68fr) minmax(0, 2.33fr); }
.v05-owner-workspace {
  min-width: 0;
  min-height: 670px;
  display: grid;
  grid-template-columns: minmax(390px, 1.08fr) minmax(340px, .92fr);
  border: 1px solid #c7d0ca;
  background: #fff;
}
.v05-owner-workspace > .v04-service-chat { margin: 12px; min-height: 0; }
```

At mobile widths, stack queue, chat, and backoffice without hiding any tabs or controls.

- [ ] **Step 6: Run application tests**

Run: `npm test -- src/App.test.tsx`

Expected: all V0.5 application tests PASS.

- [ ] **Step 7: Commit**

```bash
git add src/v05/OwnerWorkbench.tsx src/v05/V05App.tsx src/App.tsx src/v05/styles.css src/App.test.tsx
git commit -m "feat(v05): restore multi-turn owner workbench"
```

### Task 5: Full Verification and Browser QA

**Files:**
- No planned file changes; Step 7 names the complete allowed fix set if verification identifies a defect.

- [ ] **Step 1: Run the complete automated suite**

Run: `npm test`

Expected: all tests PASS with zero failures.

- [ ] **Step 2: Run the production build**

Run: `npm run build`

Expected: TypeScript and Vite build exit 0.

- [ ] **Step 3: Restart the managed development service**

Run: `launchctl kickstart -k gui/$(id -u)/com.zeroemployees.vite5175`

Expected: launchd reports the job running and `http://127.0.0.1:5175/` returns HTTP 200.

- [ ] **Step 4: Verify the desktop workflow in a real browser**

At `1440x1000` verify:

- no future-ticket placeholder or future count is visible;
- only arrived tickets appear;
- selected owner case shows customer chat plus company-backoffice tabs;
- Euler suggestion fills the current reply composer and does not show a final action;
- a follow-up reveals the authored customer response;
- order operations remain unavailable or incomplete until their business prerequisites are met;
- confirming an operation produces the authored result and updates metrics.

- [ ] **Step 5: Verify the mobile workflow**

At `390x844` verify queue, chat, tabs, composer, and order-operation controls are reachable without overlap or clipped text.

- [ ] **Step 6: Run security submission for every modified business-code file**

Run the required submissions with risk categories matching each file's trust boundary:

```bash
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/types.ts --risks NONE --summary ""
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/copilot.ts --risks PROMPT_INJECTION,UNTRUSTED_MODEL_OUTPUT --summary "模型输入仅包含已揭示事实，输出经过精确结构、引用范围与文本安全校验。"
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/vite.config.ts --risks PROMPT_INJECTION,UNTRUSTED_MODEL_OUTPUT,DENIAL_OF_SERVICE --summary "服务端限制请求体、同源、频率与超时，并拒绝越界模型输出。"
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/ownerWorkflow.ts --risks DATA_EXPOSURE,STATE_INTEGRITY --summary "工作流只揭示已触发的会话和资料，不读取隐藏结算字段。"
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/engine.ts --risks STATE_INTEGRITY --summary "未到达工单保留在确定性引擎内部，不通过玩家选择器泄露。"
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v04/VerificationWorkbench.tsx --risks XSS,STATE_INTEGRITY --summary "注入建议仅作为 React 文本渲染并保持原有核验状态边界。"
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/OwnerWorkbench.tsx --risks XSS,STATE_INTEGRITY --summary "客户回复和模型建议通过 React 文本渲染，订单操作仍受确定性前置条件约束。"
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/v05/V05App.tsx --risks DATA_EXPOSURE,STATE_INTEGRITY --summary "界面只展示已到达工单和已揭示事实，不暴露未来工单与隐藏路线。"
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/src/App.tsx --risks NONE --summary ""
```

Do not submit documentation-only files.

- [ ] **Step 7: Commit any verification fixes**

If verification required code fixes, stage the same scoped implementation files and commit:

```bash
git add src/v05/types.ts src/v05/copilot.ts src/v05/copilot.test.ts src/v05/ownerWorkflow.ts src/v05/ownerWorkflow.test.ts src/v05/engine.ts src/v05/engine.test.ts src/v05/OwnerWorkbench.tsx src/v05/V05App.tsx src/v05/styles.css src/v04/VerificationWorkbench.tsx src/v04/V04App.test.tsx src/App.tsx src/App.test.tsx vite.config.ts
git commit -m "fix(v05): address owner workbench verification"
```

If no fixes were needed, do not create an empty commit.
