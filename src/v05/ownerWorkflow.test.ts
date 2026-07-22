import { describe, expect, it } from "vitest";
import { createInitialShift } from "./engine";
import { applyBackofficeFollowUp, copilotFactsFor, createOwnerWorkflow } from "./ownerWorkflow";

describe("V0.5 owner workflow", () => {
  const scenario = createInitialShift().tickets[0].scenario;

  it("starts with only the customer's opening turn and currently available records", () => {
    const workflow = createOwnerWorkflow(scenario);
    const facts = copilotFactsFor(workflow, scenario);

    expect(workflow.conversation).toEqual([scenario.transcript[0]]);
    expect(facts.some((fact) => fact.text.includes("照片发了"))).toBe(false);
    expect(facts.some((fact) => fact.text.includes("数据线已经找到"))).toBe(false);
    expect(facts.some((fact) => fact.source === "order")).toBe(true);
    expect(facts.some((fact) => fact.source === "photo" && fact.text.includes("上下纸托与附件袋"))).toBe(true);
  });

  it("does not reveal authored customer responses in the AI-driven workflow", () => {
    const initial = createOwnerWorkflow(scenario);
    const replied = applyBackofficeFollowUp(
      initial,
      scenario,
      "t01-ask-full-box",
      "麻烦您补拍整套包装、纸托和盒贴。",
    );
    expect(replied).toBe(initial);
  });

  it("keeps deterministic follow-ups only for backoffice queries", () => {
    const backendScenario = createInitialShift().tickets[1].scenario;
    const initial = createOwnerWorkflow(backendScenario);
    const once = applyBackofficeFollowUp(initial, backendScenario, "t02-ask-activation", "查询服务中心激活记录。");
    const twice = applyBackofficeFollowUp(once, backendScenario, "t02-ask-activation", "重复查询。");

    expect(once.conversation.at(-1)).toMatchObject({ speaker: "system" });
    expect(twice).toBe(once);
  });
});
