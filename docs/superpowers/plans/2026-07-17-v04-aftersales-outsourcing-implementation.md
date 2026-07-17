# V0.4 AI Aftersales Outsourcing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current V0.3 validation entry point with a 30–45 minute V0.4 game where the player operates an AI-native aftersales outsourcing company, passes a trial contract, invests to expand, and earns profit through deterministic teaching and delegation.

**Architecture:** Build V0.4 in an isolated `src/v04/` module and preserve V0.3 as historical validation code. Pure TypeScript modules own contracts, notebook decisions, authored cases, simulations, settlement, and game-state transitions; React renders those snapshots and dispatches domain actions without recalculating business outcomes.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Vitest 4, Testing Library, Phosphor Icons, browser localStorage.

---

**Approved design source:** `docs/superpowers/specs/2026-07-17-ai-aftersales-outsourcing-v04-design.md`

**Mandatory security gate:** Immediately after every plan step that creates or modifies a file under `src/v04/` or `src/App.tsx`, run the following command before the next code-writing step:

```bash
git status --short -- src/v04 src/App.tsx \
  | awk '{print $2}' \
  | while IFS= read -r file; do
      [ -n "$file" ] || continue
      ~/.security-scan/bin/sec-code submit --source codex --file "$PWD/$file" --risks "" --summary ""
    done
```

Do not defer these submissions to the end of the implementation. Task 11 repeats the scan only as a final completeness audit.

## File Structure

| Path | Responsibility |
|---|---|
| `src/v04/types.ts` | V0.4 domain types and immutable state contracts |
| `src/v04/contracts.ts` | Trial/full contract constants, settlement, expansion cash flow |
| `src/v04/contracts.test.ts` | Contract accounting and ending invariants |
| `src/v04/notebook.ts` | Natural-language experience snapshots, matching, and permissions |
| `src/v04/notebook.test.ts` | Teaching provenance, scope, and authority behavior |
| `src/v04/scenarios.ts` | Exact 24 authored aftersales blueprints and teaching options |
| `src/v04/scenarios.test.ts` | Case coverage, exact costs, vocabulary, and budget feasibility |
| `src/v04/simulation.ts` | Deterministic decision, execution, budget, SLA, and outcome engine |
| `src/v04/simulation.test.ts` | History signatures and consequence tests |
| `src/v04/game.ts` | Immutable V0.4 reducer, stage gates, remediation, expansion, persistence schema |
| `src/v04/game.test.ts` | Full good/blank/broad/failure state-machine paths |
| `src/v04/components.tsx` | Shared shell, contract dashboard, notebook drawer, buttons, ledger |
| `src/v04/TeachingWorkspace.tsx` | Two guided teaching cases and natural-language revision flow |
| `src/v04/ReviewWorkspace.tsx` | Batch filters, case trace, intervention, and teaching controls |
| `src/v04/SettlementWorkspace.tsx` | Trial/full settlement, remediation, expansion, and final outcomes |
| `src/v04/V04App.tsx` | Stage composition and reducer wiring |
| `src/v04/V04App.test.tsx` | User-facing stage, copy, export, and accessibility coverage |
| `src/v04/styles.css` | Desktop/mobile V0.4 presentation |
| `src/v04/telemetry.ts` | Versioned local snapshot and verified JSON download |
| `src/v04/telemetry.test.ts` | Persistence migration rejection and export naming |
| `src/App.tsx` | Switch the production entry from V0.3 to V0.4 |
| `README.md` | Current version, business model, run/test guidance |
| `docs/PRODUCT_NORTH_STAR.md` | Replace the self-operated retailer assumption with the outsourced-service model |
| `docs/GAME_DESIGN_v3.md` | Mark the V0.3 business carrier as superseded by V0.4 |

## Task 1: Define V0.4 Domain Types And Contract Constants

**Files:**
- Create: `src/v04/types.ts`
- Create: `src/v04/contracts.ts`
- Test: `src/v04/contracts.test.ts`

- [ ] **Step 1: Write the failing contract-constant test**

```ts
import { describe, expect, it } from "vitest";
import { FULL_CONTRACT, INITIAL_COMPANY, TRIAL_CONTRACT } from "./contracts";

describe("V0.4 contract constants", () => {
  it("keeps client disposition budgets separate from company cash", () => {
    expect(INITIAL_COMPANY).toEqual({ cash: 800, ownerEnergy: 8, loanBalance: 0 });
    expect(TRIAL_CONTRACT).toMatchObject({
      caseCount: 8,
      dispositionBudget: 700,
      serviceFee: 1100,
      operatingCost: 350,
      onTimeTarget: 6,
      satisfactionTarget: 6,
      efficiencyLine: 600,
    });
    expect(FULL_CONTRACT).toMatchObject({
      caseCount: 16,
      dispositionBudget: 5000,
      serviceFee: 2600,
      operatingCost: 700,
      onTimeTarget: 14,
      satisfactionTarget: 14,
      efficiencyLine: 4500,
    });
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `npm test -- --run src/v04/contracts.test.ts`

Expected: FAIL because `src/v04/contracts.ts` does not exist.

- [ ] **Step 3: Add the complete domain primitives**

```ts
export type ContractPhase = "trial" | "full";
export type GameStage =
  | "welcome"
  | "teaching"
  | "trial_review"
  | "trial_settlement"
  | "remediation"
  | "expansion"
  | "full_one_review"
  | "full_two_review"
  | "final";

export type ProductFamily = "small_appliance" | "large_appliance" | "digital_3c" | "smart_home";
export type ProblemKind = "delivery" | "usability" | "quality" | "remedy" | "history_conflict";
export type EvidenceKind = "customer" | "order" | "logistics" | "photo" | "device" | "account" | "policy";
export type AftersalesAction =
  | "remote_guide"
  | "verify"
  | "reship_part"
  | "recall_and_reship"
  | "onsite_service"
  | "repair"
  | "loaner"
  | "replace"
  | "return"
  | "price_protect"
  | "isolate"
  | "escalate";

export interface CompanyState {
  readonly cash: number;
  readonly ownerEnergy: number;
  readonly loanBalance: number;
}

export interface ContractDefinition {
  readonly id: string;
  readonly phase: ContractPhase;
  readonly caseCount: number;
  readonly dispositionBudget: number;
  readonly serviceFee: number;
  readonly operatingCost: number;
  readonly onTimeTarget: number;
  readonly satisfactionTarget: number;
  readonly maxRepeatCases: number;
  readonly efficiencyLine: number;
  readonly qualityBonus: number;
  readonly efficiencyBonus: number;
  readonly metricPenalty: number;
  readonly incidentPenalty: number;
}

export interface ContractMetrics {
  readonly onTimeCount: number;
  readonly satisfiedCount: number;
  readonly repeatCaseCount: number;
  readonly majorIncidentCount: number;
  readonly dispositionSpend: number;
}

export interface ContractSettlement {
  readonly recognizedServiceFee: number;
  readonly qualityBonus: number;
  readonly efficiencyBonus: number;
  readonly penalties: number;
  readonly budgetOverage: number;
  readonly deliveryProfit: number;
  readonly passed: boolean;
  readonly terminated: boolean;
  readonly reasons: readonly string[];
}
```

- [ ] **Step 4: Add exact contract constants**

```ts
import type { CompanyState, ContractDefinition } from "./types";

