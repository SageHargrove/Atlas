/* One calendar out of everything Atlas knows. agenda.js already gathers it for
   the old screen; this adds what only the new one has, and sorts it into the
   three things a day can hold: a plan, a deadline, or money. */
import { agenda } from "../../client/rules/agenda.js";
import { expiryOf } from "../../client/rules/certs.js";
import { birthdays } from "./birthdays.js";
import { addDays, isDay, lastDay, month, weekday } from "./days.js";
import { bills, billsIn, paidIn, paydays } from "./money.js";
import { taxView } from "./tax.js";

const KIND = { job: "plan", project: "due", own: "plan" };

export function plans(d, from, to, today) {
  const own = Object.fromEntries((d.events || []).map((e) => [e.id, e])), out = [];
  /* what you wrote down as the next step says more than "next step" does */
  const jobs = Object.fromEntries((d.career?.apps || []).map((a) => [a.id, a])), step = (e) => { const a = jobs[e.ref]; return a?.nextNote ? `${a.company}: ${a.nextNote}` : e.title.replace("interview step", "interview"); };
  /* bills and paydays come from Money's own reckoning, so a bill you ticked off
     there is ticked off here */
  for (const e of agenda({ ...d, recurring: [], txns: [] }, from, to, new Date(today)))
    out.push({ id: e.kind + ":" + e.ref + (own[e.ref]?.repeat ? ":" + e.date : ""), on: e.date, t: e.kind === "job" ? step(e) : e.title, at: e.time || "", k: e.kind === "own" && own[e.ref]?.due ? "due" : KIND[e.kind], own: e.own ? e.ref : "", ...(own[e.ref]?.repeat ? { rep: true } : {}), done: !!e.done });
  const ahead = Math.max(0, Math.round((Date.parse(to) - Date.parse(today)) / 86400000));
  for (const b of bills(d, today, Math.min(ahead, 45))) if (b.on >= from && b.on <= to) out.push({ id: "bill:" + b.key, on: b.on, t: b.n, at: "", k: "money", v: -b.v, done: b.paid });
  for (const p of paydays(d, today, to)) if (p.on >= from) out.push({ id: "pay:" + p.on, on: p.on, t: "Payday", at: "", k: "money", v: p.v });
  for (const c of d.career?.settings?.certs || []) {
    const n = c.code || c.name;
    if (c.status === "scheduled" && isDay(c.examDate) && c.examDate >= from && c.examDate <= to) out.push({ id: "exam:" + c.id, on: c.examDate, t: n + " exam", at: c.examTime || "", k: "due" });
    const x = c.status === "passed" ? expiryOf(c) : null;
    if (isDay(x) && x >= from && x <= to) out.push({ id: "renew:" + c.id, on: x, t: "Renew " + n, at: "", k: "due" });
  }
  const tax = taxView(d, today).next;
  if (tax && tax.on >= from && tax.on <= to) out.push({ id: "tax:" + tax.on, on: tax.on, t: tax.last ? "Taxes due" : "Estimated tax due", at: "", k: "due" });
  for (const t of d.life?.trips || []) if (isDay(t.on) && t.on >= from && t.on <= to) out.push({ id: "trip:" + t.id, on: t.on, t: t.n, at: "", k: "plan" });
  for (const b of birthdays(d, from, to)) out.push({ id: "bday:" + b.id + b.on, on: b.on, t: b.n + "'s birthday", at: "", k: "bday" });
  const rank = { due: 0, bday: 1, plan: 1, money: 2 };
  return out.sort((a, b) => a.on.localeCompare(b.on) || rank[a.k] - rank[b.k] || (a.at || "99").localeCompare(b.at || "99") || a.t.localeCompare(b.t));
}

/* the events you wrote yourself that turn up in these rows, as you wrote them */
const ownOf = (d, rows) => { const mine = new Set(rows.map((e) => e.own).filter(Boolean)); return Object.fromEntries((d.events || []).filter((e) => mine.has(e.id)).map((e) => [e.id, { t: e.title, on: e.date, at: e.time || "", due: !!e.due, course: e.course || "", ...(e.repeat ? { unit: e.repeat.unit, n: e.repeat.n || 1, days: e.repeat.days || [], until: e.repeat.until || "" } : {}) }])); };
/* One month on whole weeks, and everything on it. Any month there is. */
export function gridView(d, today, m = month(today)) {
  const a = m + "-01", z = lastDay(m), from = addDays(a, -weekday(a)), to = addDays(z, 6 - weekday(z)), rank = { due: 0, bday: 1, plan: 1, money: 2 };
  const rows = plans(d, from, to, today).filter((e) => e.k !== "money");
  for (const b of billsIn(d, from, to, today)) rows.push({ id: "bill:" + b.key, on: b.on, t: b.n, at: "", k: "money", v: -b.v, done: b.paid });
  for (const p of [...paidIn(d, from, to, today), ...paydays(d, today, to).filter((p) => p.on >= from)]) if (!rows.some((e) => e.id === "pay:" + p.on)) rows.push({ id: "pay:" + p.on, on: p.on, t: "Payday", at: "", k: "money", v: p.v });
  rows.sort((x, y) => x.on.localeCompare(y.on) || rank[x.k] - rank[y.k] || (x.at || "99").localeCompare(y.at || "99") || x.t.localeCompare(y.t));
  const own = ownOf(d, rows); for (const e of rows) if (own[e.own]?.course) e.course = own[e.own].course;
  return { m, from, to, rows, own };
}
/* A class: when it meets, the next time it does, and what is due for it. */
function classesOf(d, today) {
  const by = new Map(); for (const e of d.events || []) if (e.course && (e.repeat ? (e.repeat.until || "9") : e.date) >= today) by.set(String(e.course), [...(by.get(String(e.course)) || []), e]);
  return [...by].map(([n, l]) => {
    const ids = new Set(l.map((e) => String(e.id))), rows = agenda({ events: l }, today, addDays(today, 200), new Date(today)).filter((e) => ids.has(String(e.ref))), due = new Set(l.filter((e) => e.due).map((e) => String(e.id)));
    const meet = l.filter((e) => e.repeat).map((e) => ({ days: e.repeat.days || [], at: e.time || "", t: e.title })), next = rows.find((e) => !due.has(String(e.ref))), left = rows.filter((e) => due.has(String(e.ref)));
    return { n, k: l.length, meet, next: next ? { on: next.date, at: next.time || "" } : null, due: left.slice(0, 40).map((e) => ({ t: e.title, on: e.date, at: e.time || "" })) };
  }).sort((a, b) => a.n.localeCompare(b.n));
}

export function calendarView(d, today) {
  const sunday = addDays(today, -weekday(today)), rows = plans(d, sunday, addDays(sunday, 41), today);
  return { from: sunday, courses: classesOf(d, today), rows, own: ownOf(d, rows), grid: gridView(d, today), far: plans(d, today, addDays(today, 400), today).filter((e) => e.k === "due" && !e.done).slice(0, 60) };
}
