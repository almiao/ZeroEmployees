# V0.3 Conversation And Reasoning Layout Design

Date: 2026-07-16
Status: Approved interaction design, pending implementation plan

## Problem

The current coaching and delegated-case screens mix four different kinds of information:

1. customer/Vera conversation;
2. owner coaching interventions;
3. order, warehouse, device, account, and policy records;
4. Vera's notebook recall and decision trace.

The left column therefore does not read as a complete customer-service conversation. In delegated batches it becomes more confusing because structured facts are repeated below a three-message transcript without a section that explains what those blocks are.

The content model creates the same problem. Generic delegated cases currently contain one customer opening. Runtime simulation appends one Vera decision and one customer outcome, so every case is effectively:

```text
customer asks once
-> Vera answers once
-> customer reacts once
```

That is a deterministic test fixture, not a believable Chinese e-commerce customer-service record.

## Goals

1. Make the left column mean one thing everywhere: the complete customer/Vera conversation.
2. Move owner interventions and business records into explicit right-column sections.
3. Explain Vera's reasoning as a visible causal sequence rather than the vague label "what she thought."
4. Expand both teaching sources and all 23 delegated cases into purposeful multi-turn conversations.
5. Preserve the deterministic facts, notebook recall, actions, outcomes, later-evidence timing, and multi-page conflict behavior already validated in V0.3.

## Non-Goals

- No generative dialogue model in this slice.
- No free-text customer simulator or branching live chat.
- No new facts, actions, business policies, costs, scores, or balancing systems.
- No change to notebook matching, proposal confirmation, merge, or immutable history semantics.
- No repeated greetings or filler added merely to make transcripts longer.

## Information Architecture

### Left column: customer and Vera only

Every coaching and delegated-case screen labels the left panel `客户与薇拉的完整对话`.

It may contain only:

- `customer` transcript lines;
- `vera` transcript lines.

It must not contain manager coaching, warehouse messages, system messages, fact cards, trace explanations, or outcome metrics.

The conversation remains chronological. Before an action is revealed, the panel shows the authored conversation up to, but not including, Vera's final executed decision. At the result phase it appends Vera's executed reply and the customer's reaction. No structured facts appear below the panel.

### Coaching right column

The two teaching-source screens divide the right column into three clearly named sections:

1. `你在旁边怎么教`: the `manager` transcript lines, in chronological order.
2. `这单核对了哪些业务记录`: `warehouse` and `system` transcript lines, in chronological order.
3. `让薇拉带走哪条依据`: the existing selectable fact choices that become the teaching source.

The current standalone Vera quote is replaced by a short status sentence under the third section:

> 她会先照你选中的依据处理；结束后，再用自己的话总结经验。

The completion command remains explicit and unchanged in meaning.

### Delegated-batch right column

The right column uses stable section names across all three batches.

#### Phase 1: available information

Show `薇拉处理前掌握的信息` with all `knownFacts`, grouped by source:

- customer statement;
- order record;
- warehouse record;
- device record;
- account record;
- policy record.

This is not a second transcript. It is a compact evidence list with visible source labels.

#### Phase 2: reasoning

After the player asks to see the reasoning, show `薇拉为什么这样判断` as an ordered explanation:

1. `当前对应的事实`: the concrete known facts used by the selected notebook candidate or hard policy.
2. `她翻到的小本本`: the exact human-readable page sentence and source customer; if no page matches, explicitly say that she found no applicable experience; if hard policy applies, say the safety policy handled the case before the notebook.
3. `仍有疑点`: downweighted facts, applied notes, or genuine ambiguity when present.

The explanation must not stop at "she remembered Lin Mo." It must identify the current facts that made the prior customer feel relevant.

#### Phase 3: action and consequence

After the action is revealed, append:

- `她最终做了什么`: the executed Vera reply/action;
- `处理后新增记录`: only `revealedFacts`, after the action.
- `客户后来怎样`: the customer's reaction, customer-world outcome, and nonnumeric follow-up state.

Later records never appear in Phase 1 or Phase 2. In Phase 3 the causal order is action, later record, then customer outcome.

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

Each delegated case contains 3-7 authored pre-decision customer/Vera messages. Runtime then appends Vera's final action and the customer's outcome, producing 5-9 visible messages in the completed conversation.

