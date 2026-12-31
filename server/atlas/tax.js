/* Tax on money nobody took tax out of. Federal only and an estimate: the point
   is the date and roughly how much, so April is not a surprise. */
import { estimateTax, suggestSources } from "../../client/rules/taxMath.js";
import { cents, num, sum } from "./days.js";

/* Until the return is due, last year is still the one that matters. */
export const taxYear = (today) => (today.slice(5) <= "04-15" ? +today.slice(0, 4) - 1 : +today.slice(0, 4));

/* Where money came from: what the deposits say, and what you said about it.
   A deposit that keeps coming keeps counting, so the larger of what was written
   down and what has arrived is the one to go by. */
export function sources(d, year) {
  const t = d.tax || {}, seen = suggestSources(d.txns || [], year), told = !t.year || +t.year === year ? t.sources || [] : [], known = new Set(told.map((s) => s.id));
  return [...told.map((s) => ({ id: s.id, label: s.label, type: s.type, withheld: num(s.withheld), amount: Math.max(num(s.amount), num(seen.find((x) => x.key === s.id)?.amount)) })),
    ...seen.filter((s) => !known.has(s.key)).map((s) => ({ id: s.key, label: s.label, type: s.type, withheld: 0, amount: s.amount }))];
}

export function taxView(d, today) {
  const year = taxYear(today), t = d.tax || {}, l = sources(d, year), of = (k) => l.filter((s) => s.type === k), mine = sum(of("se"), (s) => s.amount);
  const e = estimateTax({ w2: sum(of("w2"), (s) => s.amount), w2Withheld: sum(of("w2"), (s) => s.withheld), se: mine, seExpenses: num(t.seExpenses), filing: t.filing || "single",
    deduction: t.deduction === "" || t.deduction == null ? null : num(t.deduction), extraWithheld: num(t.paidAlready) });
  /* A paycheck had its own tax taken out, whether or not you typed how much. When
     you didn't, what is owed is what the untaxed part adds on top of it. */
  const without = estimateTax({ w2: sum(of("w2"), (s) => s.amount), filing: t.filing || "single", deduction: t.deduction === "" || t.deduction == null ? null : num(t.deduction) });
  const paid = num(t.paidAlready), typed = of("w2").some((s) => s.withheld > 0), owed = Math.max(0, cents(typed ? e.balance : e.totalTax - without.totalTax - paid));
  const due = [[year + "-04-15"], [year + "-06-15"], [year + "-09-15"], [year + 1 + "-01-15"]].map(([on]) => on).filter((on) => on >= today), back = year + 1 + "-04-15";
  /* a thousand dollars is where they expect it in parts instead of all in April */
  const parts = owed >= 1000 && due.length > 0;
  return { any: mine > 0 || of("unknown").length > 0, year, on: cents(mine), owed, paid, aside: Math.round(e.setAside * 100), next: owed ? { on: parts ? due[0] : back, v: parts ? Math.ceil(owed / due.length) : Math.ceil(owed), last: !parts } : null,
    sources: l.map((s) => ({ id: s.id, n: s.label, v: cents(s.amount), k: s.type })), ask: of("unknown").length };
}
