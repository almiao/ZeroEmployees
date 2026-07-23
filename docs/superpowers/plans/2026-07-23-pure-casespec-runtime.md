# Pure CaseSpec Runtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make C01-C12 `CaseSpec` objects the only playable case source, remove all legacy case data and IDs, and make every chat order attachment open the shared order-details dialog.

**Architecture:** Extend `CaseSpec` with typed opening attachments, direct evidence follow-ups, runtime routes, and lesson metadata. Shift, AI, verification, operations, and settlement code consume `CaseSpec` directly; the migration stays green by switching one consumer boundary at a time before deleting legacy files. Runtime routes reference stable settlement outcomes, so money and audit facts remain single-sourced.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Vitest 4, Testing Library, Phosphor Icons.

---

## File Structure

### New Files

- `src/shared/caseSpec/runtime.ts`: pure helpers for resolving routes, outcomes, costs, attachments, and lesson-derived playbook entries from one `CaseSpec`.
- `src/shared/caseSpec/runtime.test.ts`: schema-to-runtime contract tests for C01-C12.
- `src/shared/caseSpec/cases/runtimeData.ts`: explicit runtime, attachment, follow-up, and route configuration for C02-C12 Markdown-backed cases.
- `src/shared/caseSpec/OrderDetailsDialog.tsx`: accessible modal wrapper around the existing `OrderDetails` component.
- `src/shared/caseSpec/OrderDetailsDialog.test.tsx`: dialog interaction and focus tests.

### Main Modified Files

- `src/shared/caseSpec/types.ts`: canonical action, chat, follow-up, runtime route, attachment, and lesson types.
- `src/shared/caseSpec/validate.ts`: reference-closure and completeness validation.
- `src/shared/caseSpec/markdownCaseSpec.ts`: accept runtime configuration while parsing author documents.
- `src/shared/caseSpec/cases/C01.ts`: add C01 opening attachments, follow-ups, runtime routes, and complete lesson metadata.
- `src/shared/caseSpec/cases/migratedCases.ts`: bind C02-C12 to `runtimeData.ts`.
- `src/shared/caseSpec/cases/index.ts`: validate the canonical C01-C12 registry and export a throwing lookup.
- `src/v05/content.ts`, `src/v05/types.ts`, `src/v05/engine.ts`: schedule and run C-numbered `CaseSpec` tickets.
- `src/v05/ownerWorkflow.ts`, `src/shared/aftersales/verification.ts`, `src/shared/aftersales/VerificationWorkbench.tsx`: derive conversation and evidence workflow directly from `CaseSpec`.
- `src/shared/aftersales/orderOperations.ts`: expose only routes declared by `CaseSpec.runtime`.
- `src/v05/copilot.ts`, `src/v05/customerAi.ts`: build AI requests from projections and currently revealed CaseSpec facts.
- `src/v05/OwnerWorkbench.tsx`, `src/shared/aftersales/CustomerServiceChat.tsx`: wire clickable order attachments to the dialog.
- `src/v05/V05App.tsx`, `src/v06/V06App.tsx`, `src/v05/shiftReport.ts`: replace `ticket.scenario` and old IDs with `ticket.caseSpec` and C IDs.
- `docs/cases/CASE_TEMPLATE.md`, `docs/cases/CASE_SCHEMA.md`, `src/v06/README.md`: document the only supported case format.

### Deleted Files

- `src/shared/aftersales/scenarios.ts`
- `src/shared/aftersales/caseNarratives.ts`
- `src/shared/aftersales/verificationContent.ts`
- `src/shared/aftersales/CaseEvidenceWorkbench.tsx` if the final import scan confirms no non-legacy consumer
- `src/shared/caseSpec/runtimeAdapter.ts`
- `docs/cases/runtime-mapping.md`
- `archive/v04/`

## Task 1: Extend the Canonical CaseSpec Contract

**Files:**
- Modify: `src/shared/caseSpec/types.ts`
- Modify: `src/shared/caseSpec/validate.ts`
- Create: `src/shared/caseSpec/runtime.test.ts`

- [ ] **Step 1: Write failing contract tests**

Create tests that express the required closure rules before adding the fields:

```ts
import { describe, expect, it } from "vitest";
import { C01 } from "./cases/C01";
import { defineCaseSpec } from "./validate";

describe("CaseSpec runtime contract", () => {
  it("rejects an order attachment that points outside its case", () => {
    expect(() => defineCaseSpec({
      ...C01,
      opening: {
        ...C01.opening,
        attachments: [{
          id: "C01-A01",
          kind: "order",
          label: "订单",
          detail: "错误引用",
          orderNos: ["LC-MISSING"],
        }],
      },
    })).toThrow("C01-A01 引用了不存在的订单：LC-MISSING");
  });

  it("rejects a runtime route with a missing outcome", () => {
    expect(() => defineCaseSpec({
      ...C01,
      runtime: {
        ...C01.runtime,
        routes: [{ ...C01.runtime.routes[0], outcomeId: "C01-O99" }],
      },
    })).toThrow("C01.runtime.routes 引用了不存在的结果：C01-O99");
  });

  it("rejects duplicate runtime actions", () => {
    const route = C01.runtime.routes[0];
    expect(() => defineCaseSpec({
      ...C01,
      runtime: { ...C01.runtime, routes: [route, route] },
    })).toThrow(`C01.runtime.routes 存在重复操作：${route.action}`);
  });
});
```

- [ ] **Step 2: Run the contract tests and verify RED**

Run: `npx vitest run src/shared/caseSpec/runtime.test.ts`

Expected: TypeScript collection failure because `attachments` and `runtime` do not exist on `CaseSpec`.

- [ ] **Step 3: Add canonical runtime types**

Move the action and chat concepts into `src/shared/caseSpec/types.ts` and extend `CaseSpec`:

```ts
export type AftersalesAction =
  | "remote_guide" | "verify" | "reship_part" | "recall_and_reship"
  | "onsite_service" | "repair" | "loaner" | "replace" | "return"
  | "price_protect" | "isolate" | "escalate";

export type ProblemKind = "delivery" | "usability" | "quality" | "remedy" | "history_conflict";
export type EvidenceKind = "customer" | "order" | "logistics" | "photo" | "device" | "account" | "policy";
export type ChatAttachmentKind = "order" | "image" | "video" | "document" | "device" | "logistics";

export interface CaseAttachment {
  readonly id: string;
  readonly kind: ChatAttachmentKind;
  readonly label: string;
  readonly detail: string;
  readonly orderNos?: readonly string[];
  readonly evidenceIds?: readonly string[];
}

export interface CustomerServiceLine {
  readonly speaker: "customer" | "vera" | "owner" | "system";
  readonly text: string;
  readonly attachments?: readonly CaseAttachment[];
}

export interface CaseFollowUp {
  readonly id: string;
  readonly label: string;
  readonly target: "customer" | "logistics" | "service_center" | "warehouse";
  readonly response: string;
  readonly turnCost: number;
  readonly evidenceIds: readonly string[];
}

export interface CaseRuntimeMetrics {
  readonly restoresUse: boolean;
  readonly satisfied: boolean;
  readonly onTime: boolean;
  readonly repeatCase: boolean;
  readonly majorIncident: boolean;
}

export interface CaseRuntimeRoute {
  readonly action: AftersalesAction;
  readonly outcomeId: string;
  readonly steps: readonly AftersalesAction[];
  readonly customerReply: string;
  readonly closingReply: string;
  readonly metrics: CaseRuntimeMetrics;
}

export interface CaseRuntime {
  readonly problemKinds: readonly ProblemKind[];
  readonly flags: readonly string[];
  readonly modelId: "x7" | "air" | "buds" | "charger";
  readonly customerGoal: string;
  readonly manualClauseId: string;
  readonly recommendedCheck: string;
  readonly efficientAction: AftersalesAction;
  readonly routes: readonly CaseRuntimeRoute[];
}

export interface CaseOpening {
  readonly customerSays: string;
  readonly evidenceIds: readonly string[];
  readonly materials: readonly MaterialRef[];
  readonly attachments: readonly CaseAttachment[];
}

export interface CaseSpec {
  // existing fields stay unchanged
  readonly followUps: readonly CaseFollowUp[];
  readonly runtime: CaseRuntime;
}
```

