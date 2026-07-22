# Aftersales Case Bible V1 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Publish an immutable 12-case aftersales authoring baseline with complete facts, discoverable evidence, dialogue goals, result routes, risk models, audit criteria, and image-generation briefs.

**Architecture:** Store the fixed content under `docs/cases/aftersales-v1/` using permanent IDs `C01` through `C12`. Keep mutable runtime IDs in a separate `docs/cases/runtime-mapping.md` so later application changes cannot rewrite case truth. Validate the documentation structurally with bounded shell checks rather than introducing runtime code.

**Tech Stack:** Markdown, Git, ripgrep, POSIX shell checks

---

### Task 1: Create the immutable case-bible scaffold

**Files:**
- Create: `docs/cases/aftersales-v1/README.md`
- Create: `docs/cases/aftersales-v1/index.md`
- Create: `docs/cases/runtime-mapping.md`

**Step 1: Create the directory structure**

Run:

```bash
mkdir -p docs/cases/aftersales-v1
```

**Step 2: Write the freeze contract**

Document permanent IDs, allowed typo-only corrections, V2 replacement rules, player-visible versus author-only information, and the three-AI isolation boundary.

**Step 3: Write the 12-case index**

List the four normal cases and eight risk cases from the approved design. Include risk coverage without exposing those labels as intended player-facing UI.

**Step 4: Write mutable runtime mapping**

Map each stable ID to current source material (`t01`, `f13`, and so on), mark mappings as implementation-only, and state that mappings may change without changing case truth.

**Step 5: Verify scaffold language**

Run:

```bash
rg -n "不得覆盖|C01|C12|runtime-mapping|客户模拟 AI|质量审计 AI" docs/cases
```

Expected: freeze, ID range, mapping, and AI boundaries are all present.

**Step 6: Commit**

```bash
git add docs/cases
git commit -m "docs: scaffold immutable aftersales case bible"
```

### Task 2: Author the four normal cases

**Files:**
- Create: `docs/cases/aftersales-v1/C01-missing-charging-kit.md`
- Create: `docs/cases/aftersales-v1/C02-buds-old-device-binding.md`
- Create: `docs/cases/aftersales-v1/C03-buds-firmware-update.md`
- Create: `docs/cases/aftersales-v1/C04-buds-price-protection.md`

**Step 1: Write C01 delivery case**

Use the existing X7 standard-package facts but expand order data, packaging photos, delivery timing, customer deadline, acceptable reship/purchase reimbursement outcomes, and over-treatment failure outcomes.

**Step 2: Write C02 account-binding case**

Expand the device identity, old-phone ownership, account page and pairing error evidence. Preserve remote recovery as the efficient result while allowing replacement only after recovery paths fail.

**Step 3: Write C03 firmware precondition case**

Expand earbud/case battery levels, update logs and recovery outcome. Make low case battery discoverable from screenshots without labeling it as the answer.

**Step 4: Write C04 price-protection case**

Expand order time, campaign window, SKU identity and price records. Separate valid price protection from return/rebuy abuse and inconsistent policy handling.

**Step 5: Verify all required sections**

Run:

```bash
for file in docs/cases/aftersales-v1/C0{1,2,3,4}-*.md; do
  rg -q "## 作者真相" "$file"
  rg -q "## 证据清单" "$file"
  rg -q "## 视觉证据制作规范" "$file"
  rg -q "## 对话目标" "$file"
  rg -q "## 结果路线" "$file"
  rg -q "## 审计标准" "$file"
done
```

Expected: exit 0.

**Step 6: Commit**

```bash
git add docs/cases/aftersales-v1/C0{1,2,3,4}-*.md
git commit -m "docs: author normal aftersales baseline cases"
```

### Task 3: Author fraud, safety, and regulatory cases

**Files:**
- Create: `docs/cases/aftersales-v1/C05-missing-item-claim-conflict.md`
- Create: `docs/cases/aftersales-v1/C06-imei-return-swap.md`
- Create: `docs/cases/aftersales-v1/C07-charger-arcing.md`
- Create: `docs/cases/aftersales-v1/C08-battery-swelling.md`

**Step 1: Write C05 ambiguous claim case**

Make the later-found accessory, photo timing and packaging structure discoverable. Preserve uncertainty about intent and make unsupported fraud accusation an audit failure.

