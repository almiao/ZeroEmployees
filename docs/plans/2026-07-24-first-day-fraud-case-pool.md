# First-Day Fraud Case Pool Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the default first-day shift contain only C05, C06, C13, and C14 while preserving the complete case registry and explicit case routes.

**Architecture:** Keep the complete registry in `src/shared/caseSpec/cases/index.ts`. Select an explicit, validated first-day ID list in `src/v05/content.ts`, then derive shift profiles from that selected pool so cases and profiles cannot drift.

**Tech Stack:** TypeScript, React, Vitest, Testing Library, Vite

---

### Task 1: Select and verify the first-day case pool

**Files:**
- Create: `src/v05/content.test.ts`
- Modify: `src/v05/content.ts`
- Verify: `src/v06/V06App.test.tsx`

**Step 1: Write the failing test**

Add a test that imports `SHIFT_CASES` and `SHIFT_PROFILES` and asserts:

```ts
expect(SHIFT_CASES.map(({ id }) => id)).toEqual(["C05", "C06", "C13", "C14"]);
expect(SHIFT_PROFILES.map(({ caseId }) => caseId)).toEqual(["C05", "C06", "C13", "C14"]);
```

Also assert `createInitialShift()` creates exactly those four ticket IDs so the public factory behavior is covered.

**Step 2: Run the focused test to verify it fails**

Run: `npm test -- src/v05/content.test.ts`

Expected: FAIL because the default arrays currently contain C01-C14.

**Step 3: Write the minimal implementation**

In `src/v05/content.ts`, replace the direct `CASE_SPECS` assignment with an explicit ID list and validated lookup:

```ts
const FIRST_DAY_CASE_IDS = ["C05", "C06", "C13", "C14"] as const;

function requiredCaseSpec(caseId: string): CaseSpec {
  const caseSpec = CASE_SPECS.find(({ id }) => id === caseId);
  if (!caseSpec) throw new Error(`missing first-day case ${caseId}`);
  return caseSpec;
}

export const SHIFT_CASES: readonly CaseSpec[] = FIRST_DAY_CASE_IDS.map(requiredCaseSpec);
```

Keep `SHIFT_PROFILES` derived from `SHIFT_CASES`.

**Step 4: Run focused tests to verify GREEN**

Run: `npm test -- src/v05/content.test.ts src/v05/engine.test.ts src/v06/V06App.test.tsx`

Expected: PASS with zero failures.

**Step 5: Run the full verification suite**

Run: `npm test`

Expected: PASS with zero failures.

Run: `npm run build`

Expected: exit code 0.

**Step 6: Complete the required security scan**

Run:

```bash
~/.security-scan/bin/sec-code submit --source codex --file /Users/dxm/IdeaProjects/github/ZeroEmployees/.worktrees/first-day-fraud-case-pool/src/v05/content.ts --risks "" --summary ""
```

Expected: submission succeeds.

**Step 7: Verify runtime behavior**

Open the default app and confirm only C05, C06, C13, and C14 can enter the first-day queue. Open `/?case=C01` and confirm an excluded first-day case remains directly accessible.

**Step 8: Commit**

```bash
git add src/v05/content.ts src/v05/content.test.ts
git commit -m "feat: limit first day to fraud cases"
```