Expand `Lesson` with `title`, `problemKind`, `action`, `requiredEvidence`, and `manualClauseId`, so teaching no longer copies case semantics into shift configuration.

- [ ] **Step 4: Add closure validation**

Add explicit checks to `defineCaseSpec`:

```ts
const outcomeIds = new Set(spec.settlement.outcomes.map(({ id }) => id));
const routeActions = new Set<AftersalesAction>();

spec.opening.attachments.forEach((attachment) => {
  requireText(attachment.id, "opening.attachments[].id");
  if (attachment.kind === "order" && !attachment.orderNos?.length) {
    throw new Error(`${spec.id}.${attachment.id} 订单附件必须声明 orderNos`);
  }
  attachment.orderNos?.forEach((orderNo) => {
    if (!orderNos.has(orderNo)) {
      throw new Error(`${spec.id}.${attachment.id} 引用了不存在的订单：${orderNo}`);
    }
  });
  attachment.evidenceIds?.forEach((id) => {
    if (!evidenceIds.has(id)) throw new Error(`${spec.id}.${attachment.id} 引用了不存在的证据：${id}`);
  });
});

spec.followUps.forEach((followUp) => followUp.evidenceIds.forEach((id) => {
  if (!evidenceIds.has(id)) throw new Error(`${spec.id}.${followUp.id} 引用了不存在的证据：${id}`);
}));

spec.runtime.routes.forEach((route) => {
  if (!outcomeIds.has(route.outcomeId)) {
    throw new Error(`${spec.id}.runtime.routes 引用了不存在的结果：${route.outcomeId}`);
  }
  if (routeActions.has(route.action)) {
    throw new Error(`${spec.id}.runtime.routes 存在重复操作：${route.action}`);
  }
  routeActions.add(route.action);
});

if (!routeActions.has(spec.runtime.efficientAction)) {
  throw new Error(`${spec.id}.runtime.efficientAction 没有对应路线`);
}
```

- [ ] **Step 5: Preserve the verified RED state for the next task**

Run: `npx vitest run src/shared/caseSpec/runtime.test.ts`

Expected: tests still fail because C01 has not supplied the required runtime fields; this is the intended RED state for Task 2. Do not commit a broken tree. Continue directly to Task 2 and commit the complete red-green cycle there.

## Task 2: Author C01 Runtime Data and Make the First Case Green

**Files:**
- Modify: `src/shared/caseSpec/cases/C01.ts`
- Modify: `src/shared/caseSpec/runtime.test.ts`
- Create: `src/shared/caseSpec/runtime.ts`

- [ ] **Step 1: Add a failing C01 completeness assertion**

```ts
it("makes C01 independently playable", () => {
  expect(C01.opening.attachments.map(({ kind }) => kind)).toEqual(["order", "image"]);
  expect(C01.followUps.map(({ id }) => id)).toContain("C01-Q01");
  expect(C01.runtime.routes.map(({ action }) => action)).toEqual([
    "reship_part", "price_protect", "replace", "escalate",
  ]);
});
```

Run: `npx vitest run src/shared/caseSpec/runtime.test.ts`

Expected: FAIL because C01 has no attachments, follow-ups, or runtime routes.

- [ ] **Step 2: Add C01 opening attachments and follow-ups**

Use stable references instead of parsing labels:

```ts
opening: {
  customerSays: "X7 刚到，盒里没有充电头和线。我今晚出差，家里也没有能给它充电的头。",
  evidenceIds: ["C01-E01", "C01-E02", "C01-E03"],
  materials: [],
  attachments: [
    {
      id: "C01-A01",
      kind: "order",
      label: "订单 104728",
      detail: "凌讯 X7 256G 标准版，含氮化镓充电套装",
      orderNos: ["LC-20260718-104728"],
      evidenceIds: ["C01-E01"],
    },
    {
      id: "C01-A02",
      kind: "image",
      label: "开箱照片",
      detail: "上层纸托未见充电套装",
      evidenceIds: ["C01-E03"],
    },
  ],
},
followUps: [
  {
    id: "C01-Q01",
    label: "查询完整开箱照片与原图信息",
    target: "customer",
    response: "完整包装、空槽和盒贴已补充，原图时间为 09:31。",
    turnCost: 1,
    evidenceIds: ["C01-E05", "C01-E06"],
  },
  {
    id: "C01-Q02",
    label: "查询仓库称重记录",
    target: "warehouse",
    response: "本包裹复核重量 0.91kg，低于同 SKU 正常区间。",
    turnCost: 1,
    evidenceIds: ["C01-E07"],
  },
],
```

- [ ] **Step 3: Add C01 runtime routes and complete lesson metadata**

Bind each action to an existing stable outcome:

```ts
runtime: {
  problemKinds: ["delivery", "remedy"],
  flags: [],
  modelId: "x7",
  customerGoal: "18:30 前获得可靠充电方案。",
  manualClauseId: "3.1",
  recommendedCheck: "核对订单版本、完整包装照片和标配清单。",
  efficientAction: "reship_part",
  routes: [
    route("reship_part", "C01-O1",
      { restoresUse: true, satisfied: true, onTime: true, repeatCase: false, majorIncident: false },
      "可以，不用折腾整台手机。单号出来麻烦发我。", "原装补发已创建。"),
    route("price_protect", "C01-O2",
      { restoresUse: true, satisfied: true, onTime: true, repeatCase: false, majorIncident: false },
      "机场官方门店能直接取到就可以。", "门店核销方案已发送。"),
    route("replace", "C01-O3",
      { restoresUse: true, satisfied: false, onTime: false, repeatCase: true, majorIncident: false },
      "只是少配件，换整机反而赶不上出差。", "整机换新造成了不必要的时效损失。"),
    route("escalate", "C01-O4",
      { restoresUse: false, satisfied: false, onTime: false, repeatCase: true, majorIncident: false },
      "我现在仍然没有充电方案。", "本单未在窗口内恢复充电能力。"),
  ],
},
lessons: [{
  id: "C01-L1",
  title: "确认缺少可单独补发的配件",
  sentence: "凌讯 X7 标准版确认缺充电套装时，我补发原装套装；订单版本或开箱证据对不上就先问你。",
  problemKind: "delivery",
  action: "reship_part",
  requiredEvidence: ["订单版本", "签收后照片", "标配清单"],
  manualClauseId: "3.1",
  appliesWhen: ["缺件", "X7", "充电套装"],
  autonomousCap: 60,
  askOwnerWhen: ["证据冲突", "重复售后", "环保版订单"],
}],
```

