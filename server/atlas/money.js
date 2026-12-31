/* What the four tabs of Money show, worked out from the data file. Pure: data
   and a day in, plain numbers out. */
import { detectIncome, dailyBurn, norm } from "../../client/rules/forecast.js";
import { median } from "../../client/rules/offerMath.js";
import { detectSubscriptions, normMerchant } from "../../client/rules/subscriptions.js";
import { addDays, cents, dayIn, daysBetween, isDay, lastDay, month, nextMonth, num, readable, sum, weekday } from "./days.js";
import { investView } from "./invest.js";
import { DEBT, loansView, owing } from "./loans.js";
import { orderView } from "./order.js";
import { savingView } from "./saving.js";
import { taxView } from "./tax.js";

export { DEBT };
const LAYER = { "401k": "later", "IRA / Roth": "later", Brokerage: "invested", Crypto: "invested", "Real estate / Home": "things", "Other asset": "things" };
const DAY = 86400000;

/* Assets by what they are for. Saved with every balance snapshot, so the chart
   can show its layers instead of one line. */
export function layers(accounts) {
  const by = { cash: 0, invested: 0, later: 0, things: 0 };
  for (const a of accounts || []) if (!DEBT.includes(a.type)) by[LAYER[a.type] || "cash"] += num(a.balance);
  for (const k in by) by[k] = cents(by[k]);
  return by;
}
const debts = (accounts, today) => cents(sum((accounts || []).filter((a) => DEBT.includes(a.type)), (a) => owing(a, today)));
/* The money you actually spend from. Savings are not spending money unless
   there is nothing else. */
function pocket(d) {
  const all = d.accounts || [], checking = all.filter((a) => a.type === "Checking");
  const from = checking.length ? checking : all.filter((a) => a.type === "Savings / HYSA");
  return { ids: new Set(from.map((a) => a.id)), n: checking.length ? "Checking" : "Savings", now: cents(sum(from, (a) => a.balance)) };
}

/* ---------- bills ---------- */
const DULL = new Set(["payment", "autopay", "bill", "online", "purchase", "debit", "card", "recurring", "from", "with", "company", "bank", "transfer"]);
const words = (s) => normMerchant(s).split(" ").filter((w) => w.length >= 4 && !DULL.has(w));
export const billName = (d, r) => String(r.name || (d.cats || []).find((c) => c.id === r.catId)?.name || "Bill").slice(0, 60);

/* Has this one gone out already? Look for it in the ledger: the right amount
   within a few days, with the name or the category to go with it. The rows the
   old screen writes by itself on the due day prove nothing about the bank. */
function wentOut(d, r, on) {
  const want = num(r.amount), name = new Set(words(billName(d, r))), from = addDays(on, -6), to = addDays(on, 6);
  for (const t of d.txns || []) {
    if (!(t.date >= from && t.date <= to) || (t.kind !== "out" && t.kind !== "xfer") || t.recId) continue;
    const off = Math.abs(num(t.amount) - want), named = words(t.note).some((w) => name.has(w));
    const exact = off <= Math.max(0.01, want * 0.005);
    if ((named && off <= Math.max(2, want * 0.15)) || (exact && ((t.catId && t.catId === r.catId) || want >= 100))) return t.date;
  }
  return null;
}

/* One row per bill: the time it is due next, or the one that just passed if
   nothing shows it was paid. What you ticked yourself always wins. */
