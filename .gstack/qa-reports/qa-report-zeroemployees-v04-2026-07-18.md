# ZeroEmployees V0.4 Browser QA Report

## Metadata

- Date: 2026-07-18
- Retest date: 2026-07-19
- QA window: 22:36-23:10 CST (approximately 34 minutes)
- Branch: `codex/v04-aftersales-outsourcing`
- Production root reset commit: `da9cfde`
- URL: `http://127.0.0.1:5176/` (`5175` was occupied, so Vite selected `5176`)
- Browsers: Playwright Chromium, clean in-memory sessions
- Viewports: `1280x720`, `375x812`, and root-reset verification at `320x700`
- State discipline: every gameplay path began with cleared `localStorage`; all state changes used real Playwright clicks
- Browser console: 0 errors, 0 warnings across all tested mutations; only the React DevTools development info message appeared
- External validation: not performed. This report is internal deterministic browser QA, not the requested external 8-player validation.

## Executive Result

V0.4's authored gameplay paths, settlement math, responsive root reset, notebook focus management, authority controls, export feedback, and named evidence trail are operational. The profitable cash route reaches the expected `¥3,750` ending cash and `¥2,950` global profit, while overage and incident choices produce explicit penalties and a loss.

The original High persistence defect and Medium blank-path economy defect are both closed. Browser retesting confirms remediation now persists the exact UI state through reload, and zero delivery now retains only 40% of the service fee, loses `¥310`, and ends as `试运营亏损`. The remaining open issue is the Low mobile filter discoverability weakness; broader gameplay weaknesses around replayability, authored choices, and pacing also remain.

## Tested Paths

### Path 1: Profitable Cash Expansion

1. Wrote broad T01 and T05 teaching pages.
2. Added review pages in the order T07, T04, T03.
3. Submitted trial, expanded with company cash, completed both 8-case full-contract batches, and generated the final report.

Observed exact results:

- Trial disposition spend: `¥365` (`¥700` total, `¥335` remaining)
- Trial delivery profit: `¥1,050`
- Company cash after trial: `¥1,850`
- Cash after self-funded `¥600` expansion: `¥1,250`
- Full-contract disposition spend: `¥4,385` (`¥615` remaining)
- Full-contract delivery profit: `¥2,500`
- Final ending: `优质服务商`
- Final company cash: `¥3,750`
- Global operating profit: `¥2,950`
- F04 evidence: 邵宁 had no applicable experience, remained pending, spent `¥0`, and reduced on-time/satisfied counts by one.
- F16 evidence: 何颂 used `¥650` replacement instead of the `¥280` repair alternative, overspending by `¥370` while remaining inside the full-contract efficiency line.

### Path 2: Blank Notebook

1. Skipped T01 and T05 teaching.
2. Submitted with all eight trial cases pending.
3. Performed no remediation and completed reinspection.

Original exact results, reproduced twice from cleared storage before the fix:

- On-time: `0/8`
- Satisfied: `0/8`
- Owner pending: `8`
- Disposition spend: `¥0`
- Trial/global profit: `¥350`
- Final cash: `¥1,150`
- Expansion: unavailable; full contract not accepted
- Ending: `小而稳定`
- Final copy also says there was not enough completed delivery to describe the run as growth.

This is internally consistent in arithmetic (`1100 - 350 - 400 = 350`) but weak in contract/economy semantics: the player receives the full service fee despite delivering no resolved case, and the ending label reads more positively than the underlying result.

Retest on 2026-07-19 after `6137bcf`:

- Recognized service fee: `¥440` (40% of `¥1,100`)
- Contract penalties: `¥400`
- Operating cost: `¥350`
- Trial/global profit: `-¥310`
- Final cash: `¥490`
- Ending: `试运营亏损`
- Final report naturally explains the `4/8` minimum acceptance line, 40% fee retention, and resulting loss.
- Browser console: `0` errors, `0` warnings.

### Path 3: Overage and Brand Incident

1. Wrote broad T01 and T05 pages.
2. Personally replaced T03's lightly dented refrigerator for `¥750` instead of the `¥80` compensation route.
3. Personally selected T07 remote guidance for `¥0`, causing base arcing and a public safety complaint.
4. Submitted and ended remediation without changing the completed cases.

Observed exact results:

- Trial disposition spend: `¥1,015`
- Budget overage: `¥315`
- Major brand incidents: `1`
- Contract penalty: `-¥700`
- Trial/global profit: `-¥265`
- Final cash: `¥535`
- Final player-facing ending: `试运营亏损`
- Expansion mode: none; the internal ending remains `overextended`, but `透支扩张` is reserved for paths that actually expanded.
- Final trial outcome: `4/8` on-time, `4/8` satisfied, one repeat case, three dissatisfied cases, one incident, one pending case
- Frozen result behavior: after submission, completed T03/T07 takeover route buttons were no longer available, so their outcomes could not be rewritten. Teaching remained available for future judgment.

