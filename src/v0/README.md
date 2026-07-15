# V0 runtime archive

`V0App.tsx` is the frozen player-facing entry point for the first validation slice.

It deliberately keeps using the original `src/components`, `src/game`, and `src/styles.css` modules. The active application entry point no longer imports it. V0.2 is implemented separately under `src/v02` so the old binary `correct` model cannot silently become part of the new experiment.

The matching experiment specification and findings live in `docs/archive`.
