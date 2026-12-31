/* What a salary turns into by the time it reaches you.

   Federal, payroll tax and a typical state bite, as one blended effective rate
   by income band. Not a tax engine: the tax estimate is the tax engine. A rough
   rate applied the same way to both sides of a comparison leaves the difference
   intact, and the difference is the question. */
export function takeHome(gross) {
  const g = Number(gross) || 0;
  if (g <= 0) return 0;
  const rate = g < 45000 ? 0.19 : g < 70000 ? 0.23 : g < 100000 ? 0.26 : g < 160000 ? 0.30 : g < 250000 ? 0.34 : 0.38;
  return g * (1 - rate);
}

/* The middle month, so one odd one can't set the baseline. */
export function median(list) {
  const v = list.filter((x) => x > 0).sort((a, b) => a - b), n = v.length;
  return !n ? 0 : n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
}

/* One month of a job: what lands, what the life you live now costs in that
   city, and what is left. Spending travels with you, so it is scaled by the
   cost of living there against the cost of living here. */
export function aMonth({ base, bonusPct = 0, col = 100 }, { spend = 0, homeCol = 100 } = {}) {
  const b = Number(base) || 0, lands = takeHome(b * (1 + (Number(bonusPct) || 0) / 100)) / 12, there = spend * ((Number(col) || 100) / (Number(homeCol) || 100));
  return { lands, there, left: lands - there };
}
