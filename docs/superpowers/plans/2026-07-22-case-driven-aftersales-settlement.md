# Case-Driven Aftersales Settlement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Separate generic daily settlement, reusable case content, consequence stories, and global contract economics while migrating all twelve frozen V1 cases to the complete settlement contract.

**Architecture:** A reusable case template defines every case-owned input. Each concrete case owns its outcome matching, ledger entries, customer result, impact, risk facts, warning, audit basis, and story tags; runtime records own actual shift events; one global economy document owns contract-wide formulas and thresholds. Generic settlement and consequence documents consume those sources without duplicating their values.

**Tech Stack:** Markdown documentation, ripgrep structural checks, Vitest, TypeScript/Vite build.

---

### Task 1: Create the settlement contracts

**Files:**
- Create: `docs/cases/CASE_TEMPLATE.md`
- Create: `docs/cases/aftersales-v1/CASE_SETTLEMENT_DESIGN.md`
- Create: `docs/economy/AFTERSALES_CONTRACT_CONFIG.md`
- Delete: `docs/cases/aftersales-v1/CASE_DESIGN.md`

- [ ] **Step 1: Add the reusable case template**

Define the required headings and field tables for identity, author truth, timing/SLA, player-visible material, evidence, AI projections, result routes, close-of-shift pending state, settlement outcomes, audit rules, and consistency constraints. The settlement outcome contract must explicitly require:

```text
结果 ID | 匹配条件与客户结果 | 等级 | 处置支出 | 退款/赔偿/罚款
影响量 | 返工/复诉/事故 | 风险事实 | 日结预警 | 衡鉴依据与摘要 | 剧情标签
```

- [ ] **Step 2: Replace the mixed case design with a generic settlement design**

Write `CASE_SETTLEMENT_DESIGN.md` so it contains only the deterministic flow, ownership boundaries, aggregation, reveal order, unresolved-case handling, story selection, and configuration-error behavior. It must not contain current case counts, `Cxx` identifiers, case-specific amounts, or a fixed story inventory.

- [ ] **Step 3: Create the global contract economy configuration**

Move contract-wide service-fee rules, profit formula, future contract values, budget/cash thresholds, and contract state transitions into `AFTERSALES_CONTRACT_CONFIG.md`. Give each story-consumable global outcome a stable configuration key so consequence files can reference the key instead of copying a number.

- [ ] **Step 4: Run structural checks**

Run:

```bash
rg -n 'C0[1-9]|C1[0-2]|12 个|十二案|¥|[0-9]+ 元' docs/cases/aftersales-v1/CASE_SETTLEMENT_DESIGN.md
rg -n '^## ' docs/cases/CASE_TEMPLATE.md
```

Expected: the first command returns no matches; the second lists every required template section.

- [ ] **Step 5: Commit the contracts**

```bash
git add docs/cases/CASE_TEMPLATE.md docs/cases/aftersales-v1/CASE_SETTLEMENT_DESIGN.md docs/cases/aftersales-v1/CASE_DESIGN.md docs/economy/AFTERSALES_CONTRACT_CONFIG.md
git commit -m "docs: separate settlement and case contracts"
```

### Task 2: Migrate cases C01 through C06

**Files:**
- Modify: `docs/cases/aftersales-v1/C01-missing-charging-kit.md`
- Modify: `docs/cases/aftersales-v1/C02-buds-old-device-binding.md`
- Modify: `docs/cases/aftersales-v1/C03-buds-firmware-update.md`
- Modify: `docs/cases/aftersales-v1/C04-buds-price-protection.md`
- Modify: `docs/cases/aftersales-v1/C05-missing-item-claim-conflict.md`
- Modify: `docs/cases/aftersales-v1/C06-imei-return-swap.md`

- [ ] **Step 1: Add time/SLA and unresolved-at-close contracts**

For each case, state the case-specific SLA or external deadline already implied by its facts. Add `## 收班未结状态` with the current-world state, player-visible warning, and which already-incurred costs remain in the ledger. Do not convert unresolved work into a success or failure outcome.

- [ ] **Step 2: Expand every settlement row**

Replace the compact result table with one outcome subsection per stable result. Each subsection must provide the exact matching final state, customer result, severity, ledger entries, affected quantity, repeat/appeal/incident facts, risk facts, warning, Hengjian evidence/summary, and story tags.

- [ ] **Step 3: Preserve frozen facts**

Compare each edited case's author truth, evidence IDs, dialogue boundaries, routes, red lines, and consistency constraints against its pre-edit version. Only settlement-owned structure and wording may change.

- [ ] **Step 4: Run case structure checks**

Run:

```bash
for f in docs/cases/aftersales-v1/C0{1..6}-*.md; do
  rg -q '^## 收班未结状态$' "$f" || exit 1
  rg -q '^## 结算接口$' "$f" || exit 1
  rg -q '^### C[0-9]{2}-O[0-9]+ ' "$f" || exit 1
done
```

Expected: exit status 0.

- [ ] **Step 5: Commit the first case batch**

```bash
git add docs/cases/aftersales-v1/C0{1..6}-*.md
git commit -m "docs: migrate first cases to settlement contract"
```

### Task 3: Migrate cases C07 through C12

**Files:**
- Modify: `docs/cases/aftersales-v1/C07-charger-arcing.md`
- Modify: `docs/cases/aftersales-v1/C08-battery-swelling.md`
- Modify: `docs/cases/aftersales-v1/C09-livestream-sample-deadline.md`
- Modify: `docs/cases/aftersales-v1/C10-enterprise-batch-network.md`
- Modify: `docs/cases/aftersales-v1/C11-two-orders-identity-conflict.md`
- Modify: `docs/cases/aftersales-v1/C12-liquid-indicator-batch-corrosion.md`