### Path 4: Failed Trial then Remediation

1. Wrote broad T01 and T05 pages, then submitted immediately.
2. Initial failure: three pending, four dissatisfied, `¥265` spend, `¥350` profit.
3. Added T03, T04, and T07 review pages.
4. Reinspection passed, then selected `暂不扩张`.

Observed exact results:

- Before remediation: pending `3`, dissatisfied `4`, spend `¥265`, profit `¥350`
- Before resubmission: pending `1`, dissatisfied `2`, spend `¥365`
- Passed trial profit: `¥1,050`
- Final cash: `¥1,850`
- Final ending: `小而稳定`
- T08 remained completed but wrong: one repeat case and one dissatisfied customer persisted after remediation.
- T07 remained pending; pending work was not silently counted as resolved.

## Interaction and Responsive QA

- `320x700` root reset: html/body/root all measured 320px wide, body margin was `0`, no horizontal overflow, and the shell/background shared `rgb(244, 245, 242)`.
- `375x812` welcome: page `scrollWidth === clientWidth === 375`; contract action bottom was about 560px, inside the first viewport.
- `375x812` teaching: no page overflow and no visible button crossed the viewport bounds.
- `375x812` review: page `scrollWidth === clientWidth === 375`; submit action bottom was about 672px, inside the first viewport.
- `375x812` final: page `scrollWidth === clientWidth === 375`.
- Notebook drawer: focus moved to the close control; Escape closed the drawer and returned focus to the `欧拉的小本本` trigger.
- Authority editor: tool toggle and save completed with no console error; controls fit the page width.
- Export: a JSON file downloaded and a visible `经营记录已导出` status included the filename and timestamp.
- Refresh: normal and remediated saved state restored exactly in the 2026-07-19 retest.
- Viewport edge: the review filter row is an internal horizontal scroller. At 375px, `二次售后` and `品牌风险` begin outside the visible area without a strong overflow cue.

## Issues

### ZE-V04-001 - High - Second remediation page fails to persist and refresh rolls back outcomes

Status: **Resolved** on 2026-07-19 by `a4955f4..6fd537f`.

Reproduction:

1. Clear `localStorage` and start a broad T01/T05 run.
2. Submit the initial failed trial.
3. Open T03 and write its review page: no warning appears.
4. Open T04 and write its review page.

Observed:

- An alert appears: `当前进度未能保存；刷新页面会丢失本次进度，请先导出经营记录。`
- Before refresh, UI state is energy `4`, spend `¥365`, and T03/T04 are resolved.
- Stored state remains at energy `5`, spend `¥265`; it contains the T03 notebook page but stale pending trial runs.
- Refresh returns to energy `5`, spend `¥265`; T04 is pending again and its write-page action returns.
- Console remains at 0 errors/0 warnings because the application catches the persistence failure and surfaces only the in-app alert.

Evidence: screenshots 15 and 18. The defect reproduced independently in a fresh Playwright browser session.

Retest evidence: in a real broad/broad remediation run, writing T03 and then T04 produced UI and `localStorage` values of owner energy `4`, disposition spend `¥365`, pending cases `1`, and notebook pages T03/T04. No save-failure alert appeared. Reload preserved the exact state, and the browser console remained at `0` errors and `0` warnings. Evidence: screenshot 26.

### ZE-V04-002 - Medium - Zero delivery still earns profit and receives a positive-sounding ending

Status: **Resolved** on 2026-07-19 by `6137bcf`.

Reproduced twice from clean storage. Skipping both teaching windows leaves all eight cases pending and produces `0/8` on-time and `0/8` satisfied, yet the full `¥1,100` service fee is recognized, global profit is `¥350`, and the ending is `小而稳定`. The final report simultaneously says the run cannot be described as growth. This weakens the failure state and makes non-play economically viable.

Evidence: screenshots 08-10.

Retest evidence: the blank `0/8` path recognizes a `¥440` service fee, applies `¥400` penalties and `¥350` operating cost, produces `-¥310` profit and `¥490` cash, and displays `试运营亏损`. The final report explicitly explains the 40% fee retention and loss in natural language. Browser console remained at `0` errors and `0` warnings. Evidence: screenshot 25.

### ZE-V04-003 - Low - Mobile review filters hide risk states at the right edge

At `375x812`, the page itself does not overflow, but the internal filter strip initially places `二次售后` and `品牌风险` beyond the right viewport edge. Horizontal scrolling works, yet the UI gives little indication that risk filters are hidden. This makes the review surface less scannable on mobile.

Evidence: screenshots 21-22.

## Top Three Issues

The former High and Medium issues are closed:

