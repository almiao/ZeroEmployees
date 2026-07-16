# V0.3 Automated Batch Review And Conversation Design

Date: 2026-07-16
Status: Approved and implemented in V0.3

## Implemented Notes

- Current loop: `教完一单 -> 欧拉自动处理整批 -> 老板筛选全部 case -> 打开完整聊天和判断依据 -> 自己决定是否教学`.
- There is no case-by-case viewing stage or button. Each 6/7/10-case batch runs once from an explicit user-action handler, producing 23 completed runs; render and `useEffect` do not launch it.
- `batchReview.ts`, `BatchReviewWorkspace.tsx`, and `ReviewOneWorkspace.tsx` implement observable filtering, reusable review/detail surfaces, and the one-case teaching demo. `V03App.tsx` owns explicit automatic-run state and round composition.
- Task 4 also landed real decision-time deadline evidence, an explainable 9:9 personality tie for `r2-costly-conflict`, and explicit note authorization/provenance. Merge inherits only previously confirmed source-page notes and never absorbs an unconfirmed case.
- The current export prefix is `euler`; stable internal schema values remain unchanged.

## Problem

Before this implementation, the coaching and delegated-case screens mixed four different kinds of information:

1. customer/Euler conversation;
2. owner coaching interventions;
3. order, warehouse, device, account, and policy records;
4. Euler's notebook recall and decision trace.

The left column therefore did not read as a complete customer-service conversation. In delegated batches it was more confusing because structured facts were repeated below a three-message transcript without a section that explained those blocks.

The former content model created the same problem. Generic delegated cases contained one customer opening, followed only by one runtime Euler decision and one customer outcome:

```text
customer asks once
-> Euler answers once
-> customer reacts once
```

That is a deterministic test fixture, not a believable Chinese e-commerce customer-service record.

The former batch flow also contradicted the owner-review fantasy: the UI forced the player through cases in author order before review, instead of letting the owner begin with observable follow-up, satisfaction, handling amount, or later-record signals.

## Goals

1. Make the left column mean one thing everywhere: the complete customer/Euler conversation.
2. Move owner interventions and business records into explicit right-column sections.
3. Explain Euler's reasoning as a visible causal sequence rather than the vague label "what she thought."
4. Expand both teaching sources and all 23 delegated cases into purposeful multi-turn conversations.
5. Preserve the deterministic facts, notebook recall, actions, outcomes, later-evidence timing, and multi-page conflict behavior already validated in V0.3.
6. Run each delegated batch automatically and present every completed case in an owner-controlled review workbench.
7. Let the owner filter and sort by observable business results without revealing authored lesson labels.
8. Use 欧拉 consistently across the repository's Chinese content and use the current `euler` export prefix.

## Non-Goals

- No generative dialogue model in this slice.
- No free-text customer simulator or branching live chat.
- No new facts, actions, business policies, scoring model, attention economy, or balancing system.
- The exact authored per-case `处理金额` is an operational review field for filtering, sorting, and review. It is not a budget, profit, economy, or cost-number system; complete cost, reputation, and public-opinion systems remain future design work.
- No change to notebook matching, proposal confirmation, merge, or immutable history semantics.
- No repeated greetings or filler added merely to make transcripts longer.

## Main Loop

After each teaching decision, the complete delegated batch runs without per-case player input:

`教完一单 -> 欧拉自动处理整批 -> 老板筛选全部 case -> 打开完整聊天和判断依据 -> 自己决定是否教学`

```text
owner finishes teaching
-> Euler processes every case in the batch
-> all case decisions and outcomes are recorded
-> owner review workbench opens
-> owner filters, sorts, and inspects any case
-> owner decides which case, if any, should teach Euler
```

There is no author-ordered case viewing stage or next-case command. The batch runs once, then the owner actively chooses cases from the daily/batch review workbench.

Automatic execution does not mean hidden execution. Every case retains its complete transcript, known facts, notebook trace, action, later records, outcome, handling amount, and telemetry.

### Round behavior

- Round One runs all 6 cases, then opens the workbench. The owner may inspect any case and mark one Euler reply for the existing bounded teaching-proposal flow.
- Round Two runs all 7 cases, then opens the same workbench. The existing shared-success and conflict-cost citations are chosen from inspected cases; merge remains player-initiated.
- Round Three runs all 10 cases, then opens the same workbench before final reflection and export.

No round preselects an incident, teaching target, shared-success case, or conflict case.

## Owner Review Workbench

### Default list

The workbench initially shows every completed case in authored processing order. It does not rank or highlight a preferred teaching target.

Each row or card displays only observable operational information:

- customer name;
- customer issue summary derived from the conversation;
- concrete customer-world outcome;
- exact handling amount, displayed as `¥N`;
- follow-up state;
- customer satisfaction state;
- whether later records appeared.

It must not display scenario roles or authored conclusions such as incident, positive transfer, overreach, correct case, wrong case, or recommended teaching.

### Filters

The workbench provides a segmented or tab-like filter set:

- `全部`;
- `需要老板处理`;
- `客户不满意`;
- `客户满意`;
- `有处理金额`;
- `处理后有新记录`.

Filters are derived only from completed case data:

```text
需要老板处理 = followupWork > 0 or final action is hold_and_verify
客户不满意 = customerGoal is partial or unmet
客户满意 = customerGoal is met
有处理金额 = cashSpent > 0
处理后有新记录 = revealedFacts is not empty
```

The UI may show `部分达成` as a row tag, but the main dissatisfied filter includes it.

### Sorting

The workbench provides:

- `处理顺序` (default);
- `金额从高到低`;
- `需要跟进优先`.

Sorting never changes engine history or telemetry order. It changes only the owner's view.

### Handling amount

The existing deterministic `cashSpent` field is presented as the case's `处理金额`. It covers refund, replacement, dispatch, and other company outlay already authored in the scenario outcomes. The UI may use `高金额` as a neutral operational tag when the amount is at least `¥200`, but this threshold is not a score and does not imply that the case should be taught.

The implementation does not add budgets, profit, daily targets, reputation values, public-opinion values, a complete cost-number system, or an attention-point economy.

Workbench labels come only from observable run data: follow-up/需要老板处理, customer satisfaction, handling amount, and later records. Authored scenario roles and consequence axes remain available for validation but never become owner-facing workbench labels.

## Information Architecture

### Left column: customer and Euler only

Every coaching and delegated-case screen labels the left panel `客户与欧拉的完整对话`.

It may contain only:

- `customer` transcript lines;
- `vera` transcript lines, rendered to the player as `欧拉`.

It must not contain manager coaching, warehouse messages, system messages, fact cards, trace explanations, or outcome metrics.

The conversation remains chronological. Before an action is revealed, the panel shows the authored conversation up to, but not including, Euler's final executed decision. In a completed case it appends Euler's executed reply and the customer's reaction. No structured facts appear below the panel.

### Coaching right column

The two teaching-source screens divide the right column into three clearly named sections:

1. `你在旁边怎么教`: the `manager` transcript lines, in chronological order.
2. `这单核对了哪些业务记录`: `warehouse` and `system` transcript lines, in chronological order.
3. `让欧拉带走哪条依据`: the existing selectable fact choices that become the teaching source.

The current standalone Euler quote is replaced by a short status sentence under the third section:

> 她会先照你选中的依据处理；结束后，再用自己的话总结经验。

The completion command remains explicit and unchanged in meaning.

### Selected-case right column

The right column uses stable section names whenever the owner opens a case from the workbench. These are natural-language explanations, not a technical trace inspector.

#### What Euler noticed

Show `欧拉注意到了什么` with the decision-relevant `knownFacts`, grouped by source:

- customer statement;
- order record;
- warehouse record;
- device record;
- account record;
- policy record.

This is not a second transcript. It is a compact evidence list with visible source labels.

#### Who Euler remembered

Show `欧拉想起了哪位客户`:

- the exact human-readable notebook sentence and source customer;
- the current facts that made that prior customer feel relevant;
- if no page matched, a plain statement that no applicable experience was found;
- if hard policy applied, a plain statement that the safety requirement handled the case before the notebook.

The explanation must not stop at "she remembered Lin Mo." It must identify the current facts that made the prior customer feel relevant. When a known fact was downweighted, add the natural sentence `她也看到了，但当时没有把它当成关键` instead of a generic `疑点` section.

#### What Euler replied

Show `所以欧拉怎么回复` with the exact executed reply and business action.

#### What happened later

Show `后来发生了什么` in causal order:

- `处理后新增记录`: only `revealedFacts`, after the action;
- `客户后来怎样`: the customer's reaction, customer-world outcome, and nonnumeric follow-up state.

Later records never appear under `欧拉注意到了什么` or `欧拉想起了哪位客户`. The visible causal order remains reply, later record, then customer outcome.

## Conversation Content Contract

### Coverage

The rewrite covers:

- teaching source A;
- teaching source B;
- all 6 Round One cases;
- all 7 Round Two cases;
- all 10 Round Three cases.

This is 25 authored customer-service conversations in total. A mixed implementation where only key incidents receive realistic dialogue is not acceptable.

