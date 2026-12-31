/* One field that looks through everything. Plain matching on purpose: every word
   you type has to start a word in there, or failing that be in there somewhere.
   The only clever parts are that it knows what "last month" means and doesn't
   mind being asked in a sentence. */
import { billName, DEBT, payment } from "./money.js";
import { STAGES, stageOf } from "./career.js";
import { plans } from "./calendar.js";
import { addDays, cents, isDay, num, readable, sum } from "./days.js";
import { owing } from "./loans.js";
import { saved } from "./saving.js";
import { shape } from "./shape.js";
import { span } from "./span.js";

const WHERE = ["on your list", "sent", "talking", "interviewing", "offer"];
/* "how much did I spend on food" is a question about food */
const ASKS = /^(?:how (?:much|many)|what|whats|what's|show me|where|when)\b|\bspen[dt]\b/, FILL = new Set("how much many did do does i we you have has had spend spent spending on at for the a an my our what whats what's was were is are of total all pay paid to in from and show me where when go went".split(" "));
/* nobody calls a budget "food", but that is what they ask about */
const ALSO = { food: ["groceries", "eating", "dining", "restaurant"], subs: ["subscription"], eating: ["dining", "restaurant"] };
/* what isn't a thing you own but is still something you go looking for */
const SETUP = [["bank connect sync simplefin accounts", "Your bank", "connect or refresh", "bank"], ["alerts notifications push phone", "Notifications", "", "alerts"], ["password passkey security sign in out log recovery codes", "Security", "password, passkeys, sign out", "door"], ["old new look front first open default", "Default version", "", "front"], ["job email mail gmail inbox import claude paste", "Job emails", "update Career from your inbox", "mail"], ["phone calendar ics subscribe import classes schedule google apple", "Calendar sync", "add to phone, or import", "cal"], ["backup download export data csv json", "Your data", "download everything", "data"], ["income take home pay salary return settings", "Income and returns", "used for budgets and projections", "sums"]];

export function find(raw, q, today, max = 24) {
  const d = shape(raw);
  const asked = String(q || "").toLowerCase().replace(/[?!,.]+(?=\s|$)/g, " "), when = span(asked, today), text = (when ? when.rest : asked).replace(/[$,]/g, "").trim();
  let w = text.split(/\s+/).filter(Boolean);
  if (ASKS.test(text)) w = w.filter((x) => !FILL.has(x));
  w = w.slice(0, 6);
  if (!when && w.join("").length < 2) return { hits: [], paid: null };
  const said = w.join(" "), at = (loose) => (...s) => { const h = " " + s.join(" ").toLowerCase().replace(/[^\p{L}\p{N}.+]+/gu, " "); return w.every((x) => [x, ...(ALSO[x] || [])].some((y) => h.includes((loose ? "" : " ") + y))); };
  const r = look(d, at(false), today, max, said, when);
  return r.hits.length || !w.length ? r : look(d, at(true), today, max, said, when);
}
function look(d, has, today, max, said, when) {
  const hits = [], put = (k, t, s, go, more = {}) => hits.push({ k, t: String(t).slice(0, 120), s: s || "", go, ...more });
  const cat = Object.fromEntries((d.cats || []).map((c) => [c.id, c.name]));

  /* with a time in it, it is about what happened then and not about what there is */
  const days = when ? [when.from, when.to] : [addDays(today, -60), addDays(today, 400)];
  /* a class is one thing to find, not forty: the next one, or the last if it is over */
  const reps = new Map(), all = plans(d, days[0], days[1], today).filter((e) => e.k !== "money" && (when || e.k !== "bday") && has(e.t));
  for (const e of all) if (e.rep && !(reps.get(e.own)?.on >= today)) reps.set(e.own, e);
  for (const e of all.filter((x) => !x.rep || reps.get(x.own) === x)) put(e.k === "due" ? "deadline" : e.k === "bday" ? "birthday" : "plan", e.t, "", e.k === "due" ? "calendar/deadlines" : e.k === "bday" ? "calendar/birthdays" : "calendar/month", { on: e.on, at: e.at });
  if (when) return pays(d, has, max, said, when, hits, cat);

  for (const a of d.accounts || []) if (has(a.name, a.type)) put("account", a.name || a.type, DEBT.includes(a.type) ? "owed" : a.type, "money/worth", { v: DEBT.includes(a.type) ? owing(a, today) : cents(a.balance) });
  for (const g of d.goals || []) if (has(g.name, "saving goal")) put("saving", g.name, "of $" + Math.round(num(g.target)).toLocaleString("en-US"), "money/keep", { v: cents(saved(d, g)) });
  for (const p of d.purchases || []) if (has(p.name, "want")) put("want", p.name, "", "money/month", { v: cents(p.cost) });
  for (const h of d.invest?.holdings || []) if (has(h.symbol, "holding investment shares")) put("holding", h.symbol, num(h.shares) + " shares", "money/growing");
  for (const r of d.recurring || []) if (has(billName(d, r), "bill")) put("bill", billName(d, r), r.freq === "y" ? "once a year" : "on the " + r.day + (["th", "st", "nd", "rd"][r.day % 10 > 3 || (r.day > 10 && r.day < 14) ? 0 : r.day % 10]), "money/bills", { v: cents(r.amount) });
  for (const c of d.cats || []) if (has(c.name)) put("budget", c.name, num(c.limit) ? "limit " + "$" + Math.round(num(c.limit)).toLocaleString("en-US") : "no limit", "money/spending", { cat: c.id });
  for (const a of d.career?.apps || []) { const s = stageOf(a); if ((s > 0 || a.link || isDay(a.nextDate)) && has(a.company, a.role, a.city)) put("application", a.company, [a.role, s < 0 ? String(a.status).toLowerCase() : WHERE[s]].filter(Boolean).join(", "), s === 4 ? "career/offer" : s > 1 ? "career/talks" : "career/road", { id: a.id, stage: Math.min(s, STAGES.length - 1) }); }
  for (const p of d.work?.projects || []) {
    if (has(p.name, p.next)) put("project", p.name, p.next ? "next: " + p.next : "", "projects/yard", { id: p.id });
    for (const t of p.tracks || []) for (const x of t.items || []) if (has(x.t || x.name)) put("step", x.t || x.name, p.name + (x.done ? ", done" : ""), "projects/yard", { id: p.id });
  }
  for (const x of d.work?.ideas || []) if (has(x.t)) put("idea", x.t, (d.work.projects || []).find((p) => p.id === x.projectId)?.name || "", "projects/ideas", { on: x.on || "" });
  const L = d.life || {};
  for (const t of L.trips || []) { if (has(t.n)) put("trip", t.n, "", "calendar/trips", { on: t.on }); for (const x of t.todo || []) if (has(x.t)) put("to do", x.t, t.n + (x.done ? ", done" : ""), "calendar/trips"); }
  for (const x of L.birthdays || []) if (has(x.n, "birthday", x.gift)) put("birthday", x.n, x.gift || "", "calendar/birthdays");
  for (const x of L.habits || []) if (has(x.n)) put("habit", x.n, "", "calendar/habits");
  for (const x of L.shelf || []) if (has(x.t)) put(x.done ? "finished" : x.k.toLowerCase(), x.t, "", "calendar/shelf");
  for (const x of L.upkeep || []) if (has(x.n)) put("upkeep", x.n, "last done", "calendar/upkeep", { on: x.last || "" });
  for (const x of d.notes || []) if (has(x.text || x.t || "")) put("note", x.text || x.t, "", "projects/ideas");
  for (const x of d.career?.settings?.wins || []) if (has(x.text)) put("win", x.text, "", "career/prep", { on: x.date || "" });
  for (const x of d.career?.settings?.certs || []) if (has(x.name, x.code)) put("certification", x.name || x.code, x.status || "", "career/prep");
  if (d.career?.settings?.resume && has("resume")) put("resume", "Your resume", "", "career/prep");
  for (const x of d.settings?.lifeEvents || []) if (has(x.text)) put("past", x.text, "", "calendar/past", { on: x.date });
  for (const x of d.work?.launchpad || []) if (has(x.text)) put("prompt", x.text, "", "projects/ideas");
  for (const x of d.housing?.options || []) if (has(x.name, x.address, "home house apartment")) put("home", x.name || x.address, "", "money/homes", { v: num(x.rent) });
  if (has("car", d.cars?.current?.make, d.cars?.current?.model)) put("car", "Your car", [d.cars?.current?.year, d.cars?.current?.make, d.cars?.current?.model].filter(Boolean).join(" ") || "not added yet", "money/car");
  for (const x of d.cars?.options || []) if (has(x.year, x.make, x.model, "car")) put("car", [x.year, x.make, x.model].filter(Boolean).join(" "), "car you're considering", "money/car", { v: num(x.price) });
  if (said.length > 2) for (const [words, t, s, part] of SETUP) if (has(words)) put("setting", t, s, "settings/" + part);

  return pays(d, has, max, said, null, hits, cat);
}

/* Payments last: there are the most of them, and what people want to know is
   usually how much it comes to. */
function pays(d, has, max, said, when, hits, cat) {
  /* the thing that goes by exactly that name is what was meant */
  const named = (h) => { const t = h.t.toLowerCase(); return !said ? 0 : t === said ? 2 : t.startsWith(said) ? 1 : 0; };
  hits.sort((a, b) => named(b) - named(a));
  const pay = (d.txns || []).filter((t) => (t.kind === "out" || t.kind === "in") && isDay(t.date) && (!when || (t.date >= when.from && t.date <= when.to)) && has(readable(t.note), t.note, cat[t.catId] || "", String(t.amount))).sort((a, b) => b.date.localeCompare(a.date));
  const out = pay.filter((t) => t.kind === "out");
  /* a whole month with nothing else said: the big ones tell you what kind of month it was */
  if (when && !said) pay.sort((a, b) => num(b.amount) - num(a.amount));
  const room = Math.max(8, max - hits.length);
  const list = hits.slice(0, max).concat(pay.slice(0, room).map((t) => { const p = payment(d, t, cat); return { k: "payment", t: p.n, s: p.c, go: "money/spending", on: p.on, v: p.v, cat: p.k, pay: p }; }));
  return { hits: list, paid: out.length > 1 || (when && out.length) ? { n: out.length, v: cents(sum(out, (t) => t.amount)), since: out[0] && [...out].sort((a, b) => a.date.localeCompare(b.date))[0].date, when: when?.say || "" } : null };
}
