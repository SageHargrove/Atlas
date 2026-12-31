/* Where the next dollar does the most, in the order most people are taught it,
   with your own numbers in it. It is a rule of thumb and says so on the page. */
import { median } from "../../client/rules/offerMath.js";
import { loansView } from "./loans.js";
import { cents, month, num, sum } from "./days.js";

/* the things a bad month doesn't let you skip */
const MUST = /rent|mortgage|hous|utilit|grocer|food|transport|\bgas\b|fuel|health|medic|insur|loan|child|phone|internet/i;
/* over this, paying it off beats what a market is expected to do */
const DEAR = 8;

/* What a month of only those comes to. */
export function must(d, today) {
  const ids = new Set((d.cats || []).filter((c) => MUST.test(c.name)).map((c) => c.id)), by = {};
  for (const t of d.txns || []) if (t.kind === "out" && t.date && month(t.date) < month(today) && (!ids.size || ids.has(t.catId))) by[month(t.date)] = (by[month(t.date)] || 0) + num(t.amount);
  return Math.round(median(Object.values(by).filter((v) => v > 0)));
}

export function orderView(d, today) {
  const s = d.settings || {}, months = Math.max(1, Math.min(24, Math.round(num(s.efMonths)) || 3)), need = must(d, today), want = need * months;
  const cash = cents(sum((d.accounts || []).filter((a) => ["Checking", "Savings / HYSA", "Cash"].includes(a.type)), (a) => a.balance));
  const dear = loansView(d, today).filter((x) => (x.t === "Credit card" ? !s.cardsPaid : x.rate >= DEAR)).map((x) => ({ n: x.n, bal: x.bal, rate: x.rate, card: x.t === "Credit card" }));
  const match = ["all", "some", "none"].includes(s.match) ? s.match : "";
  const steps = [...(match === "none" ? [] : [{ k: "match", done: match === "all" }]), { k: "dear", done: !dear.length }, { k: "cushion", done: want > 0 && cash >= want }, { k: "later", done: false }, { k: "rest", done: false }];
  return { steps, at: steps.findIndex((x) => !x.done), match, dear, cash, months, need, want, clears: !!s.cardsPaid };
}