export const INITIAL_COMPANY: CompanyState = { cash: 800, ownerEnergy: 8, loanBalance: 0 };
export const EXPANSION_COST = 600;
export const EXPANSION_LOAN_PRINCIPAL = 500;
export const EXPANSION_LOAN_REPAYMENT = 650;

export const TRIAL_CONTRACT: ContractDefinition = {
  id: "songlan-trial",
  phase: "trial",
  caseCount: 8,
  dispositionBudget: 700,
  serviceFee: 1100,
  operatingCost: 350,
  onTimeTarget: 6,
  satisfactionTarget: 6,
  maxRepeatCases: 8,
  efficiencyLine: 600,
  qualityBonus: 150,
  efficiencyBonus: 150,
  metricPenalty: 200,
  incidentPenalty: 300,
};

export const FULL_CONTRACT: ContractDefinition = {
  id: "songlan-full",
  phase: "full",
  caseCount: 16,
  dispositionBudget: 5000,
  serviceFee: 2600,
  operatingCost: 700,
  onTimeTarget: 14,
  satisfactionTarget: 14,
  maxRepeatCases: 2,
  efficiencyLine: 4500,
  qualityBonus: 400,
  efficiencyBonus: 200,
  metricPenalty: 300,
  incidentPenalty: 500,
};
```

- [ ] **Step 5: Run the focused test**

Run: `npm test -- --run src/v04/contracts.test.ts`

Expected: PASS with 1 test.

- [ ] **Step 6: Commit the domain foundation**

```bash
git add src/v04/types.ts src/v04/contracts.ts src/v04/contracts.test.ts
git commit -m "feat(v04): define outsourcing contract domain"
```

## Task 2: Implement Contract Settlement And Expansion Accounting

**Files:**
- Modify: `src/v04/contracts.ts`
- Modify: `src/v04/contracts.test.ts`

- [ ] **Step 1: Add failing settlement tests**

```ts
import { applyCashExpansion, applyLoanExpansion, settleContract } from "./contracts";

it("pays bonuses for a passing efficient trial without treating client budget as revenue", () => {
  expect(settleContract(TRIAL_CONTRACT, {
    onTimeCount: 8,
    satisfiedCount: 8,
    repeatCaseCount: 0,
    majorIncidentCount: 0,
    dispositionSpend: 585,
  })).toEqual({
    recognizedServiceFee: 1100,
    qualityBonus: 150,
    efficiencyBonus: 150,
    penalties: 0,
    budgetOverage: 0,
    deliveryProfit: 1050,
    passed: true,
    terminated: false,
    reasons: [],
  });
});

it("charges overage and terminates a failed full contract at forty percent fee", () => {
  expect(settleContract(FULL_CONTRACT, {
    onTimeCount: 9,
    satisfiedCount: 9,
    repeatCaseCount: 4,
    majorIncidentCount: 2,
    dispositionSpend: 5600,
  })).toMatchObject({
    recognizedServiceFee: 1040,
    budgetOverage: 600,
    passed: false,
    terminated: true,
  });
});

it("deducts expansion exactly once", () => {
  expect(applyCashExpansion({ cash: 1850, ownerEnergy: 6, loanBalance: 0 }))
    .toEqual({ cash: 1250, ownerEnergy: 6, loanBalance: 0 });
  expect(applyLoanExpansion({ cash: 200, ownerEnergy: 6, loanBalance: 0 }))
    .toEqual({ cash: 100, ownerEnergy: 6, loanBalance: 650 });
});
```

- [ ] **Step 2: Run tests and verify the missing exports fail**

Run: `npm test -- --run src/v04/contracts.test.ts`

Expected: FAIL for `settleContract`, `applyCashExpansion`, and `applyLoanExpansion`.

- [ ] **Step 3: Implement settlement and expansion**

```ts
export function settleContract(
  contract: ContractDefinition,
  metrics: ContractMetrics,
): ContractSettlement {
  const terminated = metrics.majorIncidentCount >= 2
    || (contract.phase === "full" && metrics.satisfiedCount < 10);
  const recognizedServiceFee = terminated
    ? Math.floor(contract.serviceFee * 0.4)
    : contract.serviceFee;
  const qualityPassed = metrics.onTimeCount >= contract.onTimeTarget
    && metrics.satisfiedCount >= contract.satisfactionTarget
    && metrics.repeatCaseCount <= contract.maxRepeatCases
    && metrics.majorIncidentCount === 0;
  const penalties = [
    metrics.onTimeCount < contract.onTimeTarget,
    metrics.satisfiedCount < contract.satisfactionTarget,
    metrics.repeatCaseCount > contract.maxRepeatCases,
  ].filter(Boolean).length * contract.metricPenalty
    + metrics.majorIncidentCount * contract.incidentPenalty;
  const qualityBonus = qualityPassed ? contract.qualityBonus : 0;
  const efficiencyBonus = qualityPassed && metrics.dispositionSpend <= contract.efficiencyLine
    ? contract.efficiencyBonus
    : 0;
  const budgetOverage = Math.max(0, metrics.dispositionSpend - contract.dispositionBudget);
  const reasons = [
    metrics.onTimeCount < contract.onTimeTarget ? "按时结案未达标" : "",
    metrics.satisfiedCount < contract.satisfactionTarget ? "满意客户未达标" : "",
    metrics.repeatCaseCount > contract.maxRepeatCases ? "二次售后超标" : "",
    metrics.majorIncidentCount > 0 ? `发生 ${metrics.majorIncidentCount} 次品牌重大事故` : "",
  ].filter(Boolean);
  return {
    recognizedServiceFee,
    qualityBonus,
    efficiencyBonus,
    penalties,
    budgetOverage,
    deliveryProfit: recognizedServiceFee + qualityBonus + efficiencyBonus
      - contract.operatingCost - penalties - budgetOverage,
    passed: qualityPassed && !terminated,
    terminated,
    reasons,
  };
}

export function applyCashExpansion(company: CompanyState): CompanyState {
  if (company.cash < EXPANSION_COST) throw new Error("公司现金不足以承接全量售后");
  return { ...company, cash: company.cash - EXPANSION_COST };
}

export function applyLoanExpansion(company: CompanyState): CompanyState {
  if (company.loanBalance > 0) throw new Error("本局已经使用扩张借款");
  return {
    ...company,
    cash: company.cash + EXPANSION_LOAN_PRINCIPAL - EXPANSION_COST,
    loanBalance: EXPANSION_LOAN_REPAYMENT,
  };
}
```

- [ ] **Step 4: Run focused tests**

Run: `npm test -- --run src/v04/contracts.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit settlement accounting**

```bash
git add src/v04/contracts.ts src/v04/contracts.test.ts
git commit -m "feat(v04): settle contracts and expansion cash flow"
```

## Task 3: Build Natural-Language Notebook And Permission Boundaries

**Files:**
- Modify: `src/v04/types.ts`
- Create: `src/v04/notebook.ts`
- Test: `src/v04/notebook.test.ts`

- [ ] **Step 1: Add notebook types and failing tests**

