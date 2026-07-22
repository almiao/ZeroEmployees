# V0.4 Archive And Shared Aftersales Extraction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the complete V0.4 source and tests to `archive/v04/`, extract the V0.5 dependency surface into `src/shared/aftersales/`, and keep archived code out of the default TypeScript build, Vitest run, and V0.5 entry.

**Architecture:** `archive/v04/src/` is a frozen, non-built historical snapshot. `src/shared/aftersales/` owns the read-only aftersales contracts, cases, evidence, manual, operations, verification, chat and workbench code still required by V0.5. V0.5 imports only the shared layer and its own `src/v05` modules; no active source imports `src/v04`.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Phosphor Icons.

---

### Task 1: Preserve the V0.4 snapshot and create the shared module surface

**Files:**
- Move: `src/v04/` to `archive/v04/src/`
- Create: `archive/v04/README.md`
- Create: `archive/README.md`
- Copy to active shared layer: `types.ts`, `manual.ts`, `scenarios.ts`, `caseNarratives.ts`, `caseMaterials.ts`, `CaseEvidenceWorkbench.tsx`, `verification.ts`, `verificationContent.ts`, `orderOperations.ts`, `workspaceAccess.tsx`, `CustomerServiceChat.tsx`, `VerificationWorkbench.tsx`, `styles.css` under `src/shared/aftersales/`

- [x] **Step 1: Move the complete V0.4 directory without editing its internal relative imports.**

```bash
mkdir -p archive/v04
git mv src/v04 archive/v04/src
```

- [x] **Step 2: Copy only the V0.5 dependency closure into `src/shared/aftersales/`.**

```bash
mkdir -p src/shared/aftersales
for file in types.ts manual.ts scenarios.ts caseNarratives.ts caseMaterials.ts CaseEvidenceWorkbench.tsx verification.ts verificationContent.ts orderOperations.ts workspaceAccess.tsx CustomerServiceChat.tsx VerificationWorkbench.tsx styles.css; do
  cp "archive/v04/src/$file" "src/shared/aftersales/$file"
done
```

- [x] **Step 3: Add archive ownership notes.** State that `archive/v04/src` is source/test history only, is not the application entry, and must not receive new product behavior. State that `src/shared/aftersales` is the active V0.5 dependency surface.

- [x] **Step 4: Confirm the archive contains all 40 original V0.4 files and the shared layer contains exactly the 13 extracted files.**

```bash
test "$(find archive/v04/src -type f | wc -l | tr -d ' ')" -eq 40
test "$(find src/shared/aftersales -type f | wc -l | tr -d ' ')" -eq 13
```

### Task 2: Point V0.5 and the application entry at shared aftersales code

**Files:**
- Modify: all `src/v05/*.ts` and `src/v05/*.tsx` imports currently targeting `../v04/`
- Modify: `src/App.tsx`
- Test: `src/App.test.tsx`, `src/v05/*.test.ts`, existing shared dependency tests

- [x] **Step 1: Rewrite V0.5 imports from `../v04/<file>` to `../shared/aftersales/<file>`.** This covers types, manual, scenarios, order operations, verification, verification content, customer chat, workbench and workspace access.

- [x] **Step 2: Change `src/App.tsx` to import `./shared/aftersales/styles.css` and confirm it has no `v04` import.**

- [x] **Step 3: Search active source and fail if any V0.5 or app file still imports `v04`.**

```bash
! rg -n "v04|src/v04" src/v05 src/App.tsx src/shared
```

- [x] **Step 4: Run the V0.5 and application tests before changing test discovery.**

```bash
npx vitest run src/App.test.tsx src/v05
```

### Task 3: Exclude the archive from default build and test discovery

**Files:**
- Modify: `vite.config.ts`
- Verify: `tsconfig.app.json`, `tsconfig.node.json`, `tsconfig.json`

- [x] **Step 1: Keep TypeScript `include: ["src"]` and verify `archive/` is outside the compiler input.**

- [x] **Step 2: Add an explicit Vitest exclusion beside the existing include.**

```ts
test: {
  environment: "node",
  include: ["src/**/*.test.{ts,tsx}"],
  exclude: ["archive/**"],
},
```

- [x] **Step 3: Verify Vite production build no longer resolves archive files and Vitest reports no `archive/v04` test files.**

```bash
npx tsc -b --force
npm test
npm run build
```

### Task 4: Update active and historical documentation

**Files:**
- Modify: `docs/archive/README.md`
- Modify: `docs/archive/V04_FINAL_2026-07-21.md`
- Modify: `docs/superpowers/specs/2026-07-21-v05-shift-attention-clock-and-ai-design.md`
- Modify: `README.md`
- Create: `archive/README.md`

- [x] **Step 1: Replace statements that V0.5 imports `src/v04` with `src/shared/aftersales`.**

- [x] **Step 2: Document that V0.4 is source/test/design history only, not independently runnable, and that its tests are excluded from default Vitest.**

- [x] **Step 3: Document the shared layer as active V0.5 infrastructure with a frozen-copy relationship to the archived snapshot.**

- [x] **Step 4: Search docs for stale active-path claims.**

```bash
rg -n "V0\.5.*src/v04|src/v04.*V0\.5|继续提供.*V0\.5" README.md docs archive
```

### Task 5: Final verification and integration

**Files:**
- Verify all changed files and repository state.

- [x] **Step 1: Check active import isolation and archive boundaries.**

```bash
! rg -n "from [\"'].*v04|src/v04" src
test -d archive/v04/src
test ! -e src/v04
```

- [x] **Step 2: Run the complete test and build commands.**

```bash
npm test
npx tsc -b --force
npm run build
```

- [x] **Step 3: Confirm the V0.5 page still serves from 5175 and the workbench can load after the import migration.**

```bash
curl --fail --silent --show-error -o /dev/null -w 'HTTP %{http_code}\n' http://127.0.0.1:5175/
```

- [x] **Step 4: Commit the migration and merge the feature branch into `main` with `git merge --ff-only`.**