Each teaching source contains 6-10 visible customer/Vera messages after manager and business-record lines are partitioned out.

Length is a range, not a quota. A message remains only when it changes at least one of:

- the customer's concrete need;
- the location or severity of the problem;
- the evidence available to Vera;
- the deadline or restoration goal;
- the customer's trust, frustration, or willingness to continue;
- the action Vera is considering.

No transcript uses repeated greetings, apologies, or paraphrases to meet the range.

### Dialogue structure

Conversations should use structures calibrated from JDDC/CSDS-style Chinese e-commerce service dialogue without copying raw dataset conversations:

- vague complaint -> targeted clarification -> concrete need;
- missing item claim -> packaging/order check -> delivery expectation;
- urgent deadline -> "when can it arrive" clarification -> acceptable recovery;
- conflicting evidence -> cautious verification instead of automatic concession;
- repeated complaint -> account/order-history check;
- safety complaint -> immediate stop-use instruction before ordinary resolution.

Customer language may be incomplete, colloquial, impatient, or multi-intent. Vera's intermediate replies may ask one useful question at a time. The final action remains engine-authored and deterministic.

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

### `ConversationThread`

Replaces the ambiguous general-purpose `ChatThread` on coaching and batch screens. It accepts customer/Vera lines only, displays a visible `客户与薇拉的完整对话` heading, and uses stable transcript IDs as React keys.

### `CoachingContextPanel`

Owns the right-column manager guidance, external records, and fact-source selection for teaching A/B. It does not render customer/Vera messages.

### `CaseReasoningPanel`

Owns known facts, recalled pages, matched fact IDs, ambiguity, executed action, later records, and outcome according to the current batch phase. It does not render chat messages.

The components may live in `components.tsx` if they remain focused and compact. If the implementation would make that file difficult to scan, the two new panels move to a dedicated `CaseWorkspace.tsx`.

## Error Handling

- A conversation panel rejects or filters non-customer/Vera lines; tests ensure teaching manager/warehouse lines do not leak into it.
- Every scenario must begin with a customer message.
- Every delegated scenario must contain at least one pre-decision Vera reply and at least two customer messages.
- Transcript IDs must remain unique inside each scenario and across runtime suffixes.
- A matched fact ID shown in reasoning must resolve to `run.knownFacts`.
- A revealed fact must never appear in the known-information or reasoning phases.
- If no candidate page exists, the reasoning panel must show the base disposition rather than an empty panel.
- If hard policy applies, the panel must not imply that a notebook page caused the action.

## Telemetry

Existing business and notebook telemetry remains authoritative. This layout change adds no new scoring or economic events.

The existing phase events continue to occur in causal order:

```text
auto_case_started
-> notebook_candidates_recalled
-> business_action_executed
-> customer_outcome_revealed
```

Dialogue expansion does not create one telemetry event per message; authored messages are content, not player actions.

## Testing

### Scenario tests

- All 25 scenarios meet their visible conversation length range.
- Every delegated case starts with a customer, contains at least two customer messages and one pre-decision Vera message, and alternates speakers without duplicate consecutive filler.
- All transcript IDs are deterministic and unique.
- Decision-critical facts remain consistent with conversation and business-record text.
- Existing scope-history, page-conflict, evidence-timing, and Round Three behavior signatures do not change.

### Component tests or pure presentation tests

- Conversation partition contains only customer/Vera lines.
- Coaching partition contains manager lines only.
- Business-record partition contains warehouse/system lines only.
- Known facts are visible before reasoning; revealed facts are not.
- Reasoning names matched facts and the recalled page, not only the source customer.
- Result phase appends action, later records, and customer outcome in that order.

### Browser verification

At desktop and mobile widths:

- the left column reads as one uninterrupted customer/Vera conversation;
- no fact blocks appear underneath the conversation;
- coaching guidance and business records have explicit right-column headings;
- delegated reasoning visibly connects current facts to the recalled page;
- expanded 5-9 message cases remain readable without overlap or horizontal scrolling;
- mobile order remains conversation first, then context/reasoning, then command;
- no player-facing money, author-role labels, or later-evidence leakage reappears.

## Documentation

Update the V0.3 implementation map and validation slice to state that case dialogue is multi-turn and that conversation, evidence, and reasoning are separate presentation surfaces. Preserve the deterministic/non-production limitation and JDDC/CSDS content-calibration boundary.