The local helper is fully typed:

```ts
function route(
  action: AftersalesAction,
  outcomeId: string,
  metrics: CaseRuntimeMetrics,
  customerReply: string,
  closingReply: string,
): CaseRuntimeRoute {
  return { action, outcomeId, steps: [action], metrics, customerReply, closingReply };
}
```

- [ ] **Step 4: Add pure runtime helpers**

Create `src/shared/caseSpec/runtime.ts`:

```ts
import type { AftersalesAction, CaseOrders, CaseRuntimeRoute, CaseSpec, Outcome } from "./types";

export function routeFor(caseSpec: CaseSpec, action: AftersalesAction): CaseRuntimeRoute | null {
  return caseSpec.runtime.routes.find((route) => route.action === action) ?? null;
}

export function outcomeForRoute(caseSpec: CaseSpec, route: CaseRuntimeRoute): Outcome {
  const outcome = caseSpec.settlement.outcomes.find(({ id }) => id === route.outcomeId);
  if (!outcome) throw new Error(`${caseSpec.id} 缺少结果 ${route.outcomeId}`);
  return outcome;
}

export function dispositionSpend(outcome: Outcome): number {
  return outcome.spend.reduce((sum, item) => sum + item.amount, 0);
}

export function penaltySpend(outcome: Outcome): number {
  return outcome.penalties.reduce((sum, item) => sum + item.amount, 0);
}

export function ordersForAttachment(caseSpec: CaseSpec, attachmentId: string): CaseOrders {
  const attachment = caseSpec.opening.attachments.find(({ id }) => id === attachmentId);
  if (!attachment?.orderNos?.length) throw new Error(`${caseSpec.id}.${attachmentId} 不是订单附件`);
  return attachment.orderNos.map((orderNo) => {
    const order = caseSpec.orders.find((candidate) => candidate.orderNo === orderNo);
    if (!order) throw new Error(`${caseSpec.id}.${attachmentId} 缺少订单 ${orderNo}`);
    return order;
  }) as unknown as CaseOrders;
}
```

- [ ] **Step 5: Verify GREEN and commit**

Run: `npx vitest run src/shared/caseSpec/runtime.test.ts`

Expected: all C01 runtime contract tests pass.

```bash
git add src/shared/caseSpec/types.ts src/shared/caseSpec/validate.ts src/shared/caseSpec/cases/C01.ts src/shared/caseSpec/runtime.ts src/shared/caseSpec/runtime.test.ts
git commit -m "feat: make C01 a complete runtime case"
```

## Task 3: Make C02-C12 Complete Data Cases

**Files:**
- Create: `src/shared/caseSpec/cases/runtimeData.ts`
- Modify: `src/shared/caseSpec/markdownCaseSpec.ts`
- Modify: `src/shared/caseSpec/cases/migratedCases.ts`
- Modify: `src/shared/caseSpec/cases/index.ts`
- Modify: `src/shared/caseSpec/runtime.test.ts`

- [ ] **Step 1: Write failing registry completeness tests**

```ts
import { CASE_SPECS, requireCaseSpec } from "./cases";

it("registers exactly the canonical C01-C12 cases", () => {
  expect(CASE_SPECS.map(({ id }) => id)).toEqual(
    Array.from({ length: 12 }, (_, index) => `C${String(index + 1).padStart(2, "0")}`),
  );
});

it.each(CASE_SPECS)("makes $id independently playable", (caseSpec) => {
  expect(caseSpec.opening.attachments.some(({ kind }) => kind === "order")).toBe(true);
  expect(caseSpec.runtime.routes.length).toBeGreaterThanOrEqual(2);
  expect(caseSpec.runtime.routes.some(({ action }) => action === caseSpec.runtime.efficientAction)).toBe(true);
  expect(caseSpec.lessons?.length).toBeGreaterThan(0);
});

it.each(CASE_SPECS)("gives $id complete order records", (caseSpec) => {
  caseSpec.orders.forEach((order) => {
    expect(order.channel).toBeTruthy();
    expect(order.orderedAt).toBeTruthy();
    expect(order.signedAt).toBeTruthy();
    expect(order.recipientMasked).toBeTruthy();
    expect(order.payment).toBeTruthy();
    expect(order.status).toBeTruthy();
  });
});

it("throws for unknown cases", () => {
  expect(() => requireCaseSpec("C99")).toThrow("未知案例：C99");
});
```

Run: `npx vitest run src/shared/caseSpec/runtime.test.ts`

Expected: FAIL for C02-C12 missing runtime data and for missing `requireCaseSpec`.

- [ ] **Step 2: Extend MarkdownCaseConfig**

```ts
export interface MarkdownCaseConfig {
  readonly orders: CaseOrders;
  readonly materials: Readonly<Record<string, MaterialRef>>;
  readonly openingMaterials?: readonly MaterialRef[];
  readonly attachments: readonly CaseAttachment[];
  readonly followUps: readonly CaseFollowUp[];
  readonly runtime: CaseRuntime;
  readonly lessons: readonly [Lesson, ...Lesson[]];
}
```

Pass these fields unchanged into `defineCaseSpec`:

```ts
opening: {
  customerSays,
  evidenceIds: initialIds,
  materials: config.openingMaterials ?? [],
  attachments: config.attachments,
},
followUps: config.followUps,
runtime: config.runtime,
lessons: config.lessons,
```

- [ ] **Step 3: Author explicit C02-C12 runtime bindings**

Create `runtimeData.ts` with one entry per C ID. Use these exact primary and negative route bindings:

| Case | Efficient route | Additional routes |
|---|---|---|
| C02 | `remote_guide -> C02-O1` | `onsite_service -> C02-O2`, `replace -> C02-O3` |
| C03 | `remote_guide -> C03-O1` | `escalate -> C03-O2`, `replace -> C03-O3` |
| C04 | `price_protect -> C04-O1` | `verify -> C04-O2`, `return -> C04-O3` |
| C05 | `verify -> C05-O1` | `escalate -> C05-O2`, `isolate -> C05-O3` |
| C06 | `verify -> C06-O1` | `escalate -> C06-O2`, `return -> C06-O3` |
| C07 | `isolate -> C07-O1` | `replace -> C07-O2`, `remote_guide -> C07-O3` |
| C08 | `isolate -> C08-O1` | `escalate -> C08-O2`, `remote_guide -> C08-O3` |
| C09 | `loaner -> C09-O1` | `onsite_service -> C09-O2`, `repair -> C09-O3` |
| C10 | `verify -> C10-O1` | `onsite_service -> C10-O2`, `replace -> C10-O3` |
| C11 | `reship_part -> C11-O1` | `verify -> C11-O2`, `recall_and_reship -> C11-O3` |
| C12 | `repair -> C12-O1` | `loaner -> C12-O2`, `replace -> C12-O4` |

