import { describe, expect, it } from "vitest";
import { CASE_MATERIAL_SECTIONS } from "../aftersales/caseMaterials";
import { caseSpecById } from "./cases";
import { isCustomerSubmittedPhoto } from "./dossier";

describe("case dossier ownership", () => {
  it("keeps order information limited to order-side records", () => {
    expect(CASE_MATERIAL_SECTIONS.find(({ id }) => id === "order_info")?.kinds).toEqual(["order"]);
    expect(CASE_MATERIAL_SECTIONS.find(({ id }) => id === "service_history")?.kinds)
      .toEqual(["account", "device", "photo"]);
  });

  it("recognizes customer-submitted photos so workbench sections can exclude them", () => {
    const c05 = caseSpecById("C05")!;
    expect(isCustomerSubmittedPhoto(c05.evidence.find(({ id }) => id === "C05-E02")!)).toBe(true);
    expect(isCustomerSubmittedPhoto(c05.evidence.find(({ id }) => id === "C05-E04")!)).toBe(true);
    expect(isCustomerSubmittedPhoto(caseSpecById("C14")!.evidence.find(({ id }) => id === "C14-E04")!)).toBe(false);
  });

  it("keeps C06 warehouse images and device identity out of order information", () => {
    const c06 = caseSpecById("C06")!;
    expect(c06.evidence.find(({ id }) => id === "C06-E02")?.kind).toBe("photo");
    expect(c06.evidence.find(({ id }) => id === "C06-E03")?.kind).toBe("photo");
    expect(c06.evidence.find(({ id }) => id === "C06-E05")?.kind).toBe("photo");
    expect(c06.evidence.find(({ id }) => id === "C06-E07")?.kind).toBe("device");
    expect(c06.evidence.filter(({ kind }) => kind === "order").map(({ id }) => id)).toEqual(["C06-E01"]);
  });

  it("declares customer and workbench ownership in case data", () => {
    expect(caseSpecById("C02")!.evidence.find(({ id }) => id === "C02-E02")?.disclosure)
      .toEqual({ channel: "customer", turn: 0 });
    expect(caseSpecById("C06")!.evidence.find(({ id }) => id === "C06-E02")?.disclosure)
      .toEqual({ channel: "workbench" });
  });
});