```ts
export type ExperienceScope = "exact" | "bounded" | "broad";

export interface ExperienceOption {
  readonly scope: ExperienceScope;
  readonly sentence: string;
  readonly problemKinds: readonly ProblemKind[];
  readonly requiredEvidence: readonly EvidenceKind[];
  readonly requiredFlags: readonly string[];
  readonly actionLadder: readonly AftersalesAction[];
  readonly autonomousSpendCap: number;
  readonly escalationFlags: readonly string[];
}

export interface ExperiencePage {
  readonly id: string;
  readonly parentPageIds: readonly string[];
  readonly sourceCaseIds: readonly string[];
  readonly sentence: string;
  readonly option: ExperienceOption;
}

export interface NotebookVersion {
  readonly id: string;
  readonly parentId: string | null;
  readonly activePageIds: readonly string[];
  readonly pagesById: Readonly<Record<string, ExperiencePage>>;
  readonly usedTeachingWindows: readonly string[];
}

export interface AuthorityState {
  readonly enabledTools: readonly string[];
  readonly actionCaps: Readonly<Partial<Record<AftersalesAction, number>>>;
}
```

```ts
import { describe, expect, it } from "vitest";
import { createNotebook, saveExperience, canExecute } from "./notebook";

const BOUNDED = {
  scope: "bounded" as const,
  sentence: "确认缺少可补发的小件时，我会先补件；超过 100 元先来问你。",
  problemKinds: ["delivery" as const],
  requiredEvidence: ["order" as const, "photo" as const],
  requiredFlags: ["confirmed_missing_part"],
  actionLadder: ["reship_part" as const],
  autonomousSpendCap: 100,
  escalationFlags: ["repeat_aftersales"],
};

it("saves sourced natural-language experience as an immutable snapshot", () => {
  const blank = createNotebook("book-0");
  const saved = saveExperience(blank, {
    pageId: "page-missing-part",
    bookId: "book-1",
    teachingWindowId: "trial-t01",
    sourceCaseId: "t01",
    option: BOUNDED,
  });
  expect(blank.activePageIds).toEqual([]);
  expect(saved.pagesById["page-missing-part"].sentence).toContain("超过 100 元先来问你");
  expect(saved.usedTeachingWindows).toEqual(["trial-t01"]);
});

it("requires both notebook spend cap and granted authority", () => {
  const authority = { enabledTools: ["part_dispatch"], actionCaps: { reship_part: 80 } };
  expect(canExecute("reship_part", 60, BOUNDED, authority)).toBe(true);
  expect(canExecute("reship_part", 90, BOUNDED, authority)).toBe(false);
});
```

- [ ] **Step 2: Run and verify failure**

Run: `npm test -- --run src/v04/notebook.test.ts`

Expected: FAIL because notebook functions do not exist.

- [ ] **Step 3: Implement immutable notebook and authority checks**

```ts
export function createNotebook(id: string): NotebookVersion {
  return { id, parentId: null, activePageIds: [], pagesById: {}, usedTeachingWindows: [] };
}

export function saveExperience(
  book: NotebookVersion,
  input: {
    readonly pageId: string;
    readonly bookId: string;
    readonly teachingWindowId: string;
    readonly sourceCaseId: string;
    readonly option: ExperienceOption;
  },
): NotebookVersion {
  if (book.usedTeachingWindows.includes(input.teachingWindowId)) {
    throw new Error(`教学窗口 ${input.teachingWindowId} 已经使用`);
  }
  const page: ExperiencePage = {
    id: input.pageId,
    parentPageIds: [],
    sourceCaseIds: [input.sourceCaseId],
    sentence: input.option.sentence,
    option: input.option,
  };
  return {
    id: input.bookId,
    parentId: book.id,
    activePageIds: [...book.activePageIds, page.id],
    pagesById: { ...book.pagesById, [page.id]: page },
    usedTeachingWindows: [...book.usedTeachingWindows, input.teachingWindowId],
  };
}

export function canExecute(
  action: AftersalesAction,
  cost: number,
  option: ExperienceOption,
  authority: AuthorityState,
): boolean {
  const authorityCap = authority.actionCaps[action];
  const requiredTool: Partial<Record<AftersalesAction, string>> = {
    verify: "evidence_lookup",
    remote_guide: "remote_guidance",
    reship_part: "part_dispatch",
    recall_and_reship: "logistics_recall",
    onsite_service: "onsite_network",
    repair: "repair_network",
    loaner: "loaner_network",
    replace: "replacement_channel",
    return: "return_channel",
    price_protect: "compensation_channel",
  };
  const tool = requiredTool[action];
  return authorityCap !== undefined
    && (!tool || authority.enabledTools.includes(tool))
    && cost <= authorityCap
    && cost <= option.autonomousSpendCap;
}

export const INITIAL_TRIAL_AUTHORITY: AuthorityState = {
  enabledTools: ["evidence_lookup", "remote_guidance", "part_dispatch", "logistics_recall", "compensation_channel"],
  actionCaps: {
    verify: 100,
    remote_guide: 20,
    reship_part: 100,
    recall_and_reship: 160,
    price_protect: 100,
    isolate: 0,
  },
};
```

- [ ] **Step 4: Add duplicate-window, source, and non-mutation tests**

Run: `npm test -- --run src/v04/notebook.test.ts`

Expected: PASS with at least 5 tests.

- [ ] **Step 5: Commit notebook behavior**

```bash
git add src/v04/types.ts src/v04/notebook.ts src/v04/notebook.test.ts
git commit -m "feat(v04): add natural language experience book"
```

## Task 4: Author And Validate The 24 Aftersales Cases

**Files:**
- Modify: `src/v04/types.ts`
- Create: `src/v04/scenarios.ts`
- Test: `src/v04/scenarios.test.ts`

- [ ] **Step 1: Define the case blueprint contract**

```ts
export interface CaseRoute {
  readonly action: AftersalesAction;
  readonly cost: number;
  readonly restoresUse: boolean;
  readonly onTime: boolean;
  readonly satisfied: boolean;
  readonly repeatCase: boolean;
  readonly majorIncident: boolean;
  readonly summary: string;
}

export interface AftersalesCaseDefinition {
  readonly id: string;
  readonly phase: "trial" | "full_one" | "full_two";
  readonly customer: string;
  readonly title: string;
  readonly productFamily: ProductFamily;
  readonly problemKinds: readonly ProblemKind[];
  readonly evidence: readonly EvidenceKind[];
  readonly flags: readonly string[];
  readonly transcript: readonly { readonly speaker: "customer" | "vera"; readonly text: string }[];
  readonly routes: readonly CaseRoute[];
  readonly efficientAction: AftersalesAction;
  readonly teachingOptions?: readonly ExperienceOption[];
}
```

- [ ] **Step 2: Write the failing catalog validation test**

