# AI Role Naming And Case Visibility Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Establish 千面 and 衡鉴 as the official names for the customer simulation and post-service quality audit AIs, and document role-filtered case-bible projections that remain invisible to 欧拉.

**Architecture:** Keep existing runtime identifiers unchanged and update only documentation. Treat the immutable case bible as the canonical author source, then define a customer-role projection for 千面, a revealed-runtime projection for 欧拉, and a complete post-service projection for 衡鉴.

**Tech Stack:** Markdown, Git, ripgrep

---

### Task 1: Update the central three-AI contract

**Files:**
- Modify: `docs/V05_AI_CONTEXT_DESIGN.md`
- Modify: `docs/superpowers/specs/2026-07-21-v05-shift-attention-clock-and-ai-design.md`
- Modify: `README.md`

**Step 1: Add official names**

Define 千面（客户模拟 AI）, 欧拉（售后副驾驶）, and 衡鉴（客诉服务质量审计 AI）at first mention. Preserve the existing technical endpoint and trust-domain descriptions.

**Step 2: Add the case projection matrix**

State that the fixed case bible is an author source for 千面 and 衡鉴 but is not readable by 欧拉. Specify that 千面 receives only customer-known facts, goals, boundaries and occurred conversation, while 衡鉴 receives the complete author truth only after service freeze.

**Step 3: Verify the central contract**

Run:

```bash
rg -n "千面|衡鉴|案例圣经|客户角色切片|欧拉.*不可见" README.md docs/V05_AI_CONTEXT_DESIGN.md docs/superpowers/specs/2026-07-21-v05-shift-attention-clock-and-ai-design.md
```

Expected: names and visibility boundaries appear in all three documents.

### Task 2: Update the immutable case-bible terminology

**Files:**
- Modify: `docs/cases/aftersales-v1/README.md`
- Modify: `docs/cases/runtime-mapping.md`
- Modify: `docs/cases/aftersales-v1/C01-*.md` through `C12-*.md`

**Step 1: Define the three projections in the freeze contract**

Document the exact fields available to 千面, 欧拉 and 衡鉴, including that the full case bible is invisible to 欧拉.

**Step 2: Rename customer simulation references**

Change per-case phrases such as “客户模拟 AI 不得” to “千面不得” without changing any case fact, evidence, result or audit rule.

**Step 3: Update runtime mapping boundaries**

Use the names 千面 and 衡鉴 while retaining implementation identifiers and the ban on reverse lookup by stable case ID.

**Step 4: Verify all 12 case files**

Run:

```bash
test "$(rg -l "千面不得" docs/cases/aftersales-v1/C*.md | wc -l | tr -d ' ')" -eq 12
rg -n "欧拉.*(不可见|不得.*案例圣经)|衡鉴.*冻结" docs/cases/aftersales-v1/README.md docs/cases/runtime-mapping.md
```

Expected: all 12 cases use 千面 and the core boundary is explicit.

### Task 3: Verify and integrate

**Files:**
- Verify all modified Markdown files.

**Step 1: Check for stale unnamed trust-domain prose**

Run:

```bash
rg -n "客户模拟 AI|客诉服务质量审计 AI|质量审计 AI" README.md docs/V05_AI_CONTEXT_DESIGN.md docs/cases docs/superpowers/specs/2026-07-21-v05-shift-attention-clock-and-ai-design.md
```

Expected: remaining matches are first-use parenthetical definitions or implementation explanations, not unnamed role references.

**Step 2: Check formatting and repository health**

```bash
git diff --check
npm test
npm run build
```

Expected: all checks pass.

**Step 3: Commit and merge**

```bash
git add README.md docs
git commit -m "docs: name customer and quality audit AIs"
git checkout main
git merge --ff-only codex/ai-role-names
```
