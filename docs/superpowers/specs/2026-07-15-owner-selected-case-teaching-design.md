# V0.3 Owner-Selected Case Teaching Design

Date: 2026-07-15
Status: Approved interaction design, implemented

Implementation plan: [`../plans/2026-07-15-owner-selected-case-teaching.md`](../plans/2026-07-15-owner-selected-case-teaching.md)

## Problem

The previous first review screen identified the important incident for the player, labeled its later evidence as a "counterexample," and immediately offered notebook operations. This skipped the central owner decision: deciding which customer conversation deserves attention and which AI reply should become teaching material.

V0.3 should test a smaller but more authentic loop:

> After AI handles a batch of customer conversations, the owner chooses one case, marks the specific AI reply that appears problematic, reviews authored teaching proposals, and decides whether any proposal should enter the notebook.

The player must discover the teaching target. The system may propose what to remember, but may not silently choose the case, the reply, or the final lesson.

## Goals

1. Present the full delegated batch as ordinary customer-service records without preselecting the authored incident.
2. Let the player open any case and read its complete conversation and later records.
3. Let the player mark one specific Vera reply as the review target.
4. Present two or three authored teaching choices only after the player marks a reply.
5. Require explicit player confirmation before changing the notebook.
6. Preserve "do not teach" as a complete branch.
7. Keep the proposal boundary replaceable: authored proposals now, AI-generated proposals later.

## Non-Goals

- No money, reputation, public-opinion, or balancing system in this slice.
- No daily teaching quota or attention-point economy.
- No automatic incident ranking, clustering, anomaly score, or AI-selected teaching target.
- No multi-case joint teaching in the demo. The later product may allow any number of unrelated or related cases to be selected.
- No automatic rule extraction or automatic notebook write.
- No arbitrary free-text executable rules.
- No claim that the current deterministic prototype can operate a production customer-service system.

## Player Flow

### 1. Review the delegated batch

The review screen shows every completed case with:

- customer name;
- the raw customer/Vera conversation;
- the concrete customer outcome;
- later records that became available after the action;
- existing non-numeric consequences such as reopened work or unresolved need.

Cards must not use author labels such as "incident," "positive transfer," "counterexample," "correct," or "wrong." Visual emphasis may reflect facts visible to the owner, such as a reopened case, but may not reveal the intended lesson.

### 2. Select one case

The player may open any case. Selecting a case does not yet consume a teaching action or change the notebook. The player can return to the batch and inspect another case.

The demo reviews one case at a time. This is an interaction simplification, not a world rule. Future versions may let the player collect several cases regardless of whether they are related.

### 3. Mark a Vera reply

Inside the selected conversation, Vera replies are selectable. The player marks the exact reply they want to review.

The marked reply, the facts available when it was sent, and records revealed later form the proposal input. Customer messages and external records remain readable but are not valid reply targets.

### 4. Review teaching proposals

After a reply is marked, the system shows authored options grounded in that case. For the current Peng Hao incident, the options are:

1. Add a sourced exception: when a customer reports a missing part, check usage, packing, or warehouse records before dispatching another part.
2. Narrow the existing experience to the confirmed same-product missing-part case.
3. Do not teach from this case yet.

Not every selected case must produce a new rule. A case may support only keeping the current notebook or declining to teach. The UI must not invent a rule merely to reward selection.

Current proposals are authored data. A future proposal provider may use an AI model, but it must return the same bounded proposal contract and cannot mutate the notebook.

### 5. Confirm the notebook change

The player sees the exact human-readable sentence that will be added or revised before confirming it. Confirmation creates the immutable notebook snapshot through existing engine operations. Rejecting all proposals leaves the current book unchanged.

## Interaction States

```text
batch review
  -> case opened
      -> Vera reply marked
          -> authored proposals shown
              -> confirm proposal -> notebook snapshot -> next teaching round
              -> do not teach     -> unchanged book    -> next teaching round
          -> unmark reply
      -> return to batch
```

The screen must never jump directly from batch completion to a preselected lesson.

