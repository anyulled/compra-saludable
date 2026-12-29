const loadHighs = require("highs");
const { isFeasibleSolution } = require("./optimizer-feasibility.cjs");

async function optimize(data, internal = {}) {
  const { optimizeWithSolver } = await import("./optimizer-core.mjs");
  return optimizeWithSolver(data, loadHighs, internal);
}

module.exports = { optimize, isFeasibleSolution };
