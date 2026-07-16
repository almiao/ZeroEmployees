# V0.3 Automated Batch Review And Conversation Design

Date: 2026-07-16
Status: Approved and implemented in V0.3

## Implemented Notes

- Current loop: `教完一单 -> 欧拉自动处理整批 -> 老板筛选全部 case -> 打开完整聊天 -> 选中具体回复后决定如何教学`.
- The two teaching sources are synchronous approval scenes: the conversation contains only messages already sent, while Euler's current draft stays visibly `尚未发送` until the owner approves it or rejects it for a bounded rewrite.
- Delegated batches are asynchronous review scenes: every case finishes first, then the owner opens the immutable completed record, marks a specific Euler reply, and decides whether that observed mistake should become a sourced notebook change.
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

1. Give each interaction model one legible contract: sent messages plus a separate pending draft during live coaching, and a complete immutable customer/Euler record during offline review.
2. Keep live owner approval controls outside the customer transcript, and present business records as sourced facts rather than chat messages.
3. Keep reasoning available in later audit/citation views without revealing it before the owner selects a reply in the first offline teaching review.
4. Expand both teaching sources and all 23 delegated cases into purposeful multi-turn conversations.
5. Preserve the deterministic facts, notebook recall, actions, outcomes, later-evidence timing, and multi-page conflict behavior already validated in V0.3.
6. Run each delegated batch automatically and present every completed case in an owner-controlled review workbench.
7. Let the owner filter and sort by observable business results without revealing authored lesson labels.
8. Use 欧拉 consistently across the repository's Chinese content and use the current `euler` export prefix.

## Non-Goals

- No generative dialogue model in this slice.
- No generative/free-text customer simulator or open-ended branching live chat; live coaching is limited to authored approve-or-reject turns with one bounded rewrite.
- No new facts, actions, business policies, scoring model, attention economy, or balancing system.
- The exact authored per-case `处理金额` is an operational review field for filtering, sorting, and review. It is not a budget, profit, economy, or cost-number system; complete cost, reputation, and public-opinion systems remain future design work.
- No change to notebook matching, proposal confirmation, merge, or immutable history semantics.
- No repeated greetings or filler added merely to make transcripts longer.

## Main Loop

After each teaching decision, the complete delegated batch runs without per-case player input:

`教完一单 -> 欧拉自动处理整批 -> 老板筛选全部 case -> 打开完整聊天 -> 选中具体回复后决定如何教学`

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

### Live coaching approval

Each teaching-source screen separates two states that must never be rendered as one completed timeline:

- `已经发出的消息` contains only customer/Euler messages that have actually been sent;
- `欧拉准备这样回复` is a pending draft, visibly labeled `尚未发送`;
- the owner either chooses `认可并发送` or `不认可，退回重拟`;
- a rejected draft remains unsent, and the bounded replacement is sent only after a second explicit approval;
- customer follow-up and newly available order/warehouse facts appear only after the approved message has been sent.

The owner is deciding whether a reply may go out now. They are not reading a prewritten completed timeline and are not choosing one fact to carry forward. Once the customer confirms the resolution, the case closes; if a correction actually occurred, the owner then decides whether it should become a notebook lesson.

The notebook choice appears only if the owner actually rejected at least one draft. If every draft was approved, the case simply continues after sending; the system must not invent a teaching episode that never happened.

The case title may describe the customer's symptom and urgency, but must not reveal the missing component before the live exchange establishes it.

### Delegated-case left column

Completed delegated cases keep the narrower `客户与欧拉的完整对话` panel. It contains only `customer` and `vera` dialogue, followed by Euler's executed reply and the customer's reaction.

This is offline review, not delayed approval. The business action and customer outcome are already immutable. The owner may inspect any completed case, mark one concrete runtime Euler reply, and then accept a bounded sourced teaching proposal or explicitly not teach. There is no intermediate generic evidence picker between opening the record and marking the reply that is actually under review.

