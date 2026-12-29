function validVariableValue(name, model, value) {
  if (!Number.isFinite(value) || value < -1e-6) return false;
  const integer = name in model.ints || name in model.binaries;
  if (integer && Math.abs(value - Math.round(value)) > 1e-6) return false;
  return !(name in model.binaries) || value <= 1 + 1e-6;
}

function addColumnToTotals(model, name, value, totals) {
  for (const [key, coefficient] of Object.entries(model.variables[name])) {
    if (key !== "cost" && key in totals) totals[key] += value * coefficient;
  }
}

function calculateConstraintTotals(model, names, aliases, columns) {
  const totals = Object.fromEntries(Object.keys(model.constraints).map((key) => [key, 0]));
  for (const name of names) {
    const value = columns[aliases[name]]?.Primal;
    if (!validVariableValue(name, model, value)) return null;
    addColumnToTotals(model, name, value, totals);
  }
  return totals;
}

function boundContains(value, bound, lower) {
  const tolerance = 1e-6 * Math.max(1, Math.abs(bound));
  return lower ? value >= bound - tolerance : value <= bound + tolerance;
}

function constraintContains(value, bounds) {
  if (bounds.equal !== undefined && !boundContains(value, bounds.equal, true)) return false;
  if (bounds.equal !== undefined && !boundContains(value, bounds.equal, false)) return false;
  if (bounds.min !== undefined && !boundContains(value, bounds.min, true)) return false;
  return bounds.max === undefined || boundContains(value, bounds.max, false);
}

function constraintsContainTotals(model, totals) {
  for (const [name, bounds] of Object.entries(model.constraints)) {
    if (!constraintContains(totals[name], bounds)) return false;
  }
  return true;
}

function isFeasibleSolution(model, names, aliases, columns) {
  if (!columns) return false;
  const totals = calculateConstraintTotals(model, names, aliases, columns);
  return totals !== null && constraintsContainTotals(model, totals);
}

module.exports = { isFeasibleSolution };
