export type ElectricalResult = { label: string; value: number; unit: string }[];

export function calculateElectrical(
  mode: string,
  values: Record<string, number>,
): ElectricalResult {
  const positive = (...names: string[]) => names.every((name) => Number.isFinite(values[name]) && values[name] > 0);
  const result = (entries: ElectricalResult) => entries.filter((entry) => Number.isFinite(entry.value));

  switch (mode) {
    case "ohm": {
      const { voltage, current, resistance } = values;
      if (positive("voltage", "current")) return result([{ label: "Resistência", value: voltage / current, unit: "Ω" }]);
      if (positive("voltage", "resistance")) return result([{ label: "Corrente", value: voltage / resistance, unit: "A" }]);
      if (positive("current", "resistance")) return result([{ label: "Tensão", value: current * resistance, unit: "V" }]);
      break;
    }
    case "single": {
      if (!positive("voltage", "current") || !(values.powerFactor > 0 && values.powerFactor <= 1)) break;
      const power = values.voltage * values.current * values.powerFactor;
      return result([
        { label: "Potência ativa", value: power, unit: "W" },
        { label: "Potência aparente", value: values.voltage * values.current, unit: "VA" },
        { label: "Potência reativa", value: Math.sqrt(Math.max(0, (values.voltage * values.current) ** 2 - power ** 2)), unit: "var" },
      ]);
    }
    case "three": {
      if (!positive("voltage", "current") || !(values.powerFactor > 0 && values.powerFactor <= 1)) break;
      const apparent = Math.sqrt(3) * values.voltage * values.current;
      const power = apparent * values.powerFactor;
      return result([
        { label: "Potência ativa", value: power, unit: "W" },
        { label: "Potência aparente", value: apparent, unit: "VA" },
        { label: "Potência reativa", value: Math.sqrt(Math.max(0, apparent ** 2 - power ** 2)), unit: "var" },
      ]);
    }
    case "energy":
      if (positive("power", "hours")) return result([{ label: "Energia", value: values.power * values.hours / 1000, unit: "kWh" }]);
      break;
    case "drop":
      if (positive("current", "loopResistance", "voltage")) {
        const drop = values.current * values.loopResistance;
        return result([
          { label: "Queda de tensão", value: drop, unit: "V" },
          { label: "Queda percentual", value: drop / values.voltage * 100, unit: "%" },
        ]);
      }
      break;
    case "conversion":
      if (Number.isFinite(values.value)) {
        return result([
          { label: "W", value: values.value, unit: "W" },
          { label: "kW", value: values.value / 1000, unit: "kW" },
          { label: "CV (aprox.)", value: values.value / 735.49875, unit: "CV" },
        ]);
      }
      break;
  }
  return [];
}

export function quoteTotals(
  lines: { quantity: number; unitPrice: number }[],
  vatRate: number,
) {
  const subtotalCents = lines.reduce(
    (sum, line) => sum + Math.round(line.quantity * line.unitPrice * 100),
    0,
  );
  const vatCents = Math.round(subtotalCents * vatRate / 100);
  return { subtotalCents, vatCents, totalCents: subtotalCents + vatCents };
}
