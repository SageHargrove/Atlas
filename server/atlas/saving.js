/* What you are putting money away for, and what is left over to do it with. */
import { DEBT } from "./loans.js";
import { cents, daysBetween, isDay, month, nextMonth, num, sum } from "./days.js";

const MONTH = 30.44;

/* What a goal has in it: the balance of the account it is tied to, or what you
   said you put in. */
export const saved = (d, g) => num(g.accountId ? (d.accounts || []).find((a) => a.id === g.accountId)?.balance : g.current);

export function savingView(d, today) {
  const rows = (d.goals || []).filter((g) => num(g.target) > 0).map((g) => {
    const has = cents(saved(d, g)), target = cents(g.target), left = Math.max(0, cents(target - has)), monthly = cents(g.monthly), by = isDay(g.deadline) ? g.deadline : null;
    /* past a hundred years it is not a date, it is "not at this rate" */
    const ahead = left && monthly > 0 ? Math.ceil(left / monthly) : left ? null : 0, months = ahead > 1200 ? null : ahead, room = by ? Math.max(1, daysBetween(today, by) / MONTH) : null;
    return { id: g.id, n: String(g.name || "Savings").slice(0, 60), has, target, left, monthly, by, months, done: months ? nextMonth(month(today), months) : null,
      /* what it would take every month to make the date */
      need: by && left ? Math.ceil(left / room) : null, late: !!(by && left && by < today), tied: (d.accounts || []).find((a) => a.id === g.accountId)?.name || "" };
  });
  const wants = (d.purchases || []).filter((p) => num(p.cost) > 0).map((p) => ({ id: p.id, n: String(p.name || "Something").slice(0, 60), v: cents(p.cost), by: isDay(p.by) ? p.by : null }));
  return { rows, wants, kept: usual(d, today), stash: cents(sum((d.accounts || []).filter((a) => a.type === "Savings / HYSA"), (a) => a.balance)),
    from: (d.accounts || []).filter((a) => !DEBT.includes(a.type)).map((a) => ({ id: a.id, n: String(a.name || a.type).slice(0, 60) })) };
}

/* What a usual month leaves over, from the last three whole ones. */
export function usual(d, today) {
  const by = new Map();
  for (let i = 1; i <= 3; i++) by.set(nextMonth(month(today), -i), null);
  for (const t of d.txns || []) {
    const m = String(t.date || "").slice(0, 7);
    if (by.has(m) && (t.kind === "in" || t.kind === "out")) by.set(m, (by.get(m) || 0) + (t.kind === "in" ? 1 : -1) * num(t.amount));
  }
  const l = [...by.values()].filter((x) => x != null);
  return l.length ? cents(sum(l) / l.length) : 0;
}
