import { describe, expect, it } from "vitest";
import { createInitialShift } from "./engine";
import { applyFollowUp, copilotFactsFor, createOwnerWorkflow } from "./ownerWorkflow";

describe("V0.5 owner workflow", () => {
  const scenario = createInitialShift().tickets[0].scenario;

  it("starts with only the customer's opening turn and currently available records", () => {
    const workflow = createOwnerWorkflow(scenario);
    const facts = copilotFactsFor(workflow, scenario);

    expect(workflow.conversation).toEqual([scenario.transcript[0]]);
    expect(facts.some((fact) => fact.text.includes("照片发了"))).toBe(false);
    expect(facts.some((fact) => fact.text.includes("数据线已经找到"))).toBe(false);
    expect(facts.some((fact) => fact.source === "order")).toBe(true);
  });

  it("reveals an authored customer response only after the matching follow-up", () => {
    const initial = createOwnerWorkflow(scenario);
    const replied = applyFollowUp(
      initial,
      scenario,
      "t01-ask-full-box",
      "麻烦您补拍整套包装、纸托和盒贴。",
    );
    const facts = copilotFactsFor(replied, scenario);

    expect(replied.conversation.at(-2)).toMatchObject({ speaker: "owner" });
    expect(replied.conversation.at(-1)).toMatchObject({
      speaker: "customer",
      text: expect.stringContaining("数据线在附件袋里"),
    });
    expect(facts.some((fact) => fact.text.includes("数据线在附件袋里"))).toBe(true);
    expect(facts.some((fact) => fact.source === "photo")).toBe(true);
  });

  it("does not apply the same follow-up twice", () => {
    const initial = createOwnerWorkflow(scenario);
    const once = applyFollowUp(initial, scenario, "t01-ask-full-box", "请补充完整包装照片。");
    const twice = applyFollowUp(once, scenario, "t01-ask-full-box", "重复追问。");

    expect(twice).toBe(once);
  });
});