In the first offline teaching review, the right column initially contains only `先从聊天里选一条回复`. It must not reveal known-fact analysis, recalled pages, the executed-action explanation, or the authored outcome before the owner selects a reply. After selection, it shows only the selected quote and teaching choices grounded in that runtime line. Every Round One Euler reply has at least one deterministic `rewrite_reply` fallback, presented as `只教这句`; it records coaching and a better hypothetical reply without rewriting the completed transcript or changing the notebook. Notebook-changing choices appear only when the actual notebook history and run evidence support them.

### Later audit/citation right column

Round Two and Round Three audit/citation details may use the four stable sections below. These are natural-language explanations, not a technical trace inspector. They do not appear in the first reply-selection teaching detail.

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

Each of the two teaching sources resolves to exactly 5 sent customer/Euler messages when the bounded revised drafts are approved: one customer opening, two approved Euler replies, and two customer follow-ups. Pending and rejected drafts are approval state, not extra chat messages. External records remain sourced facts and canonical business-record entries, not customer/Euler chat or owner-authored intervention lines.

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

`TranscriptLine` remains the stable source of authored and runtime messages. For delegated cases, `ScenarioDefinition.openingTranscript` contains the authored pre-decision conversation. For a teaching source, it stores the canonical completed record and any external record lines, but not owner guidance.

`ScenarioDefinition.liveCoaching` owns the synchronous approval script separately:

```ts
interface LiveCoachingScript {
  scenarioId: string;
  openingLines: readonly TranscriptLine[];
  initialFactIds: readonly string[];
  turns: readonly {
    draftText: string;
    revisedDraftText: string;
    afterSendLines: readonly TranscriptLine[];
    revealedFactIds: readonly string[];
  }[];
}
```

