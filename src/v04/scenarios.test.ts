import { describe, expect, it } from "vitest";
import type { AftersalesCaseDefinition, ExperienceOption } from "./types";
import {
  boundaryExamplesFor,
  FULL_ONE_CASES,
  FULL_TWO_CASES,
  INSTALLATION_OPTIONS,
  MISSING_PART_OPTIONS,
  TRIAL_CASES,
  V04_CASES,
} from "./scenarios";
import { hasAuthoredNarrative } from "./caseNarratives";
import { hasAuthoredEvidence } from "./CaseEvidenceWorkbench";

const IDS = [
  "t01",
  "t02",
  "t03",
  "t04",
  "t05",
  "t06",
  "t07",
  "t08",
  "f01",
  "f02",
  "f03",
  "f04",
  "f05",
  "f06",
  "f07",
  "f08",
  "f09",
  "f10",
  "f11",
  "f12",
  "f13",
  "f14",
  "f15",
  "f16",
] as const;

const BLUEPRINTS = [
  ["t01", "trial", "确认缺滤篮", "reship_part", 45, "replace", 260],
  ["t02", "trial", "3C 型号错发且未激活", "recall_and_reship", 120, "price_protect", 50],
  ["t03", "trial", "手机边框划痕但功能正常", "price_protect", 80, "replace", 750],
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

const MISSING_PART_EXPECTED: readonly ExperienceOption[] = [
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

const INSTALLATION_EXPECTED: readonly ExperienceOption[] = [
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

const COMPOSITE_STEPS = {
  t07: [
    { action: "isolate", cost: 0 },
    { action: "replace", cost: 220 },
  ],
  t08: [
    { action: "verify", cost: 30 },
    { action: "reship_part", cost: 60 },
  ],
  f07: [
    { action: "loaner", cost: 140 },
    { action: "repair", cost: 220 },
  ],
  f08: [
    { action: "isolate", cost: 0 },
    { action: "replace", cost: 550 },
  ],
  f13: [
    { action: "verify", cost: 30 },
    { action: "repair", cost: 250 },
  ],
  f14: [
    { action: "verify", cost: 30 },
    { action: "repair", cost: 180 },
  ],
  f15: [
    { action: "onsite_service", cost: 150 },
    { action: "price_protect", cost: 60 },
  ],
} as const;

function efficientCost(scenarios: readonly AftersalesCaseDefinition[]) {
  return scenarios.reduce((sum, scenario) => {
    const route = scenario.routes.find(({ action }) => action === scenario.efficientAction);
    expect(route, `${scenario.id} 缺少高效处置路线`).toBeDefined();
    return sum + (route?.cost ?? 0);
  }, 0);
}

describe("V0.4 authored aftersales catalog", () => {
  it("authors the exact 8/8/8 structure and blueprint routes", () => {
    expect(TRIAL_CASES).toHaveLength(8);
    expect(FULL_ONE_CASES).toHaveLength(8);
    expect(FULL_TWO_CASES).toHaveLength(8);
    expect(V04_CASES.map(({ id }) => id)).toEqual(IDS);
    expect(new Set(V04_CASES.map(({ id }) => id)).size).toBe(24);

    for (const [id, phase, title, efficientAction, efficient, amplifiedAction, amplified] of BLUEPRINTS) {
      const scenario = V04_CASES.find((candidate) => candidate.id === id);
      expect(scenario).toMatchObject({ id, phase, title, efficientAction });
      expect(scenario?.routes.find(({ action }) => action === efficientAction)?.cost).toBe(efficient);
      expect(scenario?.routes.find(({ action }) => action === amplifiedAction)?.cost).toBe(amplified);
    }
  });

  it("keeps authored efficient routes inside the two client budgets", () => {
    expect(efficientCost(TRIAL_CASES)).toBe(585);
    expect(efficientCost([...FULL_ONE_CASES, ...FULL_TWO_CASES])).toBe(4425);
  });

  it("records a repeat contact when f01 blindly sends another filter basket", () => {
    const blindReship = FULL_ONE_CASES.find(({ id }) => id === "f01")?.routes.find(
      ({ action }) => action === "reship_part",
    );

    expect(blindReship).toMatchObject({ repeatCase: true });
  });

  it("accounts for every selectable route through explicit component steps", () => {
    for (const scenario of V04_CASES) {
      for (const route of scenario.routes) {
        expect(route.steps.length, `${scenario.id}/${route.action} 没有执行步骤`).toBeGreaterThan(0);
        expect(route.steps.some(({ action }) => action === route.action)).toBe(true);
        expect(route.steps.reduce((sum, { cost }) => sum + cost, 0)).toBe(route.cost);
        for (const step of route.steps) {
          expect(Number.isFinite(step.cost)).toBe(true);
          expect(step.cost).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("preserves the exact cost split for all composite remedies", () => {
    for (const [id, steps] of Object.entries(COMPOSITE_STEPS)) {
      const scenario = V04_CASES.find((candidate) => candidate.id === id);
      const route = scenario?.routes.find(({ action }) => action === steps[0].action);
      expect(route?.steps, id).toEqual(steps);
    }
  });

  it("covers every product family, problem kind, and six compound final cases", () => {
    expect(new Set(V04_CASES.map(({ productFamily }) => productFamily))).toEqual(
      new Set(["small_appliance", "large_appliance", "digital_3c", "smart_home"]),
    );
    expect(new Set(V04_CASES.flatMap(({ problemKinds }) => problemKinds))).toEqual(
      new Set(["delivery", "usability", "quality", "remedy", "history_conflict"]),
    );
    expect(FULL_TWO_CASES.filter(({ problemKinds }) => problemKinds.length >= 2).length).toBeGreaterThanOrEqual(6);
  });

  it("uses distinct people, titles, conversations, and natural route outcomes", () => {
    expect(new Set(V04_CASES.map(({ customer }) => customer)).size).toBe(24);
    expect(new Set(V04_CASES.map(({ title }) => title)).size).toBe(24);

    for (const scenario of V04_CASES) {
      expect(scenario.transcript.length, `${scenario.id} 没有对话`).toBeGreaterThan(0);
      expect(new Set(scenario.transcript.map(({ speaker }) => speaker))).toEqual(new Set(["customer", "vera"]));
      expect(scenario.routes.length, `${scenario.id} 路线不足`).toBeGreaterThanOrEqual(2);
      expect(new Set(scenario.routes.map(({ summary }) => summary)).size).toBe(scenario.routes.length);

      for (const route of scenario.routes) {
        expect(Number.isFinite(route.cost), `${scenario.id} 成本非法`).toBe(true);
        expect(route.cost, `${scenario.id} 成本为负`).toBeGreaterThanOrEqual(0);
        expect(route.summary.trim().length, `${scenario.id} 结果为空`).toBeGreaterThan(0);
        expect(typeof route.restoresUse).toBe("boolean");
        expect(typeof route.onTime).toBe("boolean");
        expect(typeof route.satisfied).toBe("boolean");
        expect(typeof route.repeatCase).toBe("boolean");
        expect(typeof route.majorIncident).toBe("boolean");
        expect(hasAuthoredNarrative(scenario.id, route.action), `${scenario.id}:${route.action} 缺少完整叙事`).toBe(true);
        expect(route.outcomeTranscript.some(({ speaker }) => speaker === "customer"), `${scenario.id}:${route.action} 客户没有回应`).toBe(true);
        expect(route.outcomeTranscript.some(({ speaker }) => speaker === "vera"), `${scenario.id}:${route.action} 客服没有执行方案`).toBe(true);
      }
      const opening = scenario.transcript.find(({ speaker }) => speaker === "customer");
      expect(opening?.attachments?.some(({ kind }) => kind === "order"), `${scenario.id} 首条消息没有订单材料`).toBe(true);
      expect(hasAuthoredEvidence(scenario), `${scenario.id} 仍在使用通用后台材料`).toBe(true);
    }
  });

  it("lets customers explicitly accept or reject the chosen remedy", () => {
    for (const scenario of V04_CASES) {
      for (const route of scenario.routes) {
        const customerReply = route.outcomeTranscript.find(({ speaker }) => speaker === "customer")?.text ?? "";
        expect(customerReply.length, `${scenario.id}:${route.action} 客户回应过短`).toBeGreaterThan(6);
      }
    }

    const wrongModel = V04_CASES.find(({ id }) => id === "t02")!;
    const compensation = wrongModel.routes.find(({ action }) => action === "price_protect")!;
    expect(compensation.outcomeTranscript.map(({ text }) => text).join(" ")).toContain("我缺的不是这 50 元");
  });

  it("does not leak internal vocabulary into anything the player reads", () => {
    const boundaryText = (["t01", "t05"] as const).flatMap((id) =>
      (["exact", "bounded", "broad"] as const).flatMap((scope) => boundaryExamplesFor(id, scope)),
    );
    const playerFacing = V04_CASES.flatMap((scenario) => [
      scenario.title,
      ...scenario.transcript.map(({ text }) => text),
      ...scenario.routes.map(({ summary }) => summary),
      ...(scenario.teachingOptions ?? []).map(({ sentence }) => sentence),
    ]).concat(boundaryText);

    expect(playerFacing.join("\n")).not.toMatch(/case|runtime|trace|fallback/i);
  });

  it("keeps Vera's pre-decision dialogue factual instead of promising a remedy", () => {
    const remedyCommitment = /我(?:会|来|直接|先)?[^。]{0,24}(?:安排|补发|换新|退货|召回|补偿|保价|上门|维修|检修|送达|送出|寄出|指导|带你|撤下|申请|回收|隔离)/;
    const leaked = V04_CASES.flatMap((scenario) =>
      scenario.transcript
        .filter(({ speaker, text }) => speaker === "vera" && remedyCommitment.test(text))
        .map(({ text }) => `${scenario.id}: ${text}`),
    );

    expect(leaked).toEqual([]);
  });

  it("exports deeply frozen catalog data", () => {
    expect(Object.isFrozen(TRIAL_CASES)).toBe(true);
    expect(Object.isFrozen(FULL_ONE_CASES)).toBe(true);
    expect(Object.isFrozen(FULL_TWO_CASES)).toBe(true);
    expect(Object.isFrozen(V04_CASES)).toBe(true);
    for (const scenario of V04_CASES) {
      expect(Object.isFrozen(scenario)).toBe(true);
      expect(Object.isFrozen(scenario.problemKinds)).toBe(true);
      expect(Object.isFrozen(scenario.evidence)).toBe(true);
      expect(Object.isFrozen(scenario.flags)).toBe(true);
      expect(Object.isFrozen(scenario.transcript)).toBe(true);
      expect(scenario.transcript.every(Object.isFrozen)).toBe(true);
      expect(Object.isFrozen(scenario.routes)).toBe(true);
      expect(scenario.routes.every(Object.isFrozen)).toBe(true);
      for (const route of scenario.routes) {
        expect(Object.isFrozen(route.steps)).toBe(true);
        expect(route.steps.every(Object.isFrozen)).toBe(true);
        expect(Object.isFrozen(route.outcomeTranscript)).toBe(true);
        expect(route.outcomeTranscript.every(Object.isFrozen)).toBe(true);
      }
      if (scenario.teachingOptions) {
        expect(Object.isFrozen(scenario.teachingOptions)).toBe(true);
      }
    }

    for (const option of [...MISSING_PART_OPTIONS, ...INSTALLATION_OPTIONS]) {
      expect(Object.isFrozen(option)).toBe(true);
      expect(Object.isFrozen(option.problemKinds)).toBe(true);
      expect(Object.isFrozen(option.requiredEvidence)).toBe(true);
      expect(Object.isFrozen(option.requiredFlags)).toBe(true);
      expect(Object.isFrozen(option.actionLadder)).toBe(true);
      expect(Object.isFrozen(option.escalationFlags)).toBe(true);
    }
  });
});

describe("V0.4 teaching catalogs", () => {
  it("keeps the missing-part and installation choices exact", () => {
    expect(MISSING_PART_OPTIONS).toEqual(MISSING_PART_EXPECTED);
    expect(INSTALLATION_OPTIONS).toEqual(INSTALLATION_EXPECTED);
    expect(TRIAL_CASES.find(({ id }) => id === "t01")?.teachingOptions).toBe(MISSING_PART_OPTIONS);
    expect(TRIAL_CASES.find(({ id }) => id === "t05")?.teachingOptions).toBe(INSTALLATION_OPTIONS);
  });

  it("returns the approved natural-language boundary examples", () => {
    expect(boundaryExamplesFor("t01", "exact")).toEqual([
      "同款咖啡机、开箱确认缺滤篮时，我会补发。",
      "不是同款或证据对不上时，我会先问你。",
    ]);
    expect(boundaryExamplesFor("t01", "bounded")).toEqual([
      "确认缺少可单独补发的小件时，我会补发。",
      "整机无法使用或多次售后时，我会先问你。",
    ]);
    expect(boundaryExamplesFor("t01", "broad")).toEqual([
      "客户说交付不完整时，我会优先补齐。",
      "涉及安全问题时，我不会按普通缺件处理。",
    ]);
    expect(boundaryExamplesFor("t05", "exact")).toEqual([
      "同款门锁因门体参数装不上时，我会远程指导。",
      "需要改门体时，我会先问你。",
    ]);
    expect(boundaryExamplesFor("t05", "bounded")).toEqual([
      "安装或连接失败时，我会先核对环境和报错。",
      "涉及拆机、安全或多次售后时，我会先问你。",
    ]);
    expect(boundaryExamplesFor("t05", "broad")).toEqual([
      "客户说不能正常使用时，我会优先恢复。",
      "涉及安全问题时，我会先隔离并通知你。",
    ]);
  });

  it("keeps failed route dialogue customer-facing instead of emitting internal verdicts", () => {
    const f04 = FULL_ONE_CASES.find(({ id }) => id === "f04")!;
    const failedVerify = f04.routes.find(({ action }) => action === "verify")!;
    expect(failedVerify.outcomeTranscript.at(-1)?.text).toBe(
      "你说得对，现有照片已经能核对损伤。我不再让你重复拆箱拍照，马上重新处理。",
    );
    const internalVerdicts = /客户没有接受|方案需要纠正|本单仍未解决|这单仍需/;
    for (const scenario of V04_CASES) {
      for (const route of scenario.routes) {
        expect(route.outcomeTranscript.every(({ text }) => !internalVerdicts.test(text))).toBe(true);
      }
    }
  });
});