export function bills(d, today, days = 30) {
  const from = addDays(today, -5), to = addDays(today, days), out = [];
  for (const r of d.recurring || []) {
    if (!(num(r.amount) > 0)) continue;
    let cur = null;
    for (let m = month(from); m <= month(to); m = nextMonth(m)) {
      if (r.freq === "y" && (num(r.month) || 1) !== Number(m.slice(5))) continue;
      const on = dayIn(m, r.day);
      if (on < from || on > to) continue;
      const key = r.id + "@" + on, told = (d.paid || {})[key], seen = told === undefined ? wentOut(d, r, on) : null;
      const row = { key, id: r.id, n: billName(d, r), v: cents(r.amount), day: num(r.day), on, paid: told === undefined ? !!seen : !!told, seen };
      if (row.paid && on < today) continue;      // done with; the next one is the interesting one
      cur = row; break;
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.on.localeCompare(b.on) || b.v - a.v);
}

/* Every time a bill falls due between two days, for a calendar that can be turned
   to any month. One from before today only counts if something shows it was paid:
   a bill added yesterday was not owed last spring. */
export function billsIn(d, from, to, today) {
  const out = [];
  for (const r of d.recurring || []) {
    if (!(num(r.amount) > 0)) continue;
    for (let m = month(from); m <= month(to); m = nextMonth(m)) {
      if (r.freq === "y" && (num(r.month) || 1) !== Number(m.slice(5))) continue;
      const on = dayIn(m, r.day), key = r.id + "@" + on, told = (d.paid || {})[key];
      if (on < from || on > to) continue;
      const paid = told === undefined ? on <= today && !!wentOut(d, r, on) : !!told;
      if (paid || on >= addDays(today, -5)) out.push({ key, id: r.id, n: billName(d, r), v: cents(r.amount), on, paid });
    }
  }
  return out;
}
/* the paydays that already came, read from the same deposits the next ones are */
export function paidIn(d, from, to, today) {
  const src = detectIncome(d.txns || [], today), big = Math.max(0, ...src.map((s) => s.amount)), keys = new Set(src.filter((s) => s.amount >= big * 0.25).map((s) => s.key));
  return (d.txns || []).filter((t) => t.kind === "in" && isDay(t.date) && t.date >= from && t.date <= to && t.date <= today && keys.has(norm(t.note))).map((t) => ({ on: t.date, v: cents(t.amount) }));
}

/* ---------- paydays ---------- */
/* The 1st and the 15th is not "every two weeks", and counting it that way
   drifts a day or two every month until rent looks covered when it isn't. So
   when the gaps between deposits wobble, look at which days of the month they
   fall on instead. The end of the month moves; a payday on the 30th is really
   on the last day. Returns the days, or null when it is a steady every-N-days. */
export function payDays(dates) {
  const l = [...new Set(dates)].sort().slice(-8), gaps = l.slice(1).map((x, i) => daysBetween(l[i], x));
  if (l.length < 3 || !gaps.length) return null;
  const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }, dom = l.map((x) => Number(x.slice(8)));
  if (gaps.every((g) => g >= 26 && g <= 35)) return [mid(dom)];
  /* every two weeks keeps its weekday; twice a month does not */
  if (!gaps.every((g) => g >= 11 && g <= 20) || new Set(l.map(weekday)).size <= 2) return null;
  /* paid early because of a weekend, the 1st can turn up as the 30th or 31st before it */
  const early = dom.map((x) => (x >= 25 && dom.some((y) => y <= 3) ? 1 : x)), a = early.filter((x) => x <= 8), b = early.filter((x) => x > 8 && x <= 22), c = early.filter((x) => x > 22);
  const two = [a, b, c].filter((x) => x.length).map(mid);
  return two.length === 2 ? two : null;
}
/* Read from the deposits themselves. A small one that happens to repeat, like
   interest, is not what anyone means by payday. */
export function paydays(d, today, until) {
  const src = detectIncome(d.txns || [], today), big = Math.max(0, ...src.map((s) => s.amount)), out = [];
  for (const s of src) {
    if (s.amount < big * 0.25) continue;
    const last = new Date(s.last).toISOString().slice(0, 10), put = (on) => { if (on >= today && on <= until && daysBetween(last, on) > 5) out.push({ on, v: cents(s.amount), n: readable(s.name) }); };
    const dom = payDays((d.txns || []).filter((t) => t.kind === "in" && isDay(t.date) && norm(t.note) === s.key).map((t) => t.date));
    if (dom) for (let m = month(today); m <= month(until); m = nextMonth(m)) for (const k of dom) put(k >= 28 ? lastDay(m) : dayIn(m, k));
    else for (let t = s.last + s.cadence * DAY, i = 0; i < 80 && t <= Date.parse(until); t += s.cadence * DAY, i++) put(new Date(t).toISOString().slice(0, 10));
  }
  return out.sort((a, b) => a.on.localeCompare(b.on));
}

