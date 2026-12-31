/* What actually happened, newest first. Most of it Atlas already knows from what
   you did in it; the rest is one line at a time. Balances say where you are,
   this says how you got here. */
import { cents, isDay, num, readable } from "./days.js";
import { merchants } from "./money.js";

const usd = (n) => "$" + Math.round(Math.abs(n)).toLocaleString("en-US");
/* round numbers people notice passing */
const MARKS = [1000, 5000, 10000, 25000, 50000, 75000, 100000, 150000, 200000, 250000, 500000, 750000, 1000000];

export function pastView(d, today, max = 80) {
  const out = [], put = (on, t, k, more = {}) => { if (isDay(on) && on <= today && t) out.push({ id: k + "|" + on + "|" + out.length, on, t: String(t).slice(0, 200), k, ...more }); };
  for (const e of d.settings?.lifeEvents || []) put(e.date, e.text, "mine", { id: String(e.id), mine: true });

  for (const a of d.accounts || []) if (num(a.principal) > 0) put(a.startDate, `Borrowed ${usd(num(a.principal))}${a.rate ? ` at ${num(a.rate)}%` : ""} for ${/loan/i.test(a.name || "") ? "the " + String(a.name).toLowerCase() : a.name || "a loan"}`, "money");
  /* a big one is only a story if it isn't every month */
  for (const l of merchants(d).values()) if (l.length <= 2) for (const t of l) if (num(t.amount) >= 1000) put(t.date, `${usd(num(t.amount))} to ${readable(t.note)}`, "money");
  const h = (d.history || []).map((x) => ({ on: x.date, v: cents(x.nw ?? num(x.assets) - num(x.debts)) })).sort((a, b) => a.on.localeCompare(b.on));
  let top = h.length ? h[0].v : 0;
  for (const x of h.slice(1)) {
    if (top < 0 && x.v >= 0) put(x.on, "Net worth went positive", "money");
    const m = MARKS.filter((v) => v > top && v <= x.v).pop();
    if (m) put(x.on, `Net worth passed ${usd(m)}`, "money");
    top = Math.max(top, x.v);
  }

  const S = d.career?.settings || {};
  for (const a of d.career?.apps || []) if (a.status === "Offer") put(a.nextDate && a.nextDate <= today ? a.nextDate : a.dateApplied, `An offer from ${a.company}`, "career");
  for (const c of S.certs || []) if (c.status === "passed") put(c.passedDate, `Passed ${c.name || c.code}`, "career");
  for (const w of S.wins || []) put(w.date, w.text, "career");

  const name = Object.fromEntries((d.work?.projects || []).map((p) => [p.id, p.name]));
  for (const g of d.work?.goals || []) if (g.done) put(g.at || g.date, (name[g.projectId] ? name[g.projectId] + ": " : "") + g.t, "projects");
  for (const t of d.life?.trips || []) if (t.on < today) put(t.on, t.n, "calendar");
  for (const x of d.life?.shelf || []) if (x.done) put(x.done, `Finished ${x.t}`, "calendar");
  return out.sort((a, b) => b.on.localeCompare(a.on)).slice(0, max);
}