### Length and rhythm

Each delegated case contains exactly 5 authored pre-decision customer/Euler opening messages. Runtime then appends Euler's final action and the customer's outcome, producing 5-9 visible messages in the completed conversation.

Each of the two teaching sources contains exactly 6 visible customer/Euler messages after owner coaching and business-record lines are partitioned into the right column.

Length is a range, not a quota. A message remains only when it changes at least one of:

- the customer's concrete need;
- the location or severity of the problem;
- the evidence available to Euler;
- the deadline or restoration goal;
- the customer's trust, frustration, or willingness to continue;
- the action Euler is considering.

No transcript uses repeated greetings, apologies, or paraphrases to meet the range.

### Dialogue structure

Conversations should use structures calibrated from JDDC/CSDS-style Chinese e-commerce service dialogue without copying raw dataset conversations:

- vague complaint -> targeted clarification -> concrete need;
- missing item claim -> packaging/order check -> delivery expectation;
- urgent deadline -> "when can it arrive" clarification -> acceptable recovery;
- conflicting evidence -> cautious verification instead of automatic concession;
- repeated complaint -> account/order-history check;
- safety complaint -> immediate stop-use instruction before ordinary resolution.

Customer language may be incomplete, colloquial, impatient, or multi-intent. Euler's intermediate replies may ask one useful question at a time. The final action remains engine-authored and deterministic.

JDDC/CSDS are structural calibration references. The implementation does not claim that any conversation was copied line by line from either dataset.

### Fact consistency

Every fact implied by the conversation must exist in the scenario's authored facts. Dialogue must not introduce a hidden deadline, product condition, evidence result, or account state that the engine cannot represent.

Conversely, every decision-critical customer fact should be grounded in at least one customer message or clearly labeled business record. The UI may summarize that fact in the right column, but may not invent it there.

## Data Model

`TranscriptLine` remains the stable source of authored and runtime messages. `ScenarioDefinition.openingTranscript` continues to contain all authored chronological lines, including manager and external-record lines for teaching sources.

The generic case authoring input changes from a single `opening: string` to an authored dialogue:

```ts
interface CaseInput {
  // existing fields remain
  openingTranscript: readonly TranscriptLineInput[];
}

type TranscriptLineInput = readonly [
  speaker: "customer" | "vera",
  text: string,
];
```

The scenario helper generates deterministic IDs:

```text
${scenarioId}-opening-1
${scenarioId}-opening-2
...
```

Runtime decision and outcome IDs remain:

```text
${scenarioId}-decision
${scenarioId}-outcome
```

Presentation helpers partition lines by speaker rather than duplicating or rewriting transcript data:

```ts
conversationLines = customer + vera
coachingLines = manager
businessRecordLines = warehouse + system
```

## Component Boundaries

The implemented file map is:

- `batchReview.ts`: observable run tags, the six filters, three sorts, transcript partitioning, and fixed automatic telemetry;
- `BatchReviewWorkspace.tsx`: the shared workbench and selected completed-case detail for all three batches;
- `ReviewOneWorkspace.tsx`: the one-case teaching demo and runtime Euler-reply selection;
- `V03App.tsx`: explicit round run state, round composition, and handler-only batch launch.

### `BatchReviewWorkbench`

Owns the complete-case list, observable tags, filters, sorting, selected-case identity, and back navigation. It receives completed simulations and scenario display data; it never reads scenario roles to produce labels.

The same component is reused for all three batches. Stage-specific teaching or merge controls are composed around it rather than duplicating three incompatible case lists.

### `ConversationThread`

Replaces the ambiguous general-purpose `ChatThread` on coaching and selected-case screens. It accepts customer/Euler lines only, displays a visible `客户与欧拉的完整对话` heading, and uses stable transcript IDs as React keys.

### `CoachingContextPanel`

Owns the right-column manager guidance, external records, and fact-source selection for teaching A/B. It does not render customer/Euler messages.

### `CaseReasoningPanel`

Owns known facts, recalled pages, matched fact IDs, downweighted known facts, executed action, later records, and outcome for the selected completed case. It renders the four natural questions from this design and does not render chat messages.

The components may live in `components.tsx` if they remain focused and compact. If the implementation would make that file difficult to scan, the two new panels move to a dedicated `CaseWorkspace.tsx`.

### Teaching confirmation

The current demo selects one case at a time and marks one runtime Euler reply. Three teaching options appear only when broad A was actually recalled for `r1-phantom`, executed the erroneous dispatch, and the owner marked that runtime decision reply. Exact, bounded, or skipped A and other targets may expose only not teaching. The current system supplies these bounded candidates and future providers may generate them. No option mutates the notebook until the owner explicitly confirms it. Not teaching returns the exact same book. Merge carries forward only notes already confirmed onto its source pages, never a candidate or case that the owner did not confirm.

