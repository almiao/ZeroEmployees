import { describe, expect, it } from "vitest";
import { arrivedTickets, createInitialShift, ownerResolve, runEulerCycle, teachFromCase } from "./engine";

describe("V0.5 shift engine", () => {
  it("keeps future complaints internal until their arrival event", () => {
    const initial = createInitialShift();

    expect(arrivedTickets(initial).map((ticket) => ticket.scenario.id)).toEqual(["t01"]);
    expect(arrivedTickets(initial).some((ticket) => ticket.status === "incoming")).toBe(false);

    const advanced = runEulerCycle(initial);
    expect(arrivedTickets(advanced).map((ticket) => ticket.scenario.id)).toEqual(["t01", "t02"]);
  });

  it("does not retain a final-action copilot plan in shift ticket state", () => {
    const state = createInitialShift();

    expect(state.currentMinute).toBe(0);
    expect(state.tickets[0]).not.toHaveProperty("plan");
  });

  it("advances only the declared Euler cycle and hands unknown work to the owner", () => {
    const state = runEulerCycle(createInitialShift());

    expect(state.currentMinute).toBe(3);
    expect(state.tickets.find((ticket) => ticket.scenario.id === "t01")?.status).toBe("owner_attention");
    expect(state.tickets.find((ticket) => ticket.scenario.id === "t02")?.status).toBe("owner_attention");
  });

  it("turns teaching into immediate same-shift autonomous leverage", () => {
    let state = runEulerCycle(createInitialShift());
    state = ownerResolve(state, "t01", "reship_part");
    state = teachFromCase(state, "t01");
    state = runEulerCycle(state);
    state = ownerResolve(state, "t05", "remote_guide");
    state = teachFromCase(state, "t05");
    state = runEulerCycle(state);

    const echo = state.tickets.find((ticket) => ticket.scenario.id === "t06");
    expect(echo).toMatchObject({ status: "completed", handledBy: "euler", chosenAction: "remote_guide", satisfied: true });
    expect(state.eulerMinutesSaved).toBeGreaterThanOrEqual(7);
  });

  it("never lets a broad delivery page autonomously cross identity-conflict boundaries", () => {
    let state = runEulerCycle(createInitialShift());
    state = ownerResolve(state, "t01", "reship_part");
    state = teachFromCase(state, "t01");
    while (state.currentMinute < 45) state = runEulerCycle(state);
    state = runEulerCycle(state);

    const conflict = state.tickets.find((ticket) => ticket.scenario.id === "t08");
    expect(conflict?.status).toBe("owner_attention");
    expect(conflict?.handledBy).toBeNull();
  });

  it("preserves authored consequences when the owner chooses a bad action", () => {
    let state = runEulerCycle(createInitialShift());
    state = ownerResolve(state, "t01", "replace");
    const ticket = state.tickets.find((item) => item.scenario.id === "t01");

    expect(ticket).toMatchObject({ status: "completed", chosenAction: "replace", satisfied: false, handledBy: "owner" });
    expect(ticket?.outcome).toContain("不必要的整机成本");
  });

  it("executes a standard order operation without a verification prerequisite", () => {
    const state = ownerResolve(createInitialShift(), "t01", "verify");
    const ticket = state.tickets.find((item) => item.scenario.id === "t01");

    expect(ticket).toMatchObject({
      status: "completed",
      chosenAction: "verify",
      handledBy: "owner",
      dispositionSpend: 30,
    });
  });

  it("does not allow free work after the shift has ended", () => {
    const ended = { ...createInitialShift(), currentMinute: 90 };
    expect(runEulerCycle(ended)).toBe(ended);
    expect(ownerResolve(ended, "t01", "reship_part")).toBe(ended);
    expect(teachFromCase(ended, "t01")).toBe(ended);
  });
});