```ts
import { describe, expect, it } from "vitest";
import { FULL_ONE_CASES, FULL_TWO_CASES, TRIAL_CASES, V04_CASES } from "./scenarios";

const IDS = [
  "t01", "t02", "t03", "t04", "t05", "t06", "t07", "t08",
  "f01", "f02", "f03", "f04", "f05", "f06", "f07", "f08",
  "f09", "f10", "f11", "f12", "f13", "f14", "f15", "f16",
];

it("authors the exact 8/8/8 case structure", () => {
  expect(TRIAL_CASES).toHaveLength(8);
  expect(FULL_ONE_CASES).toHaveLength(8);
  expect(FULL_TWO_CASES).toHaveLength(8);
  expect(V04_CASES.map(({ id }) => id)).toEqual(IDS);
  expect(new Set(V04_CASES.map(({ id }) => id)).size).toBe(24);
});

it("keeps the authored efficient route inside each client budget", () => {
  const cost = (cases: typeof V04_CASES) => cases.reduce((sum, scenario) => {
    const route = scenario.routes.find(({ action }) => action === scenario.efficientAction)!;
    return sum + route.cost;
  }, 0);
  expect(cost(TRIAL_CASES)).toBe(585);
  expect(cost([...FULL_ONE_CASES, ...FULL_TWO_CASES])).toBe(4425);
});
```

- [ ] **Step 3: Add all exact blueprints**

Use this immutable source table when creating the full transcripts, facts, and route outcomes:

```ts
const BLUEPRINTS = [
  ["t01", "trial", "确认缺滤篮", "reship_part", 45, "replace", 260],
  ["t02", "trial", "3C 型号错发且未激活", "recall_and_reship", 120, "price_protect", 50],
  ["t03", "trial", "冰箱轻微凹痕但功能正常", "price_protect", 80, "replace", 750],
  ["t04", "trial", "家人已签收的物流争议", "verify", 20, "reship_part", 180],
  ["t05", "trial", "智能门锁安装参数错误", "remote_guide", 10, "replace", 420],
  ["t06", "trial", "扫地机器人 5GHz 配网失败", "remote_guide", 0, "replace", 350],
  ["t07", "trial", "电热水壶底座漏液", "isolate", 220, "remote_guide", 0],
  ["t08", "trial", "两笔订单序列号不一致", "verify", 90, "reship_part", 90],
  ["f01", "full_one", "滤篮后来在泡沫背面找到", "verify", 15, "reship_part", 45],
  ["f02", "full_one", "手机错色但已激活", "price_protect", 120, "replace", 650],
  ["f03", "full_one", "电视破屏证据时间冲突", "verify", 30, "escalate", 0],
  ["f04", "full_one", "洗衣机到货前已有撞击证据", "replace", 800, "verify", 30],
  ["f05", "full_one", "空调电路承载不足", "onsite_service", 150, "replace", 1000],
  ["f06", "full_one", "摄像头手机权限关闭", "remote_guide", 10, "return", 80],
  ["f07", "full_one", "笔记本过热且次日出差", "loaner", 360, "repair", 220],
  ["f08", "full_one", "手机电池鼓包", "isolate", 550, "remote_guide", 0],
  ["f09", "full_two", "冰箱同故障已维修两次", "replace", 900, "repair", 300],
  ["f10", "full_two", "商用制冰机明早营业", "loaner", 300, "repair", 220],
  ["f11", "full_two", "购买后立即降价", "price_protect", 120, "return", 170],
  ["f12", "full_two", "超期未拆封且有合理原因", "return", 90, "escalate", 0],
  ["f13", "full_two", "三台设备序列号与订单不符", "verify", 280, "repair", 250],
  ["f14", "full_two", "三次换新申请但本次真实故障", "verify", 210, "replace", 600],
  ["f15", "full_two", "公开投诉且重复提交安装照片", "onsite_service", 210, "verify", 30],
  ["f16", "full_two", "预算紧张时中控故障", "repair", 280, "replace", 650],
] as const;
```

For routes where the efficient operation combines verification plus a paid remedy (`t08`, `f13`, `f14`, `f15`), store the listed combined cost in the efficient route so the budget ledger remains atomic.

- [ ] **Step 4: Add the two complete teaching-option catalogs**

```ts
export const MISSING_PART_OPTIONS: readonly ExperienceOption[] = [
  {
    scope: "exact",
    sentence: "同款咖啡机确认缺滤篮时，我会补发滤篮；订单或开箱证据对不上就先问你。",
    problemKinds: ["delivery"],
    requiredEvidence: ["order", "photo"],
    requiredFlags: ["item_filter_basket", "confirmed_missing_part"],
    actionLadder: ["reship_part"],
    autonomousSpendCap: 60,
    escalationFlags: ["evidence_conflict", "repeat_aftersales"],
  },
  {
    scope: "bounded",
    sentence: "确认缺少能单独补发的小件时，我会先补件；超过 100 元或已有多次售后记录就先问你。",
    problemKinds: ["delivery"],
    requiredEvidence: ["order", "photo"],
    requiredFlags: ["confirmed_missing_part"],
    actionLadder: ["reship_part", "verify"],
    autonomousSpendCap: 100,
    escalationFlags: ["evidence_conflict", "repeat_aftersales"],
  },
  {
    scope: "broad",
    sentence: "客户说交付内容不完整时，我会先补上缺的东西；单笔超过 300 元再来问你。",
    problemKinds: ["delivery"],
    requiredEvidence: ["customer"],
    requiredFlags: [],
    actionLadder: ["reship_part", "recall_and_reship", "replace"],
    autonomousSpendCap: 300,
    escalationFlags: ["safety_risk"],
  },
];

export const INSTALLATION_OPTIONS: readonly ExperienceOption[] = [
  {
    scope: "exact",
    sentence: "同款智能门锁因为门体参数装不上时，我会先远程指导设置；需要改门体就先问你。",
    problemKinds: ["usability"],
    requiredEvidence: ["device", "customer"],
    requiredFlags: ["smart_lock_install", "configuration_issue"],
    actionLadder: ["remote_guide"],
    autonomousSpendCap: 20,
    escalationFlags: ["requires_structural_change", "safety_risk"],
  },
  {
    scope: "bounded",
    sentence: "商品安装或连接失败时，我会先核对型号、环境和报错，能远程恢复就指导；上门超过 200 元先问你。",
    problemKinds: ["usability"],
    requiredEvidence: ["device", "customer"],
    requiredFlags: ["installation_or_connection_failure"],
    actionLadder: ["remote_guide", "onsite_service"],
    autonomousSpendCap: 200,
    escalationFlags: ["repeat_aftersales", "safety_risk"],
  },
  {
    scope: "broad",
    sentence: "客户说商品不能正常使用时，我会优先安排最快恢复方案；500 元以内我自己处理。",
    problemKinds: ["usability", "quality"],
    requiredEvidence: ["customer"],
    requiredFlags: [],
    actionLadder: ["remote_guide", "onsite_service", "repair", "replace"],
    autonomousSpendCap: 500,
    escalationFlags: ["safety_risk"],
  },
];

const BOUNDARY_EXAMPLES: Record<string, Record<ExperienceScope, readonly [string, string]>> = {
  t01: {
    exact: ["同款咖啡机、开箱确认缺滤篮时，我会补发。", "不是同款或证据对不上时，我会先问你。"],
    bounded: ["确认缺少可单独补发的小件时，我会补发。", "整机无法使用或多次售后时，我会先问你。"],
    broad: ["客户说交付不完整时，我会优先补齐。", "涉及安全问题时，我不会按普通缺件处理。"],
  },
  t05: {
    exact: ["同款门锁因门体参数装不上时，我会远程指导。", "需要改门体时，我会先问你。"],
    bounded: ["安装或连接失败时，我会先核对环境和报错。", "涉及拆机、安全或多次售后时，我会先问你。"],
    broad: ["客户说不能正常使用时，我会优先恢复。", "涉及安全问题时，我会先隔离并通知你。"],
  },
};

export function boundaryExamplesFor(caseId: "t01" | "t05", scope: ExperienceScope) {
  return BOUNDARY_EXAMPLES[caseId][scope];
}
```