- [ ] **Step 1: Add time/SLA and unresolved-at-close contracts**

For each case, add the case-specific SLA or external deadline and `## 收班未结状态`. Safety cases must distinguish a controlled unresolved investigation from an actual incident; business-deadline cases must preserve their concrete external deadline; batch cases must preserve the known affected population without inventing additional cases.

- [ ] **Step 2: Expand every settlement row**

Use the same outcome subsection contract as Task 2. Safety, privacy, authorization, business interruption, and consumer-rights facts only exist when the matching final state actually occurs.

- [ ] **Step 3: Preserve frozen facts**

Confirm that no author truth, evidence relationship, customer boundary, route, red line, device identity, batch size, or known impact population changed during migration.

- [ ] **Step 4: Run case structure checks**

Run:

```bash
for f in docs/cases/aftersales-v1/C0{7..9}-*.md docs/cases/aftersales-v1/C1{0..2}-*.md; do
  rg -q '^## 收班未结状态$' "$f" || exit 1
  rg -q '^## 结算接口$' "$f" || exit 1
  rg -q '^### C[0-9]{2}-O[0-9]+ ' "$f" || exit 1
done
```

Expected: exit status 0.

- [ ] **Step 5: Commit the second case batch**

```bash
git add docs/cases/aftersales-v1/C0{7..9}-*.md docs/cases/aftersales-v1/C1{0..2}-*.md
git commit -m "docs: migrate remaining cases to settlement contract"
```

### Task 4: Refactor consequence stories and indexes

**Files:**
- Modify: `docs/cases/aftersales-v1/consequences/README.md`
- Modify: `docs/cases/aftersales-v1/consequences/S01-safety-crisis.md`
- Modify: `docs/cases/aftersales-v1/consequences/S02-brand-contract-nonrenewal.md`
- Modify: `docs/cases/aftersales-v1/consequences/S03-risk-governance-scope-cancelled.md`
- Modify: `docs/cases/aftersales-v1/consequences/S04-consumer-rights-remediation.md`
- Modify: `docs/cases/aftersales-v1/consequences/S05-privacy-incident.md`
- Modify: `docs/cases/aftersales-v1/consequences/S06-budget-collapse.md`
- Modify: `docs/cases/aftersales-v1/consequences/S07-stable-delivery.md`
- Modify: `docs/cases/aftersales-v1/index.md`
- Modify: `docs/cases/aftersales-v1/README.md`

- [ ] **Step 1: Replace case-ID triggers with facts and tags**

Express story triggers using the risk facts and story tags emitted by case results. Counts and combinations may be used, but consequence files must not infer extra affected cases or invent case-owned facts.

- [ ] **Step 2: Remove duplicated amounts**

Delete case-specific costs from consequence files. State that already-realized amounts come from triggering case outcomes; reference stable global economy configuration keys for future contract value and contract-state consequences.

- [ ] **Step 3: Update navigation and ownership text**

Update `README.md` and `index.md` links from `CASE_DESIGN.md` to the template, generic settlement design, consequence rules, and global economy configuration. Keep the V1 case count only in the V1 index and bible description, not in generic settlement rules.

- [ ] **Step 4: Run reference checks**

Run:

```bash
rg -n 'CASE_DESIGN\.md' docs/cases
rg -n 'C[0-9]{2}-O[0-9]+|¥|[0-9][0-9,]* 元' docs/cases/aftersales-v1/consequences
```

Expected: both commands return no matches.

- [ ] **Step 5: Commit consequence and index changes**

```bash
git add docs/cases/aftersales-v1/consequences docs/cases/aftersales-v1/index.md docs/cases/aftersales-v1/README.md
git commit -m "docs: make consequence stories consume case facts"
```

### Task 5: Verify the complete migration

**Files:**
- Verify: `docs/cases/CASE_TEMPLATE.md`
- Verify: `docs/cases/aftersales-v1/`
- Verify: `docs/economy/AFTERSALES_CONTRACT_CONFIG.md`

- [ ] **Step 1: Validate all case documents**

Run:

```bash
test "$(find docs/cases/aftersales-v1 -maxdepth 1 -name 'C[0-9][0-9]-*.md' | wc -l | tr -d ' ')" = "12"
for f in docs/cases/aftersales-v1/C[0-9][0-9]-*.md; do
  rg -q '^## 收班未结状态$' "$f" || exit 1
  rg -q '^## 结算接口$' "$f" || exit 1
  rg -q '^### C[0-9]{2}-O[0-9]+ ' "$f" || exit 1
done
```

Expected: exit status 0.

- [ ] **Step 2: Check links and whitespace**

Run:

```bash
git diff --check main...HEAD
rg -n 'CASE_DESIGN\.md' docs/cases
```

Expected: no whitespace errors and no obsolete case-design references.

- [ ] **Step 3: Run project tests**

Run:

```bash
npm test -- --run
```

Expected: all Vitest files and tests pass.

- [ ] **Step 4: Run the production build**

Run:

```bash
npm run build
```

Expected: TypeScript and Vite production build succeed.

- [ ] **Step 5: Review scope and commit any verification-only corrections**

Run:

```bash
git diff --stat main...HEAD
git status --short
```

Expected: only the planned documentation files differ and the worktree is clean after any final correction commit.
