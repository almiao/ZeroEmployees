# Auto-Close and Post-Shift Teaching Design

Date: 2026-07-24
Status: Approved

## Goal

Close the shift automatically once every case has a frozen decision or a final
settlement, then run Hengjian settlement before offering teaching for all
eligible owner-handled cases.

## Flow

1. The owner freezes the final open case.
2. The app automatically closes the shift exactly once.
3. Hengjian settles every frozen case.
4. The daily settlement view presents the completed results.
5. The owner enters a dedicated post-shift teaching view.
6. Every eligible case can be taught once, in any order, or teaching can be
   skipped entirely.
7. The owner continues to post-shift analysis and then the next shift.

## Automatic Close

Keep `closeShiftForSettlement` as the engine boundary that validates whether a
shift can close. The React application watches for a fully handled active shift
and applies that transition through an idempotent effect. This removes the
manual close action without weakening the engine guard or causing repeated
close events during re-renders.

The shift is ready to close when it has at least one frozen decision and every
ticket is either `decision_frozen` or `completed`. An already ended shift is not
closed again.

## Post-Shift Teaching

Add `teaching` as a review mode between `settlement` and `analysis`. The daily
settlement action opens the teaching view rather than analysis directly.

The teaching view lists all tickets that:

- were handled by the owner;
- have completed Hengjian settlement;
- have a lesson matching the frozen action; and
- have not already produced a playbook page.

Each eligible case has its own teaching action. Teaching records the matching
playbook page and is idempotent. Because the shift is already closed, it does
not advance `currentMinute`, add owner time, trigger arrivals, or run SLA
expiration. The existing in-shift teaching behavior is removed from the active
workbench so the product has one clear teaching phase.

If there are no eligible cases, the view explains that there is nothing to
teach and still allows continuation. The owner may also skip remaining cases at
any time. Both paths lead to post-shift analysis.

## State and Reset

Teaching progress remains in `ShiftState.playbook`, preserving the existing
source-of-truth and duplicate protection. Resetting the shift restores review
mode to `settlement`, so a new run follows the complete flow again.

## Failure Handling

- `closeShiftForSettlement` leaves an incomplete shift unchanged.
- Post-shift teaching leaves the state unchanged for unknown, Euler-handled,
  unsettled, lessonless, or already taught cases.
- Hengjian retry behavior remains unchanged and teaching is inaccessible until
  all frozen cases have settled.

## Tests

- Engine tests prove post-shift teaching works after close without changing
  time and remains idempotent.
- Component tests cover multiple eligible cases, per-case completion, empty
  state, and skipping to analysis.
- V0.6 integration proves the final frozen action closes automatically, invokes
  Hengjian, shows daily settlement, then enters teaching before analysis.
- The full test suite and production build guard the existing workbench and
  explicit case routes.
