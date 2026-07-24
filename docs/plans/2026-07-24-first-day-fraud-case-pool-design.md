# First-Day Fraud Case Pool Design

Date: 2026-07-24
Status: Approved

## Goal

Limit the default first-day shift to the four cases categorized under the
`舞弊与滥用` risk dimension:

- C05: a suspected-fraud calibration case where fraud must not be asserted
- C06: return-item swap
- C13: repeated missing-item claims for resale
- C14: warranty replacement fraud after self-inflicted damage

## Design

Keep `CASE_SPECS` as the complete C01-C14 registry. Define the first-day case
pool explicitly in the V0.5 shift content boundary, then derive the matching
arrival profiles from that pool.

The default V0.6 entry continues to use the default shift factory and therefore
loads only C05, C06, C13, and C14. Explicit `?case=<id>` and `?preview=<id>`
routes continue to resolve against the complete registry, so every case remains
available for direct development and QA.

An explicit ID list is preferred over deleting registry entries or filtering
the pool dynamically from risk metadata. It makes day composition intentional,
stable, ordered, and easy to extend when later days are introduced.

## Data Flow

1. `CASE_SPECS` owns all registered cases.
2. `SHIFT_CASES` selects C05, C06, C13, and C14 in that order.
3. `SHIFT_PROFILES` derives arrival and SLA profiles from `SHIFT_CASES`.
4. `createInitialShift()` creates only those four tickets.
5. Explicit case and preview routes bypass the default pool and remain intact.

## Failure Handling

The first-day IDs must resolve to registered cases. Missing IDs should fail
during module initialization instead of being silently omitted, preventing a
partial day after registry changes.

## Tests

- Assert that the default shift contains exactly C05, C06, C13, and C14.
- Assert that their profiles remain aligned with the selected case order.
- Preserve V0.6 route coverage proving a non-first-day case can still be opened
  explicitly.