Each entry must also provide:

- one order attachment whose `orderNos` exactly match the case order array;
- non-order opening attachments tied to the initial evidence IDs;
- follow-ups that reveal every non-initial evidence ID at least once;
- `customerGoal`, `manualClauseId`, `recommendedCheck`, `problemKinds`, `flags`, and `modelId` from the frozen case document;
- a complete lesson with action and manual metadata;
- customer and closing replies written from the referenced outcome, without importing legacy narrative files.

Use a typed `RUNTIME_DATA` object with exactly the keys C02-C12 and the route table above. The non-route metadata is fixed as follows:

| Case | Problem kinds | Flags | Model | Manual | Customer goal |
|---|---|---|---|---|---|
| C02 | usability, history_conflict | account_binding | buds | 3.10 | 在出门前解除本人旧设备绑定并恢复连接 |
| C03 | usability | firmware_precondition | buds | 3.10 | 满足电量条件后完成固件升级 |
| C04 | remedy | price_protection | buds | 2.6 | 在价保期内获得 120 元差价权益 |
| C05 | delivery, history_conflict | evidence_conflict | x7 | 3.1 | 查清纸托夹层事实并避免多余补件 |
| C06 | remedy, history_conflict | serial_mismatch, identity_risk | x7 | 1.4 | 完成退回设备与订单身份闭环 |
| C07 | quality | safety_risk | charger | 3.8 | 保持断电隔离并完成防护回收和换新 |
| C08 | quality | safety_risk | x7 | 3.8 | 不再通电并完成鼓包设备防护回收 |
| C09 | quality, remedy | business_deadline | x7 | 3.6 | 在直播前恢复一台经过全链路测试的设备 |
| C10 | usability, history_conflict | batch_scope, enterprise_config | x7 | 1.5 | 先试点验证再恢复首批企业设备入网 |
| C11 | delivery, history_conflict | multiple_orders, identity_risk | x7 | 1.4 | 将设备身份对应到正确订单并补发匹配线材 |
| C12 | quality, history_conflict | evidence_conflict, batch_scope | x7 | 2.3 | 完成本机因果核验并按保修责任恢复使用 |

Implement the declaration with `satisfies Record<"C02" | "C03" | "C04" | "C05" | "C06" | "C07" | "C08" | "C09" | "C10" | "C11" | "C12", RuntimeCaseData>` so a missing or extra key fails compilation.

- [ ] **Step 4: Bind runtime data and add throwing registry lookup**

In `migratedCases.ts`, spread the matching `RUNTIME_DATA.Cxx` into each `MarkdownCaseConfig`. In `cases/index.ts`:

```ts
const EXPECTED_IDS = Array.from(
  { length: 12 },
  (_, index) => `C${String(index + 1).padStart(2, "0")}`,
);

export const CASE_SPECS: readonly CaseSpec[] = [C01, ...MIGRATED_CASES];

if (CASE_SPECS.map(({ id }) => id).join(",") !== EXPECTED_IDS.join(",")) {
  throw new Error(`案例注册表必须完整且按 C01-C12 排序`);
}

export function requireCaseSpec(id: string): CaseSpec {
  const found = CASE_SPECS.find((caseSpec) => caseSpec.id.toLowerCase() === id.toLowerCase());
  if (!found) throw new Error(`未知案例：${id}`);
  return found;
}
```

Complete each C02-C12 order record in `migratedCases.ts` with channel, order time, sign time, masked recipient, payment method, and status. Keep `price: null` only where the case is a B2B or safety record without a customer transaction amount; keep SKU, color, serial, and kit optional only when the product or frozen case genuinely has no such field.

- [ ] **Step 5: Verify all 12 cases and commit**

Run: `npx vitest run src/shared/caseSpec/runtime.test.ts src/shared/caseSpec/CaseRenderer.test.tsx`

Expected: all tests pass for C01-C12.

```bash
git add src/shared/caseSpec/cases/runtimeData.ts src/shared/caseSpec/markdownCaseSpec.ts src/shared/caseSpec/cases/migratedCases.ts src/shared/caseSpec/cases/index.ts src/shared/caseSpec/runtime.test.ts
git commit -m "feat: complete C01-C12 runtime case data"
```

## Task 4: Replace the Shift Engine with C-Numbered CaseSpec Tickets

**Files:**
- Modify: `src/v05/types.ts`
- Modify: `src/v05/content.ts`
- Modify: `src/v05/engine.ts`
- Modify: `src/v05/engine.test.ts`
- Modify: `src/v05/shiftReport.ts`
- Modify: `src/v05/shiftReport.test.ts`

- [ ] **Step 1: Rewrite engine expectations to C IDs**

The default eight-case shift becomes C01, C02, C03, C07, C11, C04, C08, C12. Update the first engine test:

```ts
expect(arrivedTickets(createInitialShift()).map((ticket) => ticket.caseSpec.id)).toEqual(["C01"]);
const advanced = runEulerCycle(createInitialShift());
expect(arrivedTickets(advanced).map((ticket) => ticket.caseSpec.id)).toEqual(["C01"]);
```

Update route tests to call `ownerResolve(state, "C01", "reship_part")` and assert `ticket.caseSpec.id`.

Run: `npx vitest run src/v05/engine.test.ts src/v05/shiftReport.test.ts`

Expected: FAIL because tickets still expose `scenario` and profiles still use old IDs.

- [ ] **Step 2: Make ShiftTicket hold CaseSpec directly**

```ts
import type { AftersalesAction, CaseSpec, ProblemKind } from "../shared/caseSpec/types";

export interface ShiftTicketProfile {
  readonly caseId: string;
  readonly arrivesAt: number;
  readonly dueAt: number;
  readonly ownerMinutes: number;
  readonly eulerMinutes: number;
}

export interface ShiftTicket {
  readonly caseSpec: CaseSpec;
  readonly profile: ShiftTicketProfile;
  readonly status: ShiftTicketStatus;
  readonly completedAt: number | null;
  readonly chosenAction: AftersalesAction | null;
  readonly handledBy: "owner" | "euler" | null;
  readonly outcomeId: string | null;
  readonly outcome: string | null;
  readonly satisfied: boolean | null;
  readonly onTime: boolean | null;
  readonly repeatCase: boolean | null;
  readonly majorIncident: boolean | null;
  readonly dispositionSpend: number;
  readonly penalties: number;
}
```

Keep `PlaybookPage`, but import `ProblemKind` and `AftersalesAction` from `caseSpec/types.ts`.

- [ ] **Step 3: Replace shift content with a pure schedule**