## Error Handling

- A conversation panel rejects or filters non-customer/Euler lines; tests ensure teaching manager/warehouse lines do not leak into it.
- Every scenario must begin with a customer message.
- Every delegated scenario must contain at least one pre-decision Euler reply and at least two customer messages.
- Transcript IDs must remain unique inside each scenario and across runtime suffixes.
- A matched fact ID shown in reasoning must resolve to `run.knownFacts`.
- A revealed fact must never appear in the known-information or reasoning phases.
- If no candidate page exists, the reasoning panel must show the base disposition rather than an empty panel.
- If hard policy applies, the panel must not imply that a notebook page caused the action.
- Filter and sort state must never remove cases from the underlying completed batch.
- An empty filter result shows a plain empty state and a command to return to `全部`.
- Opening a case and returning preserves the selected filter and sort, but clears reply/proposal selection.

## Telemetry

Existing business and notebook telemetry remains authoritative. This layout change adds no scoring or economic events.

Automatic batch execution records every case once in causal order:

```text
auto_case_started
-> notebook_candidates_recalled
-> business_action_executed
-> customer_outcome_revealed
```

Dialogue expansion does not create one telemetry event per message; authored messages are content, not player actions.

Changing filters, sorting, and opening a case may be recorded as owner-review interaction events, but those events cannot contain scenario roles or system recommendations. Automatic execution must be idempotent per round stage so React rerenders cannot duplicate business events.

Across the three rounds this produces exactly 6/7/10 completed runs, 23 total. Batch launch belongs only to explicit user-action handlers; neither render nor `useEffect` launches or replays a batch.

## Testing

### Scenario tests

- Both teaching sources expose exactly 6 customer/Euler messages, and all 23 delegated scenarios provide exactly 5 authored opening messages and meet the 5-9 completed-conversation range.
- Every delegated case starts with a customer, contains at least two customer messages and one pre-decision Euler message, and alternates speakers without duplicate consecutive filler.
- All transcript IDs are deterministic and unique.
- Decision-critical facts remain consistent with conversation and business-record text.
- Existing scope-history, page-conflict, evidence-timing, and Round Three behavior signatures do not change.
- All three batch entry points immediately produce a complete workbench; no per-case playback phase remains.

### Component tests or pure presentation tests

- Conversation partition contains only customer/Euler lines.
- Coaching partition contains manager lines only.
- Business-record partition contains warehouse/system lines only.
- Every filter returns exactly the cases implied by observable run data.
- Amount sorting is descending and stable for equal values.
- Follow-up sorting is stable and never mutates authored order.
- Known facts are visible under `欧拉注意到了什么`; revealed facts appear only under `后来发生了什么`.
- Reasoning names matched facts and the recalled page, not only the source customer.
- The selected-case explanation orders reply, later records, and customer outcome correctly.

### Browser verification

At desktop and mobile widths:

- each round opens on the complete-case workbench without per-case playback;
- filters and amount sorting work without hiding unselected cases permanently;
- every row shows its exact handling amount and observable tags;
- the left column reads as one uninterrupted customer/Euler conversation;
- no fact blocks appear underneath the conversation;
- coaching guidance and business records have explicit right-column headings;
- selected-case reasoning visibly connects current facts to the recalled page;
- expanded 5-9 message cases remain readable without overlap or horizontal scrolling;
- mobile order remains conversation first, then context/reasoning, then command;
- handling amounts are visible, while budgets, scores, author-role labels, and later-evidence leakage do not appear.

## Global Rename

All repository-tracked Chinese product text now uses `欧拉`, including:

- current and historical UI copy;
- authored dialogue;
- documentation;
- test descriptions and expected Chinese text.

The current V0.3 telemetry download filename replaces the visible `vera-` prefix with `euler-`.

Stable internal schema values such as transcript speaker `"vera"`, existing case IDs, page IDs, telemetry type names, and historical stored identifiers do not need migration. The rename is a product-language replacement, not a data migration.

## Documentation

Update the V0.3 implementation map and validation slice to state that batches run automatically into an owner workbench, case dialogue is multi-turn, amounts are operational review fields, and conversation/evidence/reasoning are separate presentation surfaces. Apply the global Chinese name replacement. Preserve the deterministic/non-production limitation and JDDC/CSDS content-calibration boundary.

V0.3 is a deterministic, repeatable validation slice. It is not a production customer-service system, an online model call, or a complete cost-number system.