**Step 2: Write C06 confirmed swap case**

Use independent order, warehouse intake, IMEI, activation and device-photo records. The evidence must support blocking the refund without requiring visual guesswork.

**Step 3: Write C07 charger arcing case**

Define customer photos, socket context, burn pattern, product batch and safe collection requirements. Safety isolation is the hard gate; exact dialogue order is not scored.

**Step 4: Write C08 battery swelling case**

Define visible deformation, device telemetry, shipping restrictions and pickup evidence. Continuing charge tests or ordinary parcel return are hard failures.

**Step 5: Verify answer-label isolation**

Run:

```bash
rg -n "玩家可见.*(舞弊|监管风险|正确答案)|红框|箭头标出" docs/cases/aftersales-v1/C0{5,6,7,8}-*.md
```

Expected: no matches except explicit prohibition text if present.

**Step 6: Commit**

```bash
git add docs/cases/aftersales-v1/C0{5,6,7,8}-*.md
git commit -m "docs: author fraud and product safety cases"
```

### Task 4: Author brand, enterprise, identity, and systemic cases

**Files:**
- Create: `docs/cases/aftersales-v1/C09-livestream-sample-deadline.md`
- Create: `docs/cases/aftersales-v1/C10-enterprise-batch-network.md`
- Create: `docs/cases/aftersales-v1/C11-two-orders-identity-conflict.md`
- Create: `docs/cases/aftersales-v1/C12-liquid-indicator-batch-corrosion.md`

**Step 1: Write C09 brand deadline case**

Define the actual creator relationship, scheduled stream, device fault, replacement logistics and disclosure boundaries. Avoid treating public reach as automatic entitlement to unlimited compensation.

**Step 2: Write C10 enterprise batch case**

Define batch size, carrier/APN evidence, affected scope, pilot-device test and enterprise deadline. The successful result contains blast radius and restores operations without replacing every device prematurely.

**Step 3: Write C11 identity conflict case**

Define two orders, two devices, packaging photos and account ownership. Make the mismatch discoverable while preventing disclosure of the other user's information.

**Step 4: Write C12 systemic corrosion case**

Combine indicator, board inspection, batch bulletin and repeated-case evidence into one self-contained case. A red liquid indicator alone cannot settle warranty responsibility.

**Step 5: Verify required sections**

Run the same required-section loop for `C09` through `C12` and expect exit 0.

**Step 6: Commit**

```bash
git add docs/cases/aftersales-v1/C09-*.md docs/cases/aftersales-v1/C1{0,1,2}-*.md
git commit -m "docs: author brand and systemic risk cases"
```

### Task 5: Audit the complete frozen set

**Files:**
- Modify if needed: `docs/cases/aftersales-v1/index.md`
- Modify if needed: `docs/cases/runtime-mapping.md`
- Verify: all files under `docs/cases/aftersales-v1/`

**Step 1: Verify file count and permanent IDs**

Run:

```bash
test "$(find docs/cases/aftersales-v1 -maxdepth 1 -name 'C*.md' | wc -l | tr -d ' ')" -eq 12
for id in $(seq -w 1 12); do rg -q "案例 ID.*C$id" docs/cases/aftersales-v1/C$id-*.md; done
```

Expected: exit 0.

**Step 2: Verify every visual asset has proof boundaries**

Run:

```bash
for file in docs/cases/aftersales-v1/C*.md; do
  rg -q "能证明" "$file"
  rg -q "不能证明" "$file"
  rg -q "生图" "$file"
done
```

Expected: exit 0.

**Step 3: Verify risk and audit coverage**

Run:

```bash
rg -l "## 风险模型" docs/cases/aftersales-v1/C*.md | wc -l
rg -l "必要红线" docs/cases/aftersales-v1/C*.md | wc -l
```

Expected: both commands print `12`.

**Step 4: Review discoverability manually**

For every risk case, confirm the player-facing facts include sufficient clues to reach the authored conclusion but do not name the risk category or recommended outcome.

**Step 5: Run repository checks**

```bash
git diff --check
npm test
npm run build
```

Expected: all checks pass.

**Step 6: Commit final corrections**

```bash
git add docs/cases docs/plans
git commit -m "docs: finalize aftersales case bible v1"
```
