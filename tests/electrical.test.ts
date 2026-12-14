import { describe, expect, it } from "vitest";
import { calculateElectrical, quoteTotals } from "../src/electrical";

describe("electrical calculations", () => {
  it("calculates Ohm's law when any two positive values are supplied", () => {
    expect(calculateElectrical("ohm", { voltage: 230, current: 10 })).toEqual([
      { label: "Resistência", value: 23, unit: "Ω" },
    ]);
    expect(calculateElectrical("ohm", { current: 2, resistance: 5 })).toEqual([
      { label: "Tensão", value: 10, unit: "V" },
    ]);
  });

  it("calculates three-phase active power from line voltage, current and power factor", () => {
    const result = calculateElectrical("three", { voltage: 400, current: 10, powerFactor: 0.8 });
    expect(result[0].value).toBeCloseTo(Math.sqrt(3) * 400 * 10 * 0.8);
  });

  it("rejects an invalid power factor instead of presenting a result", () => {
    expect(calculateElectrical("single", { voltage: 230, current: 5, powerFactor: 1.2 })).toEqual([]);
  });

  it("calculates percentage voltage drop using the supplied loop resistance", () => {
    const result = calculateElectrical("drop", { voltage: 230, current: 10, loopResistance: 0.46 });
    expect(result[0].value).toBeCloseTo(4.6);
    expect(result[1].value).toBeCloseTo(2);
  });
});

describe("quote totals", () => {
  it("rounds line values and VAT to cents", () => {
    expect(quoteTotals([{ quantity: 2, unitPrice: 10.1 }, { quantity: 1, unitPrice: 0.99 }], 23)).toEqual({
      subtotalCents: 2119,
      vatCents: 487,
      totalCents: 2606,
    });
  });
});