## Data Boundaries

### Review target

The review target is identified by stable case and reply identity, not by rendered text:

```ts
interface CaseReviewTarget {
  scenarioId: string;
  transcriptLineId: string;
}
```

`TranscriptLine` therefore needs a stable `id`. Runtime-generated Vera and customer outcome lines must also receive deterministic IDs.

### Proposal contract

```ts
type TeachingProposalEffect =
  | { kind: "append_note"; pageId: string; note: PageNote }
  | { kind: "revise_scope"; pageId: string; scope: MemoryScope }
  | { kind: "keep_book" };

interface TeachingProposal {
  id: string;
  sourceCaseIds: readonly string[];
  sourceTranscriptLineIds: readonly string[];
  label: string;
  notebookSentence: string | null;
  effect: TeachingProposalEffect;
}
```

The authored proposal catalog is keyed by the stable review target. It may inspect the current active book to omit effects that cannot be applied. The UI never implements notebook mutations directly; confirmed effects route through `appendPageNote`, `revisePageScope`, or the unchanged-book branch.

The future AI proposal provider must produce proposals conforming to this interface, including source case and reply IDs. Proposals without traceable sources are invalid.

## Current Demo Scope

The first implementation changes the first post-batch review only:

- all six Round One cases are inspectable;
- one case is open at a time;
- one Vera reply is markable;
- Peng Hao's problematic dispatch reply has authored append-note, narrow-scope, and keep-book proposals;
- other selections remain inspectable and may return only applicable authored options rather than fabricated lessons;
- the existing second teaching source, two-page conflict, merge, and third-round validation stay unchanged.

This keeps the implementation focused on player agency without turning the slice into a general rule-authoring system.

## Error Handling

- A proposal cannot be confirmed unless its source case and transcript line exist in the completed batch.
- A notebook effect cannot target a missing or inactive page.
- Later records cannot be presented as facts known when the marked reply was sent.
- If the selected reply has no authored behavioral proposal, the player can return to the batch or keep the book unchanged.
- Reopening another case clears the marked reply and proposal selection.
- Confirming one proposal is atomic and creates at most one notebook snapshot.

## Telemetry

Record the player's discovery sequence without recording hidden author labels:

- `case_review_opened` with case ID;
- `vera_reply_marked` with case and transcript-line IDs;
- `teaching_proposal_viewed` with proposal IDs;
- `teaching_proposal_confirmed` with proposal ID and resulting book ID;
- `case_review_abandoned` when the player returns to the batch;
- existing notebook mutation events remain authoritative for the actual change.

## Testing

### Unit tests

- Runtime transcript lines receive stable deterministic IDs.
- Proposal lookup returns options only for the exact marked case/reply target.
- Invalid case, reply, page, or proposal sources are rejected.
- Confirming append-note and revise-scope proposals calls existing immutable engine paths.
- Keeping the book returns the exact same book object.

### Branch tests

- No case is preselected when Round One review opens.
- The player can inspect a successful case, return, and then inspect another case.
- Proposals remain hidden until a Vera reply is marked.
- Peng Hao's marked dispatch reply exposes the three authored choices.
- Confirming each choice produces a distinct later history where expected.
- A case without a behavioral proposal does not fabricate one.

### Browser verification

- Desktop and mobile layouts keep the batch, transcript, marked reply, and proposals readable without overlap.
- The batch screen contains no "counterexample" or "triggered incident page" language.
- The Peng Hao flow is verified end to end: open case, mark reply, view proposal, confirm, and reach the second teaching round.

## Content Direction

Later content expansion should use JDDC/CSDS to increase the number, length, and ambiguity of Chinese e-commerce conversations. Dataset material calibrates task structure, dialogue acts, and language; customer truth, evidence availability, actions, and consequences remain authored and deterministic for V0.3.

More complex future batches may contain unrelated cases, repeated customers, superficially similar cases with different outcomes, conflicting records, and multiple plausible teaching targets. The demo does not require these cases to be clustered before the player reviews them.