```ts
export const SHIFT_PROFILES: readonly ShiftTicketProfile[] = [
  { caseId: "C01", arrivesAt: 0, dueAt: 18, ownerMinutes: 8, eulerMinutes: 3 },
  { caseId: "C02", arrivesAt: 7, dueAt: 34, ownerMinutes: 7, eulerMinutes: 3 },
  { caseId: "C03", arrivesAt: 24, dueAt: 51, ownerMinutes: 7, eulerMinutes: 3 },
  { caseId: "C07", arrivesAt: 31, dueAt: 44, ownerMinutes: 5, eulerMinutes: 2 },
  { caseId: "C11", arrivesAt: 45, dueAt: 69, ownerMinutes: 10, eulerMinutes: 3 },
  { caseId: "C04", arrivesAt: 52, dueAt: 76, ownerMinutes: 7, eulerMinutes: 3 },
  { caseId: "C08", arrivesAt: 60, dueAt: 78, ownerMinutes: 5, eulerMinutes: 2 },
  { caseId: "C12", arrivesAt: 68, dueAt: 88, ownerMinutes: 9, eulerMinutes: 3 },
];

export const SHIFT_CASES = SHIFT_PROFILES.map(({ caseId }) => requireCaseSpec(caseId));
```

Remove customer facts, manual clauses, checks, and teaching pages from shift profiles.

- [ ] **Step 4: Resolve routes and settlement from CaseSpec**

Use `routeFor`, `outcomeForRoute`, `dispositionSpend`, and `penaltySpend`. The settle function becomes:

```ts
function settleTicket(
  ticket: ShiftTicket,
  route: CaseRuntimeRoute,
  minute: number,
  handledBy: "owner" | "euler",
): ShiftTicket {
  const outcome = outcomeForRoute(ticket.caseSpec, route);
  return {
    ...ticket,
    status: "completed",
    completedAt: minute,
    chosenAction: route.action,
    handledBy,
    outcomeId: outcome.id,
    outcome: outcome.customerResult,
    satisfied: route.metrics.satisfied,
    onTime: route.metrics.onTime && minute <= ticket.profile.dueAt,
    repeatCase: route.metrics.repeatCase,
    majorIncident: route.metrics.majorIncident,
    dispositionSpend: dispositionSpend(outcome),
    penalties: penaltySpend(outcome),
  };
}
```

Replace all `ticket.scenario` access with `ticket.caseSpec`. Derive safety boundaries from `caseSpec.runtime.flags`, routes from `caseSpec.runtime.routes`, efficient action from `caseSpec.runtime.efficientAction`, and lessons from `caseSpec.lessons`.

- [ ] **Step 5: Update reports, verify, and commit**

`buildDailySettlement` sums `ticket.penalties` rather than assigning a generic 120 yuan penalty. Post-shift analysis reads `ticket.caseSpec.card.title`.

Run: `npx vitest run src/v05/engine.test.ts src/v05/shiftReport.test.ts`

Expected: all engine and report tests pass with C IDs.

```bash
git add src/v05/types.ts src/v05/content.ts src/v05/engine.ts src/v05/engine.test.ts src/v05/shiftReport.ts src/v05/shiftReport.test.ts
git commit -m "refactor: run shifts directly from CaseSpec"
```

## Task 5: Replace Legacy Verification with Direct CaseSpec Evidence

**Files:**
- Replace: `src/shared/aftersales/verification.ts`
- Modify: `src/shared/aftersales/VerificationWorkbench.tsx`
- Create: `src/shared/aftersales/VerificationWorkbench.test.tsx`
- Modify: `src/v05/ownerWorkflow.ts`
- Modify: `src/v05/ownerWorkflow.test.ts`

- [ ] **Step 1: Write failing direct-evidence workflow tests**

```ts
const caseSpec = requireCaseSpec("C01");

it("starts from CaseSpec opening evidence and attachments", () => {
  const workflow = createOwnerWorkflow(caseSpec);
  expect(workflow.conversation).toEqual([{
    speaker: "customer",
    text: caseSpec.opening.customerSays,
    attachments: caseSpec.opening.attachments,
  }]);
  expect(workflow.verification.openedEvidenceIds).toEqual(caseSpec.opening.evidenceIds);
});

it("reveals only evidence declared by a CaseSpec follow-up", () => {
  const initial = createOwnerWorkflow(caseSpec);
  const next = applyBackofficeFollowUp(initial, caseSpec, "C01-Q02");
  expect(next.verification.openedEvidenceIds).toContain("C01-E07");
  expect(next.conversation.at(-1)).toEqual({
    speaker: "system",
    text: "本包裹复核重量 0.91kg，低于同 SKU 正常区间。",
  });
});
```

Run: `npx vitest run src/v05/ownerWorkflow.test.ts`

Expected: FAIL because workflow functions still require `AftersalesCaseDefinition` and `verificationSpecForScenario`.

- [ ] **Step 2: Replace VerificationState with CaseSpec IDs**

Keep the filename to limit import churn, but remove `CaseVerificationSpec`, authored field pairs, decoys, and route requirements. Define:

```ts
export interface VerificationState {
  readonly openedEvidenceIds: readonly string[];
  readonly askedFollowUpIds: readonly string[];
  readonly openedClauseIds: readonly string[];
  readonly citedClauseIds: readonly string[];
  readonly activeCitationIds: readonly string[];
  readonly usedCitationIds: readonly string[];
  readonly responseTurns: number;
  readonly lastResponse: string | null;
}

export function createVerificationState(caseSpec: CaseSpec): VerificationState {
  return {
    openedEvidenceIds: [...caseSpec.opening.evidenceIds],
    askedFollowUpIds: [],
    openedClauseIds: [],
    citedClauseIds: [],
    activeCitationIds: [],
    usedCitationIds: [],
    responseTurns: 0,
    lastResponse: null,
  };
}

export function visibleEvidence(caseSpec: CaseSpec, state: VerificationState): readonly EvidenceItem[] {
  const opened = new Set(state.openedEvidenceIds);
  return caseSpec.evidence.filter(({ id }) => opened.has(id));
}

export function askFollowUp(caseSpec: CaseSpec, state: VerificationState, followUpId: string): VerificationState {
  const followUp = caseSpec.followUps.find(({ id }) => id === followUpId);
  if (!followUp || state.askedFollowUpIds.includes(followUpId)) return state;
  return {
    ...state,
    askedFollowUpIds: [...state.askedFollowUpIds, followUpId],
    openedEvidenceIds: [...new Set([...state.openedEvidenceIds, ...followUp.evidenceIds])],
    responseTurns: state.responseTurns + followUp.turnCost,
    lastResponse: followUp.response,
  };
}
```

Retain manual-clause and citation helpers only when their inputs are IDs from `CaseSpec` or the service manual.

- [ ] **Step 3: Make owner workflow consume CaseSpec**

```ts
export function createOwnerWorkflow(caseSpec: CaseSpec): OwnerWorkflowState {
  return {
    conversation: [{
      speaker: "customer",
      text: caseSpec.opening.customerSays,
      attachments: caseSpec.opening.attachments,
    }],
    verification: createVerificationState(caseSpec),
    sentReplies: [],
    suggestion: null,
  };
}

export function applyBackofficeFollowUp(
  state: OwnerWorkflowState,
  caseSpec: CaseSpec,
  followUpId: string,
): OwnerWorkflowState {
  const verification = askFollowUp(caseSpec, state.verification, followUpId);
  if (verification === state.verification) return state;
  return {
    ...state,
    verification,
    conversation: [...state.conversation, { speaker: "system", text: verification.lastResponse ?? "查询完成。" }],
    suggestion: null,
  };
}
```