Neither `draftText` nor `revisedDraftText` is appended to the sent conversation until the owner explicitly sends that version. Owner rejection is interaction state and telemetry, not a fake manager message inserted into the customer transcript.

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
businessRecordLines = warehouse + system
```

## Component Boundaries

The implemented file map is:

- `batchReview.ts`: observable run tags, the six filters, three sorts, transcript partitioning, and fixed automatic telemetry;
- `BatchReviewWorkspace.tsx`: the shared workbench and selected completed-case detail for all three batches;
- `ReviewOneWorkspace.tsx`: the one-case teaching demo and runtime Euler-reply selection;
- `LiveCoachingWorkspace.tsx`: sent-message history, current known facts, one unsent Euler draft, rejection/rewrite, and explicit send approval;
- `V03App.tsx`: explicit round run state, round composition, and handler-only batch launch.

### `BatchReviewWorkbench`

Owns the complete-case list, observable tags, filters, sorting, selected-case identity, and back navigation. It receives completed simulations and scenario display data; it never reads scenario roles to produce labels.

The same component is reused for all three batches. Stage-specific teaching or merge controls are composed around it rather than duplicating three incompatible case lists.

### `ConversationThread`

Replaces the ambiguous general-purpose `ChatThread` on selected-case screens. It accepts customer/Euler lines only, displays a visible `客户与欧拉的完整对话` heading, and uses stable transcript IDs as React keys.

### `LiveCoachingWorkspace`

Renders `已经发出的消息` separately from the current `尚未发送` draft. Rejecting a draft exposes one authored correction reason and bounded replacement; approving either version appends only the chosen version, then reveals the customer's next message and the facts made available by that exchange. The component never renders rejected or merely proposed text as if the customer had already received it.

If at least one draft was rejected, completion offers `整理成小本本` or `这次不记`. If every draft was approved, completion offers only a continue action and records no fabricated rewrite.

### Completed-case reasoning block

In audit/citation mode, `CompletedCaseDetail` owns known facts, recalled pages, matched fact IDs, downweighted known facts, executed action, later records, and outcome. In reply-selection mode, it suppresses that block and renders the selection/teaching child instead.

The components may live in `components.tsx` if they remain focused and compact. If the implementation would make that file difficult to scan, the two new panels move to a dedicated `CaseWorkspace.tsx`.

### Teaching confirmation

The current demo selects one case at a time and marks one runtime Euler reply. Every Round One Euler reply receives at least one confirmable deterministic `只教这句` fallback. When broad A was actually recalled for `r1-phantom`, executed the erroneous dispatch, and the owner marked that runtime decision reply, two notebook-changing choices appear in addition to that fallback. Exact, bounded, or skipped A and other targets keep the reply-scoped fallback without fabricating a notebook rule. Future providers may generate candidates, but a failed, invalid, stale, or out-of-bounds AI result is discarded and the deterministic catalog remains available. Nothing is written before explicit confirmation; confirming `rewrite_reply` records reply-level coaching but leaves the exact same book, while a confirmed notebook effect uses the existing immutable mutation path. Switching replies, returning to the batch, or choosing no case also leaves the exact same book. Merge carries forward only notes already confirmed onto its source pages, never a candidate or case that the owner did not confirm.

## Error Handling

- A completed-case conversation panel rejects or filters non-customer/Euler lines.
- A live pending draft must not appear under `已经发出的消息` before explicit approval, and a rejected draft must never be appended later as if it was sent.
- Every scenario must begin with a customer message.
- Every delegated scenario must contain at least one pre-decision Euler reply and at least two customer messages.
- Transcript IDs must remain unique inside each scenario and across runtime suffixes.
- In audit/citation mode, a matched fact ID shown in reasoning must resolve to `run.knownFacts`.
- In audit/citation mode, a revealed fact must never appear in the known-information or reasoning phases.
- In audit/citation mode, no candidate page shows the base disposition rather than an empty panel.
- In audit/citation mode, hard policy must not be presented as a notebook-caused action.
- In reply-selection mode, no reasoning or outcome block appears before or after reply selection; only the selection prompt, selected quote, the deterministic reply-scoped fallback, and any evidence-supported notebook proposals are shown.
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

- Both teaching sources define one customer opening and two pending approval turns; approving the bounded revisions produces exactly 5 sent customer/Euler messages. All 23 delegated scenarios provide exactly 5 authored opening messages and meet the 5-9 completed-conversation range.
- Teaching-source scenario tests reconstruct the completed record only from the approved reply for each turn plus its post-send customer response; unsent originals and owner rejection state are not transcript lines.
- Every delegated case starts with a customer, contains at least two customer messages and one pre-decision Euler message, and alternates speakers without duplicate consecutive filler.
- All transcript IDs are deterministic and unique.
- Decision-critical facts remain consistent with conversation and business-record text.
- Existing scope-history, page-conflict, evidence-timing, and Round Three behavior signatures do not change.
- All three batch entry points immediately produce a complete workbench; no per-case playback phase remains.

### Component tests or pure presentation tests

- Conversation partition contains only customer/Euler lines.
- Business-record partition contains warehouse/system lines only.
- Live coaching keeps the pending draft outside sent messages, appends only the approved version, and reveals the next customer response only after sending.
- Every filter returns exactly the cases implied by observable run data.
- Amount sorting is descending and stable for equal values.
- Follow-up sorting is stable and never mutates authored order.
- In audit/citation mode, known facts are visible under `欧拉注意到了什么`; revealed facts appear only under `后来发生了什么`.
- Audit/citation reasoning names matched facts and the recalled page, not only the source customer.
- The first offline teaching detail initially shows only the complete chat and reply-selection prompt; teaching appears only after one Euler line is selected.
- Every Round One Euler reply shows at least one deterministic `只教这句` choice; a reply without sufficient notebook evidence shows no notebook-changing choice, and an invalid or failed AI result falls back to the deterministic catalog.

### Browser verification

At desktop and mobile widths:

- each round opens on the complete-case workbench without per-case playback;
- filters and amount sorting work without hiding unselected cases permanently;
- every row shows its exact handling amount and observable tags;
- on delegated-case screens the left column reads as one uninterrupted customer/Euler conversation;
- on live coaching screens only sent messages appear in the conversation, while the current draft remains visibly unsent until approval;
- rejecting a live draft does not make it appear in chat, and the next customer reply arrives only after one version is sent;
- on offline review screens the owner opens a complete immutable record and marks the concrete Euler reply to teach from;
- the first offline teaching detail does not expose reasoning or teaching choices before a reply is selected;
- later audit/citation details visibly connect current facts to the recalled page;
- expanded 5-9 message cases remain readable without overlap or horizontal scrolling;
- mobile order remains conversation first, then the mode-appropriate selection/teaching or audit context;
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
