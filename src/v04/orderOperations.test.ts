import { describe, expect, it } from "vitest";
import { standardOrderOperations } from "./orderOperations";
import { TRIAL_CASES, V04_CASES } from "./scenarios";

describe("standard order operations", () => {
  it("keeps the same normalized operation directory for every order", () => {
    const directories = V04_CASES.map((scenario) => standardOrderOperations({
      scenario,
      selectedAction: null,
      onSelect: () => undefined,
    }).map(({ label }) => label));

    expect(directories[0]).toEqual([
      "核验或远程指导",
      "补发配件或重新发货",
      "维修或上门服务",
      "提供备用设备",
      "订单换新",
      "退货退款",
      "报销固定费用",
      "安全停用或升级处理",
    ]);
    for (const directory of directories.slice(1)) expect(directory).toEqual(directories[0]);
  });

  it("lets the player choose every operation without revealing authored outcomes", () => {
    const operations = standardOrderOperations({
      scenario: TRIAL_CASES[0],
      selectedAction: null,
      onSelect: () => undefined,
    });

    expect(operations).toHaveLength(8);
    expect(operations.every(({ disabled }) => !disabled)).toBe(true);
    expect(operations.every(({ costLabel }) => costLabel.startsWith("甲方预算 ¥"))).toBe(true);
    expect(operations.some(({ description }) => description.includes("回收原件并为本单安排整单换新"))).toBe(true);
    for (const operation of operations) {
      for (const route of TRIAL_CASES[0].routes) {
        expect(operation.description).not.toContain(route.summary);
      }
    }
  });
});