/* ---------- this month ---------- */
/* Which way a transfer went is not kept for older rows, so those are read off
   the bank's wording, and left out when it says nothing. */
function signed(t) {
  const v = num(t.amount);
  if (t.kind === "in") return v;
  if (t.kind === "out") return -v;
  if (t.dir === 1 || t.dir === -1) return v * t.dir;
  if (/\bfrom\b|deposit|received|incoming/i.test(t.note || "")) return v;
  if (/\bto\b|payment|\bp?y?mt\b|autopay|withdraw|sent|outgoing/i.test(t.note || "")) return -v;
  return 0;
}

export function monthView(d, today, back = 13, ahead = 18) {
  const p = pocket(d), due = bills(d, today), pays = paydays(d, today, addDays(today, 45));
  const pay = pays.find((x) => x.on > today) || null, until = pay ? pay.on : lastDay(month(today));
  const open = due.filter((b) => !b.paid && b.on <= until);
  const has = (g) => num(g.accountId ? (d.accounts || []).find((a) => a.id === g.accountId)?.balance : g.current);
  const aside = cents(sum((d.goals || []).filter((g) => !(num(g.target) > 0 && has(g) >= num(g.target))), (g) => g.monthly));
  const owe = cents(sum((d.accounts || []).filter((a) => a.type === "Credit card"), (a) => a.balance));
  const safe = Math.max(0, cents(p.now - sum(open, (b) => b.v) - aside));

  /* The level of the river. Behind you it is what the ledger says happened, worked
     back from today's balance. Ahead it is the bills, the paydays, and what you
     usually spend on everything else. */
  const mine = (t) => p.ids.has(t.accountId) || !t.accountId, by = {};
  for (const t of d.txns || []) if (isDay(t.date) && t.date > addDays(today, -back) && t.date <= today && mine(t)) (by[t.date] = by[t.date] || []).push(t);
  const past = []; let v = p.now;
  for (let i = 0; i <= back; i++) {
    const on = addDays(today, -i), rows = by[on] || [], out = rows.filter((t) => t.kind === "out").sort((a, b) => num(b.amount) - num(a.amount));
    past.unshift({ on, v: cents(v), spent: cents(sum(out, (t) => t.amount)), most: out[0] ? readable(out[0].note) : "", came: cents(sum(rows.filter((t) => t.kind === "in"), (t) => t.amount)) });
    v -= sum(rows, signed);
  }
  const burn = dailyBurn(d.txns || [], d.recurring || [], today), next = []; v = p.now;
  for (let i = 1; i <= ahead; i++) {
    const on = addDays(today, i);
    /* a bill that was due and never showed up is still going to go out */
    const o = due.filter((b) => !b.paid && (b.on === on || (i === 1 && b.on <= today))), inn = pays.filter((x) => x.on === on);
    v += sum(inn, (x) => x.v) - sum(o, (b) => b.v) - burn;
    next.push({ on, v: cents(v), out: o.map((b) => [b.n, b.v]), inn: inn.map((x) => [x.n, x.v]) });
  }
  const low = next.reduce((m, x) => (x.v < m.v ? x : m), next[0]);
  return { any: (d.accounts || []).some((a) => num(a.balance)) || (d.txns || []).length > 0, now: p.now, from: p.n, cash: layers(d.accounts).cash, safe, until, pay, aside, owe, burn: Math.round(burn),
    owed: cents(sum(open, (b) => b.v)), due: open.map((b) => ({ n: b.n, v: b.v, on: b.on })), past, next, low: { on: low.on, v: low.v }, soon: due.filter((b) => !b.paid).slice(0, 3) };
}

/* ---------- one payment ---------- */
/* Who got paid, and every other time they were. Reading the bank's wording is
   the slow part, so one pass over the ledger is kept until the ledger grows. */