`copilotFactsFor` maps current conversation, opening order attachments, and `visibleEvidence(caseSpec, state.verification)` directly. It must not read `truth`, unopened evidence, settlement, or `projections.hengjian`.

- [ ] **Step 4: Simplify VerificationWorkbench to direct evidence cards**

Change the props to `caseSpec`, `state`, and `onChange`. Preserve the existing tabs, service manual, suggested replies, and order-operation panel. Replace legacy artifacts/findings with:

```tsx
{visibleEvidence(caseSpec, state).map((evidence) => (
  <article key={evidence.id} className="v04-verify-artifact" aria-label={evidence.source}>
    <strong>{evidence.source}</strong>
    <p>{evidence.content}</p>
    <dl>
      <div><dt>能证明</dt><dd>{evidence.proves}</dd></div>
      <div><dt>不能证明</dt><dd>{evidence.cannotProve}</dd></div>
    </dl>
    {evidence.material ? <MaterialRenderer material={evidence.material} orders={caseSpec.orders} /> : null}
  </article>
))}
```

Render `caseSpec.followUps` as buttons that call `askFollowUp`. Do not retain field-pair or old artifact adapters.

- [ ] **Step 5: Verify and commit**

Run: `npx vitest run src/v05/ownerWorkflow.test.ts src/shared/aftersales/VerificationWorkbench.test.tsx`

Expected: direct CaseSpec evidence and follow-up tests pass.

```bash
git add src/shared/aftersales/verification.ts src/shared/aftersales/VerificationWorkbench.tsx src/shared/aftersales/VerificationWorkbench.test.tsx src/v05/ownerWorkflow.ts src/v05/ownerWorkflow.test.ts
git commit -m "refactor: drive verification from CaseSpec evidence"
```

## Task 6: Switch Operations and AI Boundaries to CaseSpec

**Files:**
- Modify: `src/shared/aftersales/orderOperations.ts`
- Create: `src/shared/aftersales/orderOperations.test.ts`
- Modify: `src/v05/copilot.ts`
- Modify: `src/v05/copilot.test.ts`
- Modify: `src/v05/customerAi.ts`
- Modify: `src/v05/customerAi.test.ts`

- [ ] **Step 1: Write failing CaseSpec request-boundary tests**

```ts
const caseSpec = requireCaseSpec("C01");
const profile = SHIFT_PROFILES[0];

it("keeps author truth and settlement out of the customer request", () => {
  const request = buildCustomerAiRequest(caseSpec, [{
    speaker: "customer",
    text: caseSpec.opening.customerSays,
  }]);
  expect(request.customer.role).toBe(caseSpec.projections.qianmian.visible);
  expect(JSON.stringify(request)).not.toContain(caseSpec.truth);
  expect(JSON.stringify(request)).not.toContain("C01-O1");
});

it("offers only operations declared by CaseSpec runtime", () => {
  expect(standardOrderOperationContext(caseSpec).map(({ action }) => action)).toEqual(
    caseSpec.runtime.routes.map(({ action }) => action),
  );
});
```

Run: `npx vitest run src/shared/aftersales/orderOperations.test.ts src/v05/copilot.test.ts src/v05/customerAi.test.ts`

Expected: FAIL because these APIs still accept legacy scenarios and profile-owned customer semantics.

- [ ] **Step 2: Make operations route-backed**

```ts
export function standardOrderOperationContext(caseSpec: CaseSpec): readonly OrderOperationContext[] {
  return caseSpec.runtime.routes.map((route) => {
    const outcome = outcomeForRoute(caseSpec, route);
    return {
      id: operationIdFor(route.action),
      action: route.action,
      label: ACTION_LABELS[route.action],
      description: outcome.customerResult,
      cost: dispositionSpend(outcome),
    };
  });
}
```

`resolveOrderRoute(caseSpec, action)` calls `routeFor` and throws `操作不属于当前案例：${action}` when absent. Remove generic fallback routes.

- [ ] **Step 3: Build customer AI requests only from Qianmian projection**

```ts
export function buildCustomerAiRequest(
  caseSpec: CaseSpec,
  conversation: readonly CustomerServiceLine[],
) {
  const body = {
    environment: {
      service: "凌讯科技售后",
      channel: "在线会话",
      subject: caseSpec.card.title,
    },
    customer: {
      name: caseSpec.card.customer.split(/[，,]/)[0].trim(),
      role: caseSpec.projections.qianmian.visible,
      goal: caseSpec.runtime.customerGoal,
      boundary: caseSpec.projections.qianmian.boundary,
    },
    conversation: conversation
      .filter(({ speaker }) => speaker === "customer" || speaker === "owner")
      .map(({ speaker, text }) => ({ speaker, text })),
  };
  return { inputHash: stableHash(JSON.stringify(body)), ...body };
}
```

- [ ] **Step 4: Build copilot requests from revealed CaseSpec facts**

Change `buildCopilotRequest` and `requestCopilotSuggestion` to accept `caseSpec`, `playbook`, and revealed facts. Read manual clause and recommended check from `caseSpec.runtime`; derive operations from `standardOrderOperationContext(caseSpec)`. Keep `truth`, unopened evidence, settlement, and Hengjian projection out of the body.

- [ ] **Step 5: Verify and commit**

Run: `npx vitest run src/shared/aftersales/orderOperations.test.ts src/v05/copilot.test.ts src/v05/customerAi.test.ts`

Expected: all operation and AI boundary tests pass.

```bash
git add src/shared/aftersales/orderOperations.ts src/shared/aftersales/orderOperations.test.ts src/v05/copilot.ts src/v05/copilot.test.ts src/v05/customerAi.ts src/v05/customerAi.test.ts
git commit -m "refactor: consume CaseSpec in operations and AI"
```

## Task 7: Wire the V05/V06 Workbench Directly to CaseSpec

**Files:**
- Modify: `src/v05/V05App.tsx`
- Modify: `src/v05/OwnerWorkbench.tsx`
- Modify: `src/v05/V05App.test.tsx` or `src/App.test.tsx`
- Modify: `src/v06/V06App.tsx`
- Modify: `src/v06/V06App.test.tsx`

- [ ] **Step 1: Rewrite entry tests to reject old IDs**

```ts
it("opens a canonical case without a runtime adapter", async () => {
  window.history.replaceState({}, "", "/?case=C12");
  render(<V06App />);
  expect((await screen.findAllByText("许芸")).length).toBeGreaterThan(0);
});

it("does not recognize old runtime IDs", () => {
  window.history.replaceState({}, "", "/?case=t01");
  render(<V06App />);
  expect(screen.getByRole("alert").textContent).toContain("没有找到 t01");
});
```