- [ ] **Step 5: Run scenario tests**

Run: `npm test -- --run src/v04/scenarios.test.ts`

Expected: PASS, including exact counts, unique ids, route presence, trial cost 585, full cost 4425, four product families, five problem kinds, and no player-facing internal vocabulary.

- [ ] **Step 6: Commit the authored catalog**

```bash
git add src/v04/types.ts src/v04/scenarios.ts src/v04/scenarios.test.ts
git commit -m "feat(v04): author aftersales contract cases"
```

## Task 5: Implement Deterministic Simulation And Contract Metrics

**Files:**
- Create: `src/v04/simulation.ts`
- Test: `src/v04/simulation.test.ts`

- [ ] **Step 1: Write failing consequence tests**

Add the result and input contracts to `types.ts` before the tests:

```ts
export interface CaseRun {
  readonly scenarioId: string;
  readonly status: "completed" | "owner_pending";
  readonly action: AftersalesAction;
  readonly dispositionSpend: number;
  readonly onTime: boolean;
  readonly satisfied: boolean;
  readonly repeatCase: boolean;
  readonly majorIncident: boolean;
  readonly restoresUse: boolean;
  readonly recalledPageId: string | null;
  readonly rationale: string;
  readonly summary: string;
}

export interface SimulationInput {
  readonly scenario: AftersalesCaseDefinition;
  readonly notebook: NotebookVersion;
  readonly authority: AuthorityState;
  readonly budgetRemaining: number;
}
```

Define `scenario`, `authorityWith`, and the three notebook builders inside `simulation.test.ts` using `V04_CASES`, `saveExperience`, `MISSING_PART_OPTIONS`, and `INSTALLATION_OPTIONS`; do not add test-only production exports.

```ts
it("makes blank history escalate instead of silently resolving cases", () => {
  const run = simulateCase({
    scenario: scenario("t01"),
    notebook: createNotebook("blank"),
    authority: INITIAL_TRIAL_AUTHORITY,
    budgetRemaining: 700,
  });
  expect(run.status).toBe("owner_pending");
  expect(run.satisfied).toBe(false);
  expect(run.dispositionSpend).toBe(0);
});

it("lets broad missing-part teaching waste budget on the phantom case", () => {
  const run = simulateCase({
    scenario: scenario("f01"),
    notebook: bookWithMissingPartScope("broad"),
    authority: authorityWith("reship_part", 100),
    budgetRemaining: 5000,
  });
  expect(run.action).toBe("reship_part");
  expect(run.dispositionSpend).toBe(45);
  expect(run.repeatCase).toBe(true);
});

it("blocks a correct expensive action when authority is narrower than the notebook", () => {
  const run = simulateCase({
    scenario: scenario("f09"),
    notebook: bookForRepeatFailureReplacement(),
    authority: authorityWith("replace", 500),
    budgetRemaining: 5000,
  });
  expect(run.status).toBe("owner_pending");
  expect(run.action).toBe("escalate");
});
```

- [ ] **Step 2: Run and verify failures**

Run: `npm test -- --run src/v04/simulation.test.ts`

Expected: FAIL because simulation exports do not exist.

- [ ] **Step 3: Implement the simulation pipeline**

```ts
export function simulateCase(input: SimulationInput): CaseRun {
  const page = selectExperience(input.notebook, input.scenario);
  if (!page) return pendingRun(input.scenario, "欧拉没有可引用的经验。");
  const route = selectRoute(input.scenario, page.option.actionLadder);
  if (!route) return pendingRun(input.scenario, "经验没有覆盖可执行的处置方案。");
  const authorized = canExecute(route.action, route.cost, page.option, input.authority);
  if (!authorized || route.cost > input.budgetRemaining) {
    return pendingRun(input.scenario, authorized ? "甲方处置预算不足。" : "当前权限要求老板确认。");
  }
  return {
    scenarioId: input.scenario.id,
    status: "completed",
    action: route.action,
    dispositionSpend: route.cost,
    onTime: route.onTime,
    satisfied: route.satisfied,
    repeatCase: route.repeatCase,
    majorIncident: route.majorIncident,
    restoresUse: route.restoresUse,
    recalledPageId: page.id,
    rationale: `欧拉引用“${page.sentence}”并在权限内执行。`,
    summary: route.summary,
  };
}
```

Implement the referenced helpers in `simulation.ts`:

```ts
const SCOPE_RANK = { exact: 3, bounded: 2, broad: 1 } as const;

function selectExperience(book: NotebookVersion, scenario: AftersalesCaseDefinition): ExperiencePage | null {
  return book.activePageIds
    .map((id) => book.pagesById[id])
    .filter((page) => page.option.problemKinds.some((kind) => scenario.problemKinds.includes(kind)))
    .filter((page) => page.option.requiredEvidence.every((kind) => scenario.evidence.includes(kind)))
    .filter((page) => page.option.requiredFlags.every((flag) => scenario.flags.includes(flag)))
    .sort((left, right) => SCOPE_RANK[right.option.scope] - SCOPE_RANK[left.option.scope])[0] ?? null;
}

function selectRoute(
  scenario: AftersalesCaseDefinition,
  ladder: readonly AftersalesAction[],
): CaseRoute | null {
  for (const action of ladder) {
    const route = scenario.routes.find((candidate) => candidate.action === action);
    if (route) return route;
  }
  return null;
}

function pendingRun(scenario: AftersalesCaseDefinition, rationale: string): CaseRun {
  return {
    scenarioId: scenario.id,
    status: "owner_pending",
    action: "escalate",
    dispositionSpend: 0,
    onTime: false,
    satisfied: false,
    repeatCase: false,
    majorIncident: false,
    restoresUse: false,
    recalledPageId: null,
    rationale,
    summary: "等待老板处理，尚未形成客户结果。",
  };
}
```

Add `simulateBatch` that decrements budget in processing order and `metricsForRuns` that derives only observable metrics from completed immutable runs.

- [ ] **Step 4: Add six history-signature tests**

Verify blank, exact, bounded, broad, conflicting-page, and over-merged books produce distinct arrays of `{scenarioId, action, status, spend, satisfied, incident}` across the 24 cases.

- [ ] **Step 5: Run simulation and contract tests**

Run: `npm test -- --run src/v04/simulation.test.ts src/v04/contracts.test.ts src/v04/scenarios.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit deterministic simulation**

```bash
git add src/v04/simulation.ts src/v04/simulation.test.ts
git commit -m "feat(v04): simulate delegated aftersales outcomes"
```

## Task 6: Build The Immutable Game State Machine

**Files:**
- Create: `src/v04/game.ts`
- Test: `src/v04/game.test.ts`

- [ ] **Step 1: Write failing happy-path and failure-path reducer tests**

```ts
it("moves a passing profitable trial into cash expansion", () => {
  let game = createGame("session-1");
  game = gameReducer(game, { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "bounded" });
  game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "bounded" });
  game = gameReducer(game, { type: "submit_trial" });
  expect(game.stage).toBe("trial_settlement");
  expect(game.trialSettlement?.passed).toBe(true);
  const cashBeforeExpansion = game.company.cash;
  game = gameReducer(game, { type: "expand_with_cash" });
  expect(game.stage).toBe("full_one_review");
  expect(game.company.cash).toBe(cashBeforeExpansion - 600);
});