const went = new WeakMap();
export function merchants(d) {
  const txns = d.txns || [], had = went.get(txns);
  if (had?.n === txns.length) return had.m;
  const m = new Map();
  for (const t of txns) {
    const k = t.kind === "out" && t.note ? normMerchant(t.note) : ""; if (!k) continue;
    const l = m.get(k); if (l) l.push(t); else m.set(k, [t]);
  }
  went.set(txns, { n: txns.length, m });
  return m;
}
export const catNames = (d) => Object.fromEntries((d.cats || []).map((c) => [c.id, c.name]));
/* The same in every list, with enough in it to put it right from there. */
export function payment(d, t, cat) {
  const n = readable(t.note) || cat[t.catId] || "Payment", was = String(t.note || "").replace(/\s+/g, " ").trim(), k = t.kind === "out" ? normMerchant(t.note) : "";
  return { id: t.id, on: t.date, n, v: cents(t.kind === "in" ? t.amount : -num(t.amount)), c: t.kind === "in" ? "" : cat[t.catId] || "", k: cat[t.catId] ? t.catId : "", hand: !t.tellerId,
    was: was.toLowerCase() === n.toLowerCase() ? "" : was.slice(0, 120), like: k ? merchants(d).get(k).length - 1 : 0 };
}

/* ---------- spending ---------- */
/* A number somebody would have typed: to the nearest 25, 10 or 5. */
const tidyUp = (v) => { const s = v >= 400 ? 25 : v >= 100 ? 10 : 5; return Math.round(v / s) * s; };
/* Any month, this one if you don't say. */
export function spendingView(d, today, m = month(today)) {
  const now = m === month(today), cat = catNames(d), six = Array.from({ length: 6 }, (_, i) => nextMonth(m, i - 5)), by = new Map(), sums = new Map(); let first = m;
  for (const t of d.txns || []) {
    if (t.kind !== "out" || !t.date) continue;
    const q = month(t.date), k = cat[t.catId] ? t.catId : "", i = six.indexOf(q);
    if (q < first) first = q;
    if (q === m) { const l = by.get(k); if (l) l.push(t); else by.set(k, [t]); }
    if (i >= 0) { let l = sums.get(k); if (!l) sums.set(k, (l = [0, 0, 0, 0, 0, 0])); l[i] += num(t.amount); }
  }
  const from = Math.max(0, six.indexOf(first));
  const every = [...(d.cats || []).map((c) => ({ id: c.id, n: c.name, limit: num(c.limit) })), { id: "", n: "Not sorted yet", limit: 0 }].map((c) => {
    const l = (by.get(c.id) || []).sort((a, b) => b.date.localeCompare(a.date) || num(b.amount) - num(a.amount)), all = (sums.get(c.id) || [0, 0, 0, 0, 0, 0]).slice(from).map(cents);
    /* what it usually comes to: the middle one of the whole months it shows up in,
       so one heavy month doesn't set the tone for a year */
    const whole = (now ? all.slice(0, -1) : all).filter((v) => v > 0);
    return { ...c, spent: cents(sum(l, (t) => t.amount)), count: l.length, past: all, usual: whole.length ? tidyUp(median(whole)) : 0, list: l.slice(0, 12).map((t) => payment(d, t, cat)) };
  });
  const list = every.filter((c) => c.spent > 0 || c.limit > 0).sort((a, b) => b.spent - a.spent || b.limit - a.limit);
  const last = nextMonth(m, -1), same = now ? today.slice(8) : "31";
  const before = cents(sum((d.txns || []).filter((t) => t.kind === "out" && String(t.date || "").startsWith(last) && t.date.slice(8) <= same), (t) => t.amount));
  const over = list.filter((c) => c.limit > 0 && c.spent > c.limit).sort((a, b) => (b.spent - b.limit) - (a.spent - a.limit));
  const limited = list.filter((c) => c.limit > 0);
  return { m, now, first, six: six.slice(from), list, total: cents(sum(list, (c) => c.spent)), set: cents(sum(limited, (c) => c.limit)), inSet: cents(sum(limited, (c) => c.spent)), before,
    over: over[0] ? { n: over[0].n, by: cents(over[0].spent - over[0].limit) } : null, cats: every.filter((c) => c.id).map(({ id, n, limit, usual }) => ({ id, n, limit, usual })) };
}