1. **Closed:** remediation persistence failure and refresh rollback (`ZE-V04-001`).
2. **Closed:** blank-notebook non-delivery profit and positive ending (`ZE-V04-002`).
3. **Open Low:** mobile review hides the last two risk filters without a clear overflow cue (`ZE-V04-003`).

## Verification

- `npm test`: 28 test files passed, `411/411` tests passed on the current HEAD.
- `npm run build`: TypeScript and Vite production build passed; 4,568 modules transformed.
- `jq empty baseline-zeroemployees-v04-2026-07-18.json`: passed.
- `git diff --check`: passed.

## Technical Health Score: 94/100

| Category | Weight | Score | Notes |
| --- | ---: | ---: | --- |
| Core deterministic paths and math | 30 | 28 | Four requested paths and named evidence matched expected outcomes. |
| Reliability and persistence | 25 | 24 | Remediation UI and localStorage now agree, and exact state survives reload; one point remains reserved for broader persistence coverage. |
| Interaction and accessibility | 20 | 18 | Drawer focus/Escape, controls, export feedback, and semantic roles worked. |
| Responsive behavior | 15 | 14 | No page overflow at 320/375; filter strip discoverability is weak. |
| Console, tests, and build hygiene | 10 | 10 | Console clean; 411/411 tests passed on the current HEAD, and the production build passed. |

## Harsh-Player Gameplay Score: 64/100

V0.3 internal baseline: `21/100`. V0.4 target: `60/100`.

| Category | Weight | Score | Notes |
| --- | ---: | ---: | --- |
| Decision legibility | 20 | 17 | Named customers, evidence, tools, authority, and cash consequences are traceable. |
| Consequence strength | 20 | 16 | Overage, incident, debt/cash choices, and bad routes materially change results. |
| Player agency | 20 | 12 | Teaching, authority, takeover, and expansion choices exist, but authored review options remain fixed. |
| Pacing and workload | 15 | 7 | Trial review is dense; the 16-case full contract can collapse into two mostly observational batch transitions. |
| Replayability | 15 | 4 | Deterministic case order and stable optimal routes make repeated runs highly solvable. |
| Ending/economy coherence | 10 | 8 | Zero delivery now loses money, retains only 40% of the fee, and receives the natural `试运营亏损` conclusion. |

The score is materially above V0.3's `21` and now clears the `60` target under this harsh-player rubric. This does not erase the residual gameplay weaknesses below, and external players may score it differently; no external validation occurred in this task.

## Residual Weaknesses

- Deterministic replayability: once the profitable route is known, the same sequence reproduces it exactly.
- Fixed authored review options: the player chooses among bounded interpretations rather than composing or negotiating policy.
- Pacing: trial teaching/review is information-heavy, while the expanded contract becomes comparatively automatic.
- Viewport edges: mobile filter overflow preserves layout but hides risk categories from the first scan.
- External evidence: the planned eight-player validation has not been run, so fun, clarity, and market conclusions remain unproven.

## Screenshot Index

1. `01-profitable-welcome-before.png` - desktop welcome
2. `02-profitable-t01-broad-selected.png` - T01 broad teaching
3. `03-profitable-t05-broad-selected.png` - T05 broad teaching
4. `04-profitable-trial-settlement.png` - profitable trial settlement
5. `05-profitable-full-batch-one.png` - full contract batch one
6. `06-profitable-f16-evidence.png` - F16 case evidence
7. `07-profitable-final.png` - preferred-provider final report
8. `08-blank-notebook-review.png` - eight pending cases
9. `09-blank-notebook-remediation.png` - failed blank remediation
10. `10-blank-notebook-final.png` - blank-path final report
11. `11-overage-incident-t07.png` - T07 safety incident
12. `12-overage-incident-remediation.png` - overage/incident settlement
13. `13-overage-incident-final.png` - overage final report
14. `14-remediation-initial-failure.png` - initial failed-trial settlement
15. `15-remediation-before-resubmit-save-failure.png` - save-failure alert in Path 4
16. `16-remediation-passed-settlement.png` - successful reinspection
17. `17-remediation-final-t08-preserved.png` - final with T08 consequence preserved
18. `18-save-failure-independent-repro.png` - independent persistence reproduction
19. `19-mobile-welcome-375x812.png` - mobile welcome
20. `20-mobile-notebook-drawer.png` - mobile notebook drawer
21. `21-mobile-authority-editor.png` - mobile authority editor
22. `22-mobile-review-375x812.png` - mobile review
23. `23-mobile-final-375x812.png` - mobile final
24. `24-mobile-teaching-375x812.png` - mobile teaching
25. `25-blank-path-fixed.png` - fixed blank path with `¥440` recognized fee, `-¥310` profit, and `试运营亏损`
26. `26-remediation-refresh-fixed.png` - remediation T03/T04 state preserved after reload