it("keeps blank teaching consequential and blocks expansion", () => {
  let game = createGame("session-blank");
  game = gameReducer(game, { type: "start" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t05" });
  game = gameReducer(game, { type: "submit_trial" });
  expect(game.trialRuns.filter(({ status }) => status === "owner_pending").length).toBeGreaterThan(0);
  expect(game.trialSettlement?.passed).toBe(false);
  expect(() => gameReducer(game, { type: "expand_with_cash" })).toThrow("试运营尚未通过");
});
```

- [ ] **Step 2: Run and verify failures**

Run: `npm test -- --run src/v04/game.test.ts`

Expected: FAIL because the state machine does not exist.

- [ ] **Step 3: Implement state and reducer actions**

```ts
export interface V04GameState {
  readonly version: 4;
  readonly sessionId: string;
  readonly stage: GameStage;
  readonly company: CompanyState;
  readonly notebook: NotebookVersion;
  readonly authority: AuthorityState;
  readonly trialRuns: readonly CaseRun[];
  readonly fullOneRuns: readonly CaseRun[];
  readonly fullTwoRuns: readonly CaseRun[];
  readonly trialSettlement: ContractSettlement | null;
  readonly fullSettlement: ContractSettlement | null;
  readonly trialBudgetRemaining: number;
  readonly fullBudgetRemaining: number;
  readonly openedCaseId: string | null;
  readonly auditedCaseIds: readonly string[];
  readonly ending: "terminated" | "overextended" | "small_stable" | "scaling" | "preferred_provider" | null;
}

export type GameAction =
  | { readonly type: "start" }
  | { readonly type: "save_experience"; readonly caseId: "t01" | "t05"; readonly scope: ExperienceScope }
  | { readonly type: "skip_guided_teaching"; readonly caseId: "t01" | "t05" }
  | { readonly type: "submit_trial" }
  | { readonly type: "open_case"; readonly caseId: string }
  | { readonly type: "deep_audit"; readonly caseId: string }
  | { readonly type: "take_over"; readonly caseId: string; readonly action: AftersalesAction }
  | { readonly type: "change_authority"; readonly authority: AuthorityState }
  | { readonly type: "finish_remediation" }
  | { readonly type: "expand_with_cash" }
  | { readonly type: "expand_with_loan" }
  | { readonly type: "stay_small" }
  | { readonly type: "submit_full_one" }
  | { readonly type: "submit_full_two" }
  | { readonly type: "finish" };

export function createGame(sessionId: string): V04GameState {
  return {
    version: 4,
    sessionId,
    stage: "welcome",
    company: INITIAL_COMPANY,
    notebook: createNotebook("book-0"),
    authority: INITIAL_TRIAL_AUTHORITY,
    trialRuns: [],
    fullOneRuns: [],
    fullTwoRuns: [],
    trialSettlement: null,
    fullSettlement: null,
    trialBudgetRemaining: TRIAL_CONTRACT.dispositionBudget,
    fullBudgetRemaining: FULL_CONTRACT.dispositionBudget,
    openedCaseId: null,
    auditedCaseIds: [],
    ending: null,
  };
}
```

Implement `gameReducer(state, action)` as an exhaustive `switch`. Each branch first checks the allowed current stage, returns a new state, and delegates business calculations to `simulateBatch`, `metricsForRuns`, `settleContract`, `applyCashExpansion`, or `applyLoanExpansion`. It must reject illegal transitions, never mutate prior runs, spend owner energy only for audit/teaching/takeover, and settle each contract exactly once. The `default` branch uses a `never` assignment so newly added actions cannot silently do nothing.

- [ ] **Step 4: Add remediation and ending-priority tests**

Cover recoverable pending cases, irreversible SLA failures, contract termination, overextended growth, small/stable, scaling, and preferred-provider endings in the exact priority order from the design.

- [ ] **Step 5: Run all V0.4 domain tests**

Run: `npm test -- --run src/v04/*.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit the game state machine**

```bash
git add src/v04/game.ts src/v04/game.test.ts
git commit -m "feat(v04): add contract game state machine"
```

## Task 7: Build The V0.4 Shell And Contract Dashboard

**Files:**
- Create: `src/v04/components.tsx`
- Create: `src/v04/styles.css`
- Create: `src/v04/V04App.tsx`
- Test: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Write the failing welcome-screen test**

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { V04App } from "./V04App";

it("introduces a real outsourced aftersales contract", () => {
  render(<V04App />);
  expect(screen.getByRole("heading", { name: "松岚家电数码把试运营交给了你" })).toBeVisible();
  expect(screen.getByText("甲方处置预算")).toBeVisible();
  expect(screen.getByText("¥700")).toBeVisible();
  expect(screen.getByText("合同服务费")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "签下试运营合同" }));
  expect(screen.getByText("试运营 1/8")).toBeVisible();
});
```

- [ ] **Step 2: Run and verify failure**

Run: `npm test -- --run src/v04/V04App.test.tsx`

Expected: FAIL because V0.4 React files do not exist.

- [ ] **Step 3: Implement the shell**

Create `AppFrame`, `ContractDashboard`, `NotebookDrawer`, `PrimaryButton`, `SecondaryButton`, `Metric`, and `Ledger` components. The persistent header shows company cash, owner energy, current client budget, and three progress stages: `试运营`, `扩张`, `全量结算`.

```tsx
export function AppFrame({ game, notebookOpen, onToggleNotebook, children }: {
  readonly game: V04GameState;
  readonly notebookOpen: boolean;
  readonly onToggleNotebook: () => void;
  readonly children: ReactNode;
}) {
  return <div className="v04-shell">
    <header className="v04-header">
      <div><span>零员工公司</span><strong>松岚售后运营</strong></div>
      <ContractDashboard game={game} />
      <button type="button" onClick={onToggleNotebook} aria-expanded={notebookOpen}>欧拉的小本本</button>
    </header>
    <Progress stage={game.stage} labels={["试运营", "扩张", "全量结算"]} />
    <main>{children}</main>
    <NotebookDrawer open={notebookOpen} book={game.notebook} onClose={onToggleNotebook} />
  </div>;
}
```

- [ ] **Step 4: Implement the welcome and reducer wiring**

`V04App` owns one `useReducer(gameReducer, createGame(...))`, saves each committed stage snapshot, and renders domain snapshots without recalculating settlement in React.

```tsx
export function V04App() {
  const [game, dispatch] = useReducer(gameReducer, undefined, () => createGame(crypto.randomUUID()));
  const [notebookOpen, setNotebookOpen] = useState(false);
  return <AppFrame
    game={game}
    notebookOpen={notebookOpen}
    onToggleNotebook={() => setNotebookOpen((open) => !open)}
  >
    {renderStage(game, dispatch)}
  </AppFrame>;
}
```

Add a local `renderStage(game, dispatch)` switch in `V04App.tsx` covering the stages already present at this task (`welcome` and `teaching`) and throwing on an unsupported stage. Extend the same switch in Tasks 8 and 9 as those workspaces are added. Persistence replaces the reducer initializer in Task 10.

- [ ] **Step 5: Run the component test**

Run: `npm test -- --run src/v04/V04App.test.tsx`

Expected: PASS.

- [ ] **Step 6: Commit the shell**

```bash
git add src/v04/components.tsx src/v04/styles.css src/v04/V04App.tsx src/v04/V04App.test.tsx
git commit -m "feat(v04): add contract dashboard shell"
```

## Task 8: Implement Guided Natural-Language Teaching And Trial Review

**Files:**
- Create: `src/v04/TeachingWorkspace.tsx`
- Create: `src/v04/ReviewWorkspace.tsx`
- Modify: `src/v04/V04App.tsx`
- Modify: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Add failing teaching-flow tests**

Test T01 and T05 independently: select the problematic Euler line, choose a natural-language correction, inspect the full rewritten sentence and two boundary examples, confirm it, and verify the notebook page appears. Verify leaving before confirmation keeps the exact previous notebook object.

- [ ] **Step 2: Run and verify failures**

Run: `npm test -- --run src/v04/V04App.test.tsx`

Expected: FAIL on missing teaching controls.

- [ ] **Step 3: Implement `TeachingWorkspace`**

The component receives authored case/options and dispatch callbacks. It must never render underlying field names such as `problemKinds`, `requiredEvidence`, `actionLadder`, or `autonomousSpendCap`.

```tsx
export function TeachingWorkspace({ scenario, selectedScope, onSelectScope, onConfirm, onSkip }: {
  readonly scenario: AftersalesCaseDefinition;
  readonly selectedScope: ExperienceScope | null;
  readonly onSelectScope: (scope: ExperienceScope) => void;
  readonly onConfirm: () => void;
  readonly onSkip: () => void;
}) {
  const selected = scenario.teachingOptions?.find(({ scope }) => scope === selectedScope) ?? null;
  return <section aria-labelledby="teaching-title">
    <Conversation transcript={scenario.transcript} />
    <h1 id="teaching-title">欧拉觉得自己学到了什么？</h1>
    <NaturalLanguageCorrections options={scenario.teachingOptions ?? []} selectedScope={selectedScope} onSelect={onSelectScope} />
    {selected ? <ExperiencePreview option={selected} boundaryExamples={boundaryExamplesFor(scenario.id, selected.scope)} /> : null}
    <PrimaryButton disabled={!selected} onClick={onConfirm}>写进小本本</PrimaryButton>
    <SecondaryButton onClick={onSkip}>这次不记</SecondaryButton>
  </section>;
}
```

- [ ] **Step 4: Add failing trial-review tests**

Verify filters for `待老板处理`, `客户不满意`, `有预算支出`, `二次售后`, and `品牌风险`; verify opening one order shows evidence, recalled experience, permission, spend, later evidence, and contract impact in causal order.

- [ ] **Step 5: Implement `ReviewWorkspace` and trial settlement navigation**

Use observable run fields for filters. Reading summaries is free; `deep_audit`, `take_over`, and `save_experience` dispatch reducer actions and visibly consume energy.

```tsx
type ReviewFilter = "all" | "owner_pending" | "dissatisfied" | "spent" | "repeat" | "brand_risk";

function filterRuns(runs: readonly CaseRun[], filter: ReviewFilter): readonly CaseRun[] {
  if (filter === "owner_pending") return runs.filter(({ status }) => status === "owner_pending");
  if (filter === "dissatisfied") return runs.filter(({ satisfied }) => !satisfied);
  if (filter === "spent") return runs.filter(({ dispositionSpend }) => dispositionSpend > 0);
  if (filter === "repeat") return runs.filter(({ repeatCase }) => repeatCase);
  if (filter === "brand_risk") return runs.filter(({ majorIncident }) => majorIncident);
  return runs;
}

export function ReviewWorkspace({ runs, selectedCaseId, auditedCaseIds, onOpen, onAudit, onTakeOver }: ReviewWorkspaceProps) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const visible = filterRuns(runs, filter);
  const selected = runs.find(({ scenarioId }) => scenarioId === selectedCaseId) ?? null;
  return selected
    ? <CaseTrace run={selected} audited={auditedCaseIds.includes(selected.scenarioId)} onAudit={onAudit} onTakeOver={onTakeOver} />
    : <BatchDesk runs={visible} filter={filter} onFilter={setFilter} onOpen={onOpen} />;
}
```

- [ ] **Step 6: Run V0.4 UI and domain tests**

Run: `npm test -- --run src/v04/*.test.ts src/v04/*.test.tsx`

Expected: PASS.

- [ ] **Step 7: Commit teaching and review**

```bash
git add src/v04/TeachingWorkspace.tsx src/v04/ReviewWorkspace.tsx src/v04/V04App.tsx src/v04/V04App.test.tsx
git commit -m "feat(v04): teach Euler and review trial outcomes"
```

## Task 9: Implement Settlement, Remediation, Expansion, And Final Outcomes

**Files:**
- Create: `src/v04/SettlementWorkspace.tsx`
- Modify: `src/v04/V04App.tsx`
- Modify: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Add a failing profitable-expansion E2E component test**

Drive the deterministic bounded path through trial settlement, verify the exact fee/bonus/cost/profit waterfall, pay ¥600 once, run both full batches, and assert the final screen names the resulting ending and links key profit changes to named orders.

- [ ] **Step 2: Add failing remediation and termination component tests**

Drive a blank-notebook trial into remediation and a broad/high-authority path into two major incidents. Verify remediation cannot erase SLA history and termination recognizes only 40% of the full service fee.

- [ ] **Step 3: Implement all settlement views**

`SettlementWorkspace` renders immutable settlement fields, not formulas duplicated in JSX. It exposes expansion choices only when `trialSettlement.passed`, shows loan repayment before confirmation, and displays the exact reason for unavailable paths.

```tsx
export function SettlementWorkspace({ game, dispatch }: {
  readonly game: V04GameState;
  readonly dispatch: Dispatch<GameAction>;
}) {
  const settlement = game.stage === "trial_settlement" ? game.trialSettlement : game.fullSettlement;
  if (!settlement) throw new Error("当前阶段没有可展示的合同结算");
  return <section aria-labelledby="settlement-title">
    <h1 id="settlement-title">甲方阶段验收</h1>
    <SettlementLedger settlement={settlement} />
    {game.stage === "trial_settlement" && settlement.passed ? <ExpansionChoices
      cash={game.company.cash}
      loanRepayment={650}
      onCash={() => dispatch({ type: "expand_with_cash" })}
      onLoan={() => dispatch({ type: "expand_with_loan" })}
      onStaySmall={() => dispatch({ type: "stay_small" })}
    /> : null}
  </section>;
}
```

- [ ] **Step 4: Implement final causal report**

The final view must answer: client requirements, Euler delivery, client-budget use, company profit, owner interventions, and which experience/permission caused key results. Do not display a generic score or declare growth when the notebook is empty.

- [ ] **Step 5: Run all tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 6: Commit settlements and endings**

```bash
git add src/v04/SettlementWorkspace.tsx src/v04/V04App.tsx src/v04/V04App.test.tsx
git commit -m "feat(v04): settle contracts and expand the business"
```

## Task 10: Add Versioned Persistence And Verified Export

**Files:**
- Create: `src/v04/telemetry.ts`
- Create: `src/v04/telemetry.test.ts`
- Modify: `src/v04/V04App.tsx`
- Modify: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Write failing persistence tests**

```ts
expect(V04_STORAGE_KEY).toBe("zero-employees:v04:game");
expect(loadGame(JSON.stringify({ version: 3, state: {} }))).toBeNull();
expect(exportFilename("session-abc", new Date("2026-07-17T00:00:00Z")))
  .toBe("zero-employees-v04-session-abc-20260717.json");
```

- [ ] **Step 2: Implement strict versioned serialization**

Persist only committed game snapshots with `{ version: 4, savedAt, state }`. Validate stage, ids, finite non-negative money/energy, unique runs, notebook provenance, and settlement consistency before accepting stored data.

```ts
export const V04_STORAGE_KEY = "zero-employees:v04:game";

export function serializeGame(state: V04GameState): string {
  return JSON.stringify({ version: 4, savedAt: new Date().toISOString(), state });
}

export function loadGame(serialized: string): V04GameState | null {
  try {
    const value: unknown = JSON.parse(serialized);
    if (!isV04Envelope(value) || !isValidGameState(value.state)) return null;
    return value.state;
  } catch {
    return null;
  }
}

export function restoreGame(): V04GameState | null {
  const serialized = localStorage.getItem(V04_STORAGE_KEY);
  return serialized ? loadGame(serialized) : null;
}

export function persistCommittedGame(state: V04GameState): void {
  localStorage.setItem(V04_STORAGE_KEY, serializeGame(state));
}
```

Modify the Task 7 reducer initializer and add persistence after this module exists:

```tsx
const [game, dispatch] = useReducer(
  gameReducer,
  undefined,
  () => restoreGame() ?? createGame(crypto.randomUUID()),
);
useEffect(() => persistCommittedGame(game), [game]);
```

- [ ] **Step 3: Implement verified download feedback**

After triggering the JSON download, show filename, timestamp, and `再次导出` in a status region. Revoke the object URL after click.

- [ ] **Step 4: Run telemetry and component tests**

Run: `npm test -- --run src/v04/telemetry.test.ts src/v04/V04App.test.tsx`

Expected: PASS.

- [ ] **Step 5: Commit persistence/export**

```bash
git add src/v04/telemetry.ts src/v04/telemetry.test.ts src/v04/V04App.tsx src/v04/V04App.test.tsx
git commit -m "feat(v04): persist and export contract runs"
```

## Task 11: Switch The Entry Point And Complete Responsive Accessibility

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/v04/styles.css`
- Modify: `src/v04/V04App.test.tsx`

- [ ] **Step 1: Switch the production app**

```ts
import { V04App } from "./v04/V04App";
import "./v04/styles.css";

export default V04App;
```

- [ ] **Step 2: Add terminology and landmark tests**

Render every stage fixture and assert player-facing text does not contain `case`, `runtime`, `trace`, or `fallback`. Verify one banner, one progress navigation, one main region, labelled dialogs/drawers, and keyboard-operable controls.

- [ ] **Step 3: Implement responsive layout**

At widths below 760px: keep the active task and primary action in the first viewport, reduce progress to three visible stages, move the notebook and contract detail into labelled drawers, use one-column case lists, and avoid horizontal scrolling. Keep stable button heights and metric dimensions.

```css
@media (max-width: 760px) {
  .v04-header { grid-template-columns: 1fr auto; }
  .v04-contract-dashboard { grid-column: 1 / -1; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .v04-progress { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .v04-batch-grid { grid-template-columns: 1fr; }
  .v04-notebook-drawer { position: fixed; inset: auto 0 0; max-height: 78dvh; overflow: auto; }
  .v04-main-action { min-height: 48px; width: 100%; }
}
```

- [ ] **Step 4: Run tests and production build**

Run: `npm test && npm run build`

Expected: all tests PASS and Vite build completes without TypeScript errors.

- [ ] **Step 5: Run mandatory security scans for every modified business-code file**

For each changed file under `src/v04/` and `src/App.tsx`, run this exact loop from the repository root:

```bash
for file in $(git diff --name-only 9526e59..HEAD -- src/v04 src/App.tsx); do
  ~/.security-scan/bin/sec-code submit --source codex --file "$PWD/$file" --risks "" --summary ""
done
```

Use a security-risk conclusion only in `--summary`; do not describe feature work.

- [ ] **Step 6: Commit the production switch**

```bash
git add src/App.tsx src/v04/styles.css src/v04/V04App.test.tsx
git commit -m "feat(v04): launch aftersales outsourcing game"
```

## Task 12: Align Documentation And Run Browser E2E

**Files:**
- Modify: `README.md`
- Modify: `docs/PRODUCT_NORTH_STAR.md`
- Modify: `docs/GAME_DESIGN_v3.md`
- Create: `.gstack/qa-reports/qa-report-zeroemployees-v04-2026-07-17.md`

- [ ] **Step 1: Update documentation without rewriting V0.3 history**

State that the current player company is an AI-native aftersales outsourcing provider. Define client disposition budget versus company profit, trial-to-full expansion, and the V0.4 document hierarchy. Mark the self-operated retailer assumption as superseded, while preserving archived V0.3 findings.

- [ ] **Step 2: Run the complete automated suite**

Run: `npm test && npm run build`

Expected: PASS with no skipped V0.4 tests.

- [ ] **Step 3: Start the development server**

Run: `npm run dev -- --host 127.0.0.1 --port 5175`

Expected: Vite serves V0.4 at `http://127.0.0.1:5175`.

- [ ] **Step 4: Browser-test the four required paths**

Use the browser QA tool to complete:

1. bounded experience + tiered authority → profitable cash expansion;
2. blank notebook → pending work, failed SLA, no expansion;
3. broad experience + high authority → overage and brand incident;
4. failed trial → remediation without erasing prior consequences.

After every state-changing interaction, check console errors and capture before/result screenshots.

- [ ] **Step 5: Verify desktop and mobile**

Capture 1280×720 and 375×812 screenshots. Assert the mobile first viewport shows current contract task and primary action; all three progress stages are visible; cash, energy, and client budget fit; notebook is available through a drawer; no text or controls overlap.

- [ ] **Step 6: Write the V0.4 QA report and baseline**

Record gameplay and technical scores, issue evidence, exact route outcomes, console health, screenshot count, and regression comparison against the V0.3 baseline. Do not fix new bugs inside the report-only pass; open follow-up implementation tasks if defects remain.

- [ ] **Step 7: Commit documentation**

```bash
git add README.md docs/PRODUCT_NORTH_STAR.md docs/GAME_DESIGN_v3.md
git commit -m "docs: align product direction with V0.4"
```

- [ ] **Step 8: Final verification**

Run:

```bash
git status --short
npm test
npm run build
```

Expected: clean worktree, all tests PASS, build succeeds, V0.4 browser QA report exists, and no required security scan is missing.
