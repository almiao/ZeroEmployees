import { describe, expect, it } from "vitest";
import { createInitialShift } from "./engine";
import { copilotFactsFor, createOwnerWorkflow } from "./ownerWorkflow";

describe("CaseSpec-native owner workflow", () => {
  const caseSpec = createInitialShift().tickets[0].caseSpec;

  it("starts from the CaseSpec opening turn", () => {
    const workflow = createOwnerWorkflow(caseSpec);
    expect(workflow.conversation).toEqual([{
      speaker: "customer",
      text: caseSpec.opening.customerSays,
    }]);
  });

  it("gives Euler real CaseSpec evidence ids without legacy field ids", () => {
    const facts = copilotFactsFor(createOwnerWorkflow(caseSpec), caseSpec);
    expect(facts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "C01-E01", source: "order" }),
      expect.objectContaining({ id: "C01-E03", source: "photo" }),
    ]));
    expect(facts.some(({ id }) => id.includes("fact-field"))).toBe(false);
  });
});
