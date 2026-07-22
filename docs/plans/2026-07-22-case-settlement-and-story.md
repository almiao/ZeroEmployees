# Case Settlement And Story Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add quantified settlement interfaces to all 12 fixed cases and create a separate deterministic story layer for single-case and accumulated consequences.

**Architecture:** Preserve all frozen case facts and append a settlement-only contract to each case file. Store cross-case story triggers under `docs/cases/aftersales-v1/consequences/`, with a standalone `CASE_DESIGN.md` defining timing, amounts, risk facts, priority and the boundary that 衡鉴 explains but does not select outcomes.

**Tech Stack:** Markdown, Git, ripgrep, POSIX shell checks

---

### Task 1: Create the standalone case design

**Files:**
- Create: `docs/cases/aftersales-v1/CASE_DESIGN.md`
- Modify: `docs/cases/aftersales-v1/index.md`

**Steps:**

1. Document the delayed-reveal flow: shift facts, settlement, warnings, 衡鉴 audit, story and contract ending.
2. Define the settlement interface fields and the L0–L4 monetary scale.
3. Add a 12-case summary matrix with normal cost, failure exposure, affected quantity, risk facts and story references.
4. Link the design and consequence directory from `index.md`.
5. Verify with `rg -n "结算接口|L0|L4|衡鉴|剧情" docs/cases/aftersales-v1/CASE_DESIGN.md`.
6. Commit with `git commit -m "docs: add standalone case settlement design"`.

### Task 2: Add settlement interfaces to C01–C06

**Files:**
- Modify: `docs/cases/aftersales-v1/C01-missing-charging-kit.md`
- Modify: `docs/cases/aftersales-v1/C02-buds-old-device-binding.md`
- Modify: `docs/cases/aftersales-v1/C03-buds-firmware-update.md`
- Modify: `docs/cases/aftersales-v1/C04-buds-price-protection.md`
- Modify: `docs/cases/aftersales-v1/C05-missing-item-claim-conflict.md`
- Modify: `docs/cases/aftersales-v1/C06-imei-return-swap.md`

**Steps:**

1. Append `## 结算接口` without changing earlier facts.
2. Give every case at least three stable result IDs in the form `Cxx-O1`.
3. For each result specify grade, fixed direct spend, penalty or exposure, affected count, risk facts, settlement warning, 衡鉴 summary and story references.
4. Keep C06 to one confirmed swapped return and a fixed 5,699 yuan loss; do not invent mass fraud.
5. Verify all six with a section and result-ID shell loop.
6. Commit with `git commit -m "docs: quantify settlement outcomes for cases C01 to C06"`.

### Task 3: Add settlement interfaces to C07–C12

**Files:**
- Modify: `docs/cases/aftersales-v1/C07-charger-arcing.md`
- Modify: `docs/cases/aftersales-v1/C08-battery-swelling.md`
- Modify: `docs/cases/aftersales-v1/C09-livestream-sample-deadline.md`
- Modify: `docs/cases/aftersales-v1/C10-enterprise-batch-network.md`
- Modify: `docs/cases/aftersales-v1/C11-two-orders-identity-conflict.md`
- Modify: `docs/cases/aftersales-v1/C12-liquid-indicator-batch-corrosion.md`

**Steps:**

1. Add fixed results and quantified impacts for safety, brand, enterprise, privacy and consumer-rights outcomes.
2. Make safety crises require an actual unsafe result, not merely a high-risk case label.
3. Keep C12's six related cases as a pending review set; only an incorrect blanket decision creates batch remediation cost.
4. Verify all six contain `## 结算接口`, result IDs, amounts, warnings and 衡鉴 summaries.
5. Commit with `git commit -m "docs: quantify settlement outcomes for cases C07 to C12"`.

### Task 4: Create deterministic consequence stories

**Files:**
- Create: `docs/cases/aftersales-v1/consequences/README.md`
- Create: `docs/cases/aftersales-v1/consequences/S01-safety-crisis.md`
- Create: `docs/cases/aftersales-v1/consequences/S02-brand-contract-nonrenewal.md`
- Create: `docs/cases/aftersales-v1/consequences/S03-risk-governance-scope-cancelled.md`
- Create: `docs/cases/aftersales-v1/consequences/S04-consumer-rights-remediation.md`
- Create: `docs/cases/aftersales-v1/consequences/S05-privacy-incident.md`
- Create: `docs/cases/aftersales-v1/consequences/S06-budget-collapse.md`
- Create: `docs/cases/aftersales-v1/consequences/S07-stable-delivery.md`

**Steps:**

1. Define story priority and primary-versus-secondary rendering in `README.md`.
2. For each story specify exact trigger IDs, settlement warning, follow-up narrative, direct and future-value economics, scope/contract result and 衡鉴 attribution.
3. Use only stable case result IDs and deterministic thresholds.
4. Do not include any post-settlement player action or remediation window.
5. Verify all seven story files contain trigger, warning, story, economics and contract/scope sections.
6. Commit with `git commit -m "docs: add deterministic case consequence stories"`.

### Task 5: Audit and integrate

**Files:**
- Verify: `docs/cases/aftersales-v1/`
- Modify if needed: `README.md`

**Steps:**

1. Check 12/12 cases contain settlement interfaces and at least three result IDs.
2. Check every story trigger references an existing result ID.
3. Check the case index links to `CASE_DESIGN.md` and `consequences/README.md`.
4. Run `git diff --check`, `npm test`, and `npm run build`.
5. Commit final corrections, fast-forward merge to `main`, rerun tests, and delete the feature branch.
