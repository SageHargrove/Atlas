/* A question in your own words, answered from your own numbers. What goes out is
   a summary made here: names, days and amounts. Never a bank token, an account
   number, an address, or the file itself. */
import { dates } from "../../client/rules/repeat.js";
import { stageOf, STAGES } from "./career.js";
import { addDays, cents, isDay, month, num, readable } from "./days.js";
import { owing, DEBT } from "./loans.js";
import { bills, paydays } from "./money.js";
import { saved } from "./saving.js";
import { shape } from "./shape.js";

const WORK = /\b(job|jobs|resume|career|interview|offer|salary|apply|applying|applied|hiring|recruiter|intern|cert|certs)\b/i;
export function askPrompt(raw, q, today, past = []) {
  const d = shape(raw);
  const cat = Object.fromEntries((d.cats || []).map((c) => [c.id, c.name])), by = {}, work = WORK.test(q), real = (d.txns || []).filter((t) => isDay(t.date) && t.date <= today && (t.kind === "in" || t.kind === "out"));
  for (const t of real) {
    const m = (by[month(t.date)] ||= { in: 0, out: 0, by: {} }), v = num(t.amount);
    m[t.kind] = Math.round(m[t.kind] + v);
    if (t.kind === "out") { const c = cat[t.catId] || "Not sorted"; m.by[c] = Math.round((m.by[c] || 0) + v); }
  }
  const recent = real.filter((t) => t.date > addDays(today, -150)).sort((a, b) => b.date.localeCompare(a.date)).map((t) => [t.date, t.kind === "in" ? cents(t.amount) : -cents(t.amount), readable(t.note).slice(0, 28), cat[t.catId] || ""]);
  const data = {
    today,
    accounts: (d.accounts || []).map((a) => ({ name: a.name, kind: a.type, ...(DEBT.includes(a.type) ? { owed: owing(a, today) } : { has: cents(a.balance) }) })),
    limits: Object.fromEntries((d.cats || []).filter((c) => num(c.limit)).map((c) => [c.name, num(c.limit)])),
    saving: (d.goals || []).map((g) => ({ for: g.name, target: num(g.target), has: cents(saved(d, g)), monthly: num(g.monthly), by: g.deadline || null })),
    bills: bills(d, today, 45).map((b) => ({ name: b.n, amount: b.v, due: b.on, paid: b.paid })), paydays: paydays(d, today, addDays(today, 45)).map((p) => [p.on, p.v]),
    takeHomeMonthly: num(d.settings?.incomeMonthly) || null, months: Object.fromEntries(Object.entries(by).sort().slice(-12)),
    projects: (d.work?.projects || []).filter((p) => p.status !== "done").map((p) => ({ name: p.name, next: p.next || "" })).slice(0, 12),
    coming: (d.events || []).flatMap((e) => dates(e, today, addDays(today, e.repeat ? 14 : 400)).map((on) => [on, e.time || "", e.title])).sort((a, b) => a[0].localeCompare(b[0])).slice(0, 24),
    jobs: (d.career?.apps || []).filter((a) => stageOf(a) > 0).slice(0, 40).map((a) => ({ company: a.company, role: a.role, at: STAGES[stageOf(a)], next: a.nextDate || null, city: a.city || "" })),
    ...(work ? { resume: String(d.career?.settings?.resume || "").slice(0, 4000) } : {}),
  };
  /* the details are what gives way when there is a lot of it */
  let rows = recent.slice(0, work ? 50 : 220), body = "";
  do { body = JSON.stringify({ ...data, payments: rows }); rows = rows.slice(0, Math.floor(rows.length * 0.7)); } while (body.length > 19000 && rows.length > 5);
  const said = past.slice(-3).map((x) => "Q: " + String(x.q).slice(0, 300) + "\nA: " + String(x.a).slice(0, 900)).join("\n");
  return "You are Atlas, an app one person runs for themselves. Below is what it knows about them, as JSON. Amounts are US dollars; money moved between their own accounts is already left out.\n\n" + body + (said ? "\n\nJust before this:\n" + said : "") +
    "\n\nThey ask: " + String(q).slice(0, 500) +
    "\n\nAnswer in plain sentences, no markdown, no lists, under 90 words. Start with the answer itself. Use their real numbers and dates, and say so when the data can't tell. Do the arithmetic carefully. General information, never advice to buy or sell a particular investment.";
}