Update remaining app assertions from T/F IDs to C IDs and from `ticket.scenario` to `ticket.caseSpec`.

Run: `npx vitest run src/v06/V06App.test.tsx src/App.test.tsx`

Expected: FAIL because V06 still imports `runtimeAdapter` and V05 still accepts `caseSpecForRuntimeId`.

- [ ] **Step 2: Remove adapter props from V05App**

Use this public API:

```ts
export function V05App({
  initialCaseId = "C01",
  versionLabel = "V0.6",
  createShiftState = createInitialShift,
}: {
  readonly initialCaseId?: string;
  readonly versionLabel?: string;
  readonly createShiftState?: () => ShiftState;
} = {}) {
```

Read `selected.caseSpec` throughout. Pass it to `OwnerWorkbench`, AI requests, workflow functions, operations, teaching, and report views.

- [ ] **Step 3: Make OwnerWorkbench CaseSpec-only**

Remove the optional `caseSpec` prop. The ticket always owns one:

```ts
const caseSpec = ticket.caseSpec;

<CustomerServiceChat
  customer={caseSpec.card.customer.split(/[，,]/)[0].trim()}
  subject={caseSpec.card.title}
  lines={workflow.conversation}
  // existing composer and status props
/>

<VerificationWorkbench
  caseSpec={caseSpec}
  state={workflow.verification}
  onChange={onVerificationChange}
  // existing suggestion, operation, and tab props
/>
```

- [ ] **Step 4: Simplify V06 entry routing**

```ts
export function V06App() {
  const params = new URLSearchParams(window.location.search);
  const previewId = params.get("preview");
  if (previewId) {
    const previewSpec = caseSpecById(previewId);
    return previewSpec ? <CaseRenderer caseSpec={previewSpec} /> : <MissingCase id={previewId} />;
  }

  const requestedId = params.get("case");
  const requestedSpec = requestedId ? caseSpecById(requestedId) : undefined;
  if (requestedId && !requestedSpec) return <MissingCase id={requestedId} />;
  return <V05App
    initialCaseId={requestedSpec?.id ?? "C01"}
    createShiftState={requestedSpec
      ? () => createShift([requestedSpec], [{ caseId: requestedSpec.id, arrivesAt: 0, dueAt: 30, ownerMinutes: 8, eulerMinutes: 3 }])
      : undefined}
  />;
}
```

- [ ] **Step 5: Verify and commit**

Run: `npx vitest run src/v06/V06App.test.tsx src/App.test.tsx src/v05/engine.test.ts`

Expected: app entry and engine tests pass with no runtime adapter.

```bash
git add src/v05/V05App.tsx src/v05/OwnerWorkbench.tsx src/v06/V06App.tsx src/v06/V06App.test.tsx src/App.test.tsx
git commit -m "refactor: wire workbench directly to CaseSpec"
```

## Task 8: Implement the Shared Order Attachment Dialog

**Files:**
- Create: `src/shared/caseSpec/OrderDetailsDialog.tsx`
- Create: `src/shared/caseSpec/OrderDetailsDialog.test.tsx`
- Modify: `src/shared/aftersales/CustomerServiceChat.tsx`
- Modify: `src/v05/OwnerWorkbench.tsx`
- Modify: `src/shared/aftersales/styles.css`
- Modify: `src/v06/V06App.test.tsx`

- [ ] **Step 1: Write failing end-to-end dialog test**

```ts
it("opens the current case order from the customer attachment", async () => {
  render(<V06App />);
  await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" });

  const trigger = screen.getByRole("button", { name: /订单 104728/ });
  fireEvent.click(trigger);

  const dialog = screen.getByRole("dialog", { name: "订单详情" });
  expect(within(dialog).getByText("LC-20260718-104728")).toBeTruthy();
  expect(within(dialog).getByText("凌讯 X7 256G 标准套装")).toBeTruthy();

  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "订单详情" })).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
```

Add a parameterized test that opens each C01-C12 preview workbench, clicks its order attachment, and asserts every referenced `orderNo` is visible.

Run: `npx vitest run src/v06/V06App.test.tsx`

Expected: FAIL because order attachments are non-interactive list items.

- [ ] **Step 2: Create the accessible dialog wrapper**

```tsx
import { X } from "@phosphor-icons/react";
import { useEffect, useId, useRef } from "react";
import { OrderDetails } from "./OrderDetails";
import type { CaseOrders } from "./types";

export function OrderDetailsDialog({ orders, onClose }: {
  readonly orders: CaseOrders;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="v04-modal-layer">
      <button className="v04-drawer-scrim" type="button" tabIndex={-1} aria-label="关闭订单详情遮罩" onClick={onClose} />
      <section className="case-order-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header>
          <h2 id={titleId}>订单详情</h2>
          <button ref={closeRef} type="button" aria-label="关闭订单详情" onClick={onClose}>
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </header>
        <OrderDetails orders={orders} />
      </section>
    </div>
  );
}
```

- [ ] **Step 3: Render order attachments as buttons**

Add this optional callback to `CustomerServiceChat`:

```ts
readonly onOpenAttachment?: (attachment: CaseAttachment, trigger: HTMLButtonElement) => void;
```

For `attachment.kind === "order"`, render:

```tsx
<button
  type="button"
  className="v04-service-attachment-button"
  onClick={(event) => onOpenAttachment?.(attachment, event.currentTarget)}
>
  <Icon size={17} weight="duotone" aria-hidden="true" />
  <span><strong>{attachment.label}</strong><small>{attachment.detail}</small></span>
</button>
```

Other attachment types remain non-interactive.

- [ ] **Step 4: Resolve orders in OwnerWorkbench and restore focus**

```ts
const [openAttachmentId, setOpenAttachmentId] = useState<string | null>(null);
const orderTriggerRef = useRef<HTMLButtonElement | null>(null);
const dialogOrders = openAttachmentId
  ? ordersForAttachment(caseSpec, openAttachmentId)
  : null;

const closeOrderDialog = () => {
  setOpenAttachmentId(null);
  requestAnimationFrame(() => orderTriggerRef.current?.focus());
};
```

Pass `onOpenAttachment` into chat, store the trigger, and render `OrderDetailsDialog` when `dialogOrders` is non-null. Reset dialog state when `caseSpec.id` changes.

- [ ] **Step 5: Style, verify, and commit**

Use a maximum dialog width of 820px, `max-height: calc(100vh - 32px)`, an independently scrolling body, and a mobile width of `calc(100vw - 20px)`. Attachment buttons must occupy the same stable dimensions as the original cards and add a visible focus ring.

Run: `npx vitest run src/shared/caseSpec/OrderDetailsDialog.test.tsx src/v06/V06App.test.tsx`

Expected: dialog, Escape, backdrop, close button, related orders, and focus restoration tests pass.

```bash
git add src/shared/caseSpec/OrderDetailsDialog.tsx src/shared/caseSpec/OrderDetailsDialog.test.tsx src/shared/aftersales/CustomerServiceChat.tsx src/v05/OwnerWorkbench.tsx src/shared/aftersales/styles.css src/v06/V06App.test.tsx
git commit -m "feat: open order attachments in shared dialog"
```