/* ---------- bills tab ---------- */
/* Nobody lets go of the rent. */
const KEEP = /rent|mortgage|hous|utilit|insur|loan|tax|health|medic|grocer|transport|child|school|tuition/i;
const isBill = (d, s) => (d.recurring || []).some((r) => {
  const v = num(r.amount), off = Math.abs(v - s.amount), name = new Set(words(billName(d, r)));
  return off <= Math.max(2, v * 0.15) && (off <= Math.max(0.01, v * 0.005) || words(s.name).some((w) => name.has(w)));
});
/* Charges that come back every month and are nobody's bill. Once you say you
   are letting one go it is watched: if it charges again, it says so. */
export function letGo(d, today) {
  const cuts = d.cuts || {}, seen = merchants(d);
  const row = (key, n, v, day) => {
    const l = [...(seen.get(key) || [])].sort((a, b) => a.date.localeCompare(b.date)), c = cuts[key], again = c ? l.filter((t) => t.date > addDays(c.on, 2)).pop() : null;
    return { key, n: readable(n), v: cents(v), day, first: l[0]?.date || null, last: l[l.length - 1]?.date || null, times: l.length, total: cents(sum(l, (t) => t.amount)),
      cut: c ? c.on : null, back: again ? again.date : null, gone: !!c && !again && daysBetween(c.on, today) > 35 };
  };
  const cat = catNames(d);
  const found = detectSubscriptions(d).filter((s) => cuts[s.key] || (!KEEP.test(cat[s.catId] || "") && !isBill(d, s))).map((s) => row(s.key, s.name, s.amount, s.day));
  for (const [k, c] of Object.entries(cuts)) if (!found.some((f) => f.key === k)) found.push(row(k, c.n, c.v, null));
  return found.sort((a, b) => (b.back ? 1 : 0) - (a.back ? 1 : 0) || b.v - a.v);
}
export function billsView(d, today) {
  const rows = bills(d, today);
  return { rows, left: cents(sum(rows.filter((b) => !b.paid), (b) => b.v)), drop: letGo(d, today) };
}

/* ---------- worth ---------- */
export function worthView(d, today) {
  const now = { by: layers(d.accounts), debts: debts(d.accounts, today) }, total = cents(sum(Object.values(now.by)) - now.debts);
  const last = new Map();
  for (const h of [...(d.history || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)))) if (isDay(h.date) && h.date <= today) last.set(month(h.date), h);
  const points = [], from = nextMonth(month(today), -11);
  for (let m = from; m < month(today); m = nextMonth(m)) { const h = last.get(m); if (h) points.push({ m, v: cents(h.nw ?? num(h.assets) - num(h.debts)), by: h.by || null }); }
  points.push({ m: month(today), v: total, by: now.by });
  const first = points[0], months = Math.max(1, (Number(month(today).slice(0, 4)) - Number(first.m.slice(0, 4))) * 12 + Number(month(today).slice(5)) - Number(first.m.slice(5)));
  const three = [...points].reverse().find((p) => p.m <= nextMonth(month(today), -3));
  /* with no history yet, what is left over in a usual month is the best guess at how fast it grows */
  const kept = [1, 2, 3].map((n) => nextMonth(month(today), -n)).map((m) => sum((d.txns || []).filter((t) => String(t.date || "").startsWith(m)), (t) => (t.kind === "in" ? num(t.amount) : t.kind === "out" ? -num(t.amount) : 0))).filter(Boolean);
  return { total, debts: now.debts, by: now.by, points, up: three ? { v: cents(total - three.v), m: three.m } : null,
    gain: points.length >= 3 ? cents((total - first.v) / months) : kept.length ? cents(sum(kept) / kept.length) : 0, known: points.length >= 3, rate: num(d.settings?.expReturn) || 5 };
}

