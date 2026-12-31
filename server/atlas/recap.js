/* The last seven days on one screen: what went out, what got done, who heard from
   you, and what the next seven already hold. A line only turns up if there is
   something to say, so a quiet week is a short page. */
import { addDays, cents, daysBetween, isDay, num, readable, sum } from "./days.js";
import { plans } from "./calendar.js";
import { catNames } from "./money.js";
import { weekView } from "./projects.js";

const mid = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

export function recapView(d, today, tz = 0) {
  const from = addDays(today, -6), inside = (on) => isDay(on) && on >= from && on <= today;
  const out = (d.txns || []).filter((t) => t.kind === "out" && isDay(t.date) && t.date <= today), mine = out.filter((t) => t.date >= from);
  /* up to eight weeks before this one, and only those the bank was already watching */
  const weeks = Array(8).fill(0), first = out.reduce((a, t) => (t.date < a ? t.date : a), today), whole = Math.min(8, Math.floor((daysBetween(first, from) || 0) / 7));
  for (const t of out) { const i = Math.floor((daysBetween(t.date, from) - 1) / 7); if (i >= 0 && i < 8) weeks[i] += num(t.amount); }
  const big = mine.reduce((a, t) => (!a || num(t.amount) > num(a.amount) ? t : a), null), names = catNames(d);
  const h = (d.history || []).filter((x) => isDay(x.date) && x.date <= today).sort((a, b) => a.date.localeCompare(b.date)), net = (x) => num(x.nw ?? num(x.assets) - num(x.debts)), was = h.filter((x) => x.date <= from).at(-1), is = h.at(-1);
  const W = weekView(d, today, tz), on = new Map();
  for (const x of W.days) for (const [n] of x.what) if (n) on.set(n, (on.get(n) || 0) + 1);
  const sent = (d.career?.apps || []).filter((a) => a.status !== "Target" && inside(a.dateApplied));
  const kept = (d.life?.habits || []).map((x) => ({ n: x.n, k: Array.from({ length: 7 }, (_, i) => (x.days?.[addDays(from, i)] ? 1 : 0)) }));
  return {
    from, to: today,
    spent: mine.length ? { v: cents(sum(mine, (t) => t.amount)), usual: whole >= 2 ? Math.round(mid(weeks.slice(0, whole))) : 0, n: mine.length, big: big && { n: readable(big.note) || names[big.catId] || "One payment", v: cents(big.amount) } } : null,
    worth: is && was && is !== was ? cents(net(is) - net(was)) : null,
    done: W.total ? { n: W.total, on: [...on].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n) } : null,
    sent: sent.length ? { n: sent.length, co: sent.slice(0, 3).map((a) => String(a.company || "")).filter(Boolean) } : null,
    kept: kept.some((x) => x.k.some(Boolean)) ? kept : null,
    next: plans(d, addDays(today, 1), addDays(today, 7), today).filter((e) => e.k !== "money").slice(0, 5).map((e) => ({ on: e.on, at: e.at || "", t: e.t })),
  };
}