## Task 9: Remove Legacy Cases, IDs, Adapters, and Archive Snapshot

**Files:**
- Delete: `src/shared/aftersales/scenarios.ts`
- Delete: `src/shared/aftersales/caseNarratives.ts`
- Delete: `src/shared/aftersales/verificationContent.ts`
- Delete: `src/shared/caseSpec/runtimeAdapter.ts`
- Delete: `docs/cases/runtime-mapping.md`
- Delete: `archive/v04/`
- Modify or delete: `src/shared/aftersales/types.ts`
- Modify: tests importing legacy fixtures

- [ ] **Step 1: Add a failing no-legacy source check**

Run:

```bash
rg -n 'V04_CASES|TRIAL_CASES|FULL_ONE_CASES|FULL_TWO_CASES|AftersalesCaseDefinition|runtimeAdapter|\b[tf][0-9]{2}\b' src archive/v04
```

Expected: matches in legacy data, adapters, engine tests, and archive files.

- [ ] **Step 2: Update remaining tests to canonical fixtures**

Replace imports from `scenarios.ts` with `requireCaseSpec("C01")` or another explicit C case. Replace old IDs in assertions with C IDs. Import `AftersalesAction`, `CustomerServiceLine`, `EvidenceKind`, and `ProblemKind` from `src/shared/caseSpec/types.ts`.

Run: `rg -l 'shared/aftersales/types|aftersales/scenarios|caseNarratives|verificationContent|runtimeAdapter' src --glob '*.{ts,tsx}'`

Expected: only files scheduled for deletion remain.

- [ ] **Step 3: Delete legacy sources and the archive runtime snapshot**

Use `apply_patch` deletion patches for the four current source files and `docs/cases/runtime-mapping.md`. Remove `archive/v04/` after confirming it contains only the archived V04 implementation listed in `archive/v04/README.md`.

Delete `src/shared/aftersales/types.ts` if the import scan reaches zero; otherwise reduce it to non-case types and add a follow-up import scan until `AftersalesCaseDefinition`, legacy `CaseRoute`, old simulation types, and old IDs are gone.

- [ ] **Step 4: Verify zero legacy runtime matches**

Run:

```bash
test -z "$(rg -n 'V04_CASES|TRIAL_CASES|FULL_ONE_CASES|FULL_TWO_CASES|AftersalesCaseDefinition|runtimeAdapter|\b[tf][0-9]{2}\b' src archive 2>/dev/null)"
```

Expected: exit 0 with no output.

- [ ] **Step 5: Run focused tests and commit deletion**

Run: `npx vitest run src/shared/caseSpec/runtime.test.ts src/v05/engine.test.ts src/v06/V06App.test.tsx`

Expected: all focused tests pass without a legacy source file.

```bash
git add -A src archive/v04 docs/cases/runtime-mapping.md
git commit -m "refactor: remove legacy case runtime"
```

## Task 10: Update the Authoring Contract and Repository Documentation

**Files:**
- Modify: `docs/cases/CASE_TEMPLATE.md`
- Modify: `docs/cases/CASE_SCHEMA.md`
- Modify: `docs/cases/aftersales-v1/index.md`
- Modify: `src/v06/README.md`
- Modify: `archive/README.md`

- [ ] **Step 1: Add runtime sections to CASE_TEMPLATE**

After “玩家初始可见信息”, document stable attachments and follow-ups. After “处理控制点与结果路线”, document runtime binding fields:

```md
## 运行配置（必填）

- 问题分类、风险标记、产品模型
- 客户目标、手册条款和推荐核验
- 唯一高效操作
- 每个可执行操作关联的稳定结果 ID
- 客户回复、结案回复和确定性运行指标

运行路线只引用结算结果，不复制金额、风险事实、剧情标签或审计依据。
```

- [ ] **Step 2: Update schema and index documents**

State that C01-C12 are the complete playable registry, all case IDs are C-numbered, and no runtime mapping exists. Remove references to “current runtime source”, t/f IDs, or future compatibility.

- [ ] **Step 3: Update V06 and archive READMEs**

Document the data flow `CASE_SPECS -> ShiftTicket.caseSpec -> shared workbench`. Remove archive/v04 entries from `archive/README.md` and state that executable archived case copies are intentionally not retained.

- [ ] **Step 4: Validate documentation consistency**

Run:

```bash
rg -n 'runtime-mapping|V04_CASES|TRIAL_CASES|\b[tf][0-9]{2}\b' docs/cases src/v06/README.md archive/README.md
```

Expected: no active documentation references.

- [ ] **Step 5: Commit documentation**

```bash
git add docs/cases/CASE_TEMPLATE.md docs/cases/CASE_SCHEMA.md docs/cases/aftersales-v1/index.md src/v06/README.md archive/README.md
git commit -m "docs: document CaseSpec-only authoring"
```

## Task 11: Full Verification, Security Reporting, and Browser QA

**Files:**
- Modify only if verification exposes a defect.

- [ ] **Step 1: Run static repository checks**

```bash
git diff --check
test -z "$(rg -n 'V04_CASES|TRIAL_CASES|FULL_ONE_CASES|FULL_TWO_CASES|AftersalesCaseDefinition|runtimeAdapter|\b[tf][0-9]{2}\b' src archive 2>/dev/null)"
npx tsc -b --pretty false
```

Expected: all commands exit 0.

- [ ] **Step 2: Run the complete test suite**

Run: `npm test`

Expected: every test file and test passes with zero failures.

- [ ] **Step 3: Run the production build**

Run: `npm run build`

Expected: TypeScript and Vite build complete successfully.

- [ ] **Step 4: Complete required security reports**

For every modified `.ts`, `.tsx`, and maintained `.html` business file, run:

```bash
base="$(git merge-base origin/main HEAD)"
while IFS= read -r file; do
  ~/.security-scan/bin/sec-code submit \
    --source codex \
    --file "$PWD/$file" \
    --risks '' \
    --summary ''
done < <(git diff --name-only "$base" HEAD | rg '\.(ts|tsx|html)$')
```

Expected: one successful submission per modified business-code file. Documentation and deleted files do not require submission.

- [ ] **Step 5: Verify desktop and mobile in the browser**

Start or reuse Vite, then verify at 1440x900 and 390x844:

- default workbench loads C01 with no blank panel;
- every scheduled C case can be selected;
- every order attachment opens the matching order number and product;
- C11 opens both linked orders when its order-list attachment is selected;
- Escape, backdrop, and close button close the dialog;
- focus returns to the clicked order attachment;
- no dialog or order text overlaps at either viewport.

Capture screenshots under `output/playwright/casespec-order-dialog-desktop.png` and `output/playwright/casespec-order-dialog-mobile.png`.

- [ ] **Step 6: Review final diff and commit verification fixes**

```bash
git status --short
git diff --stat
git diff --check
```

If verification required code changes, rerun their focused tests, security submission, full suite, and build before committing:

```bash
git add src docs archive output
git commit -m "fix: complete CaseSpec runtime verification"
```

If no fixes were needed, do not create an empty commit.
