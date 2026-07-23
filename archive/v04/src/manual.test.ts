import { describe, expect, it } from "vitest";
import {
  SERVICE_MANUAL,
  advisoryCoversSerial,
  clauseById,
  modelById,
  serialBatch,
} from "./manual";

describe("service manual", () => {
  it("keeps clause ids unique across chapters", () => {
    const ids = SERVICE_MANUAL.chapters.flatMap(({ clauses }) => clauses.map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("looks up clauses by id", () => {
    expect(clauseById("2.2")?.text).toContain("浸液指示标变红不单独构成保外判定");
    expect(clauseById("3.4")?.text).toContain("100 元");
    expect(clauseById("9.9")).toBeNull();
  });

  it("exposes model profiles with reshippable standard items", () => {
    const x7 = modelById("x7");
    expect(x7?.name).toBe("凌讯 X7");
    expect(x7?.standardItems.some(({ reshipPrice }) => reshipPrice !== null)).toBe(true);
    expect(modelById("missing")).toBeNull();
  });

  it("parses serial batches", () => {
    expect(serialBatch("X7-2604-18732")).toBe("2604");
    expect(serialBatch("X7-2611-30514")).toBe("2611");
    expect(serialBatch("nonsense")).toBeNull();
  });

  it("matches advisories against serial batch ranges", () => {
    const advisory = modelById("x7")!.advisories[0];
    expect(advisoryCoversSerial(advisory, "X7-2604-18732")).toBe(true);
    expect(advisoryCoversSerial(advisory, "X7-2611-30514")).toBe(false);
    expect(advisoryCoversSerial({ ...advisory, serialBatches: undefined }, "X7-2611-30514"))
      .toBe(true);
  });
});
