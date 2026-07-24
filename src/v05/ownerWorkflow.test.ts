import { describe, expect, it } from "vitest";
import { C01 } from "../shared/caseSpec/cases/C01";
import { caseSpecById } from "../shared/caseSpec/cases";
import {
  copilotFactsFor,
  createOwnerWorkflow,
  customerAttachmentsForNextTurn,
} from "./ownerWorkflow";

describe("CaseSpec-native owner workflow", () => {
  const caseSpec = C01;

  it("starts from the CaseSpec opening turn", () => {
    const workflow = createOwnerWorkflow(caseSpec);
    expect(workflow.conversation).toEqual([expect.objectContaining({
      speaker: "customer",
      text: caseSpec.opening.customerSays,
    })]);
  });

  it("gives Euler real CaseSpec evidence ids without legacy field ids", () => {
    const facts = copilotFactsFor(createOwnerWorkflow(caseSpec), caseSpec);
    expect(facts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "C01-E01", source: "order" }),
      expect.objectContaining({ id: "C01-E03", source: "photo" }),
    ]));
    expect(facts.some(({ id }) => id.includes("fact-field"))).toBe(false);
  });

  it("withholds future customer materials from Euler until the customer discloses them", () => {
    const opening = createOwnerWorkflow(C01);
    expect(copilotFactsFor(opening, C01).some(({ id }) => id === "C01-E05")).toBe(false);

    const attachments = customerAttachmentsForNextTurn(opening, C01);
    const disclosed = {
      ...opening,
      conversation: [...opening.conversation, {
        speaker: "customer" as const,
        text: "这是我补拍的全箱照片。",
        attachments,
      }],
    };
    expect(copilotFactsFor(disclosed, C01).some(({ id }) => id === "C01-E05")).toBe(true);
  });

  it.each(["C05", "C13", "C14"])("puts %s opening customer photos in the chat message", (caseId) => {
    const fraudCase = caseSpecById(caseId)!;
    const opening = createOwnerWorkflow(fraudCase).conversation[0];

    expect(opening.attachments).toEqual([
      expect.objectContaining({
        kind: "image",
        evidenceId: expect.stringMatching(new RegExp(`^${caseId}-E`)),
        image: expect.stringContaining(`/case-assets/${caseId}/`),
      }),
    ]);
  });

  it.each([
    ["C02", "C02-E02"],
    ["C07", "C07-E02"],
    ["C11", "C11-E02"],
  ])("uses %s disclosure data instead of source wording for opening attachments", (caseId, evidenceId) => {
    const opening = createOwnerWorkflow(caseSpecById(caseId)!).conversation[0];
    expect(opening.attachments).toEqual(expect.arrayContaining([
      expect.objectContaining({ evidenceId }),
    ]));
  });

  it("does not present warehouse evidence as a customer attachment", () => {
    const opening = createOwnerWorkflow(caseSpecById("C06")!).conversation[0];
    expect(opening.attachments).toBeUndefined();
  });

  it("adds C05 follow-up photos to successive customer replies", () => {
    const fraudCase = caseSpecById("C05")!;
    const first = customerAttachmentsForNextTurn(createOwnerWorkflow(fraudCase), fraudCase);
    expect(first).toEqual([expect.objectContaining({ evidenceId: "C05-E04" })]);

    const stateWithFirst = {
      ...createOwnerWorkflow(fraudCase),
      conversation: [
        ...createOwnerWorkflow(fraudCase).conversation,
        { speaker: "customer" as const, text: "我翻开纸托了。", attachments: first },
      ],
    };
    expect(customerAttachmentsForNextTurn(stateWithFirst, fraudCase)).toEqual([
      expect.objectContaining({ evidenceId: "C05-E05" }),
    ]);
  });

  it("lets C01 disclose its follow-up photo on the next customer turn", () => {
    expect(customerAttachmentsForNextTurn(createOwnerWorkflow(C01), C01)).toEqual([
      expect.objectContaining({ evidenceId: "C01-E05" }),
    ]);
  });
});