/* ---------- what is where ---------- */
/* Every account by what it is for, the ones you spend from first. */
const SHELF = [["Checking", "Savings / HYSA", "Cash"], ["Brokerage", "Crypto"], ["401k", "IRA / Roth"], ["Real estate / Home", "Other asset"]];
export function accountsView(d, today) {
  const rank = (t) => { const i = SHELF.findIndex((l) => l.includes(t)); return i < 0 ? 0 : i; };
  const rows = (d.accounts || []).map((a) => ({ id: a.id, n: String(a.name || a.type || "Account").slice(0, 60), t: a.type || "", k: LAYER[a.type] || "cash", v: DEBT.includes(a.type) ? owing(a, today) : cents(a.balance), owe: DEBT.includes(a.type), hand: !a.tellerId })).filter((r) => r.v);
  return { have: rows.filter((r) => !r.owe).sort((a, b) => rank(a.t) - rank(b.t) || SHELF.flat().indexOf(a.t) - SHELF.flat().indexOf(b.t) || b.v - a.v), owe: rows.filter((r) => r.owe).sort((a, b) => b.v - a.v) };
}
/* the last few things that went in or out; moving money between your own accounts is neither */
export function latestView(d, today, n = 12) {
  const cat = catNames(d);
  return (d.txns || []).filter((t) => (t.kind === "in" || t.kind === "out") && isDay(t.date) && t.date <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, n).map((t) => payment(d, t, cat));
}
/* what came in and what went out, month by month */
export function flowView(d, today, n = 6) {
  const m0 = month(today), out = Array.from({ length: n }, (_, i) => ({ m: nextMonth(m0, i - n + 1), in: 0, out: 0 })), at = Object.fromEntries(out.map((x) => [x.m, x]));
  for (const t of d.txns || []) { const x = at[String(t.date || "").slice(0, 7)]; if (x && t.kind === "in") x.in += num(t.amount); else if (x && t.kind === "out") x.out += num(t.amount); }
  const from = out.findIndex((x) => x.in || x.out);
  return from < 0 ? [] : out.slice(from).map((x) => ({ m: x.m, in: cents(x.in), out: cents(x.out) }));
}
/* What was in the bank, day by day, worked back from what is there now. It goes
   back as far as the ledger does, up to a year. Each account keeps a short one of
   its own, and how far it has moved in a month. */
export function cashView(d, today, days = 365) {
  const cash = (d.accounts || []).filter((a) => !DEBT.includes(a.type) && (LAYER[a.type] || "cash") === "cash"), one = pocket(d).ids, only = [...one][0];
  const moves = new Map(cash.map((a) => [a.id, new Map()])); let first = today; const from = addDays(today, -days);
  for (const t of d.txns || []) {
    const m = moves.get(t.accountId || only); if (!m || !isDay(t.date) || t.date > today || t.date <= from) continue;
    if (t.date < first) first = t.date;
    m.set(t.date, (m.get(t.date) || 0) + signed(t));
  }
  const n = Math.max(0, daysBetween(first, today)), lines = cash.map((a) => { let v = num(a.balance); const l = [cents(v)], m = moves.get(a.id); for (let i = 0; i < n; i++) { v -= m.get(addDays(today, -i)) || 0; l.unshift(cents(v)); } return { id: a.id, l, still: !m.size }; });
  return { from: addDays(today, -n), line: n < 2 ? [] : Array.from({ length: n + 1 }, (_, i) => cents(sum(lines, (x) => x.l[i]))),
    each: Object.fromEntries(lines.filter((x) => !x.still && x.l.length > 6).map((x) => { const l = x.l.slice(-31), k = Math.max(1, Math.floor(l.length / 14)); return [x.id, { l: l.filter((_, i) => (l.length - 1 - i) % k === 0), ch: cents(l.at(-1) - l[0]) }]; })) };
}
/* payments that are always split, in words */
const splitsView = (d) => { const c = catNames(d); return (Array.isArray(d.settings?.splitRules) ? d.settings.splitRules : []).filter(Boolean).map((r, i) => ({ i, n: String(r.match || ""), parts: (r.parts || []).map((p) => ({ n: c[p.catId] || "Unsorted", v: num(p.amount) })), rest: c[r.remainderCatId] || "" })); };
export const moneyView = (d, today) => ({ splits: splitsView(d), month: monthView(d, today), cash: cashView(d, today), spending: spendingView(d, today), bills: billsView(d, today), worth: worthView(d, today), accounts: accountsView(d, today), latest: latestView(d, today), flow: flowView(d, today),
  loans: loansView(d, today), saving: savingView(d, today), tax: taxView(d, today), invest: investView(d), order: orderView(d, today) });
