/* Money: bills, limits, goals, loans, what you hold and what you owe in tax. */
import { normMerchant } from "../../../client/rules/subscriptions.js";
import { autoCategorize, buildMerchantMemory, classifyKind, splitByRules } from "../../bank.js";
import { cents, daysBetween, isDay, num } from "../days.js";
import { DEBT } from "../loans.js";
import { shape } from "../shape.js";
import { sources, taxYear } from "../tax.js";
import { between, day, drop, find, id, list, money, no, obj, optional, plain, room, text } from "./tools.js";

export const KINDS = ["Checking", "Savings / HYSA", "401k", "IRA / Roth", "Brokerage", "Crypto", "Real estate / Home", "Other asset", ...DEBT];
const symbol = (v) => { const s = String(v ?? "").trim().toUpperCase(); return /^[A-Z0-9.^-]{1,10}$/.test(s) ? s : no("A symbol looks like VTI."); };
const invest = (d) => { const i = obj(d, "invest"); list(i, "holdings"); list(i, "watch"); return i; };

export default {
  bill(d, a) {                                              // tick one off, or take the tick back
    const [r] = String(a.key || "").split("@"), on = String(a.key || "").split("@")[1];
    find(list(d, "recurring"), r); day(on);
    const paid = obj(d, "paid"); paid[a.key] = !!a.paid;
    for (const k of Object.keys(paid)) if (daysBetween(k.split("@")[1] || on, on) > 120) delete paid[k];
  },
  addBill(d, a) {
    const n = text(a.n, 60, "what it is"), v = money(a.v), dd = Math.round(num(a.day));
    if (!(dd >= 1 && dd <= 31)) no("Which day of the month?");
    const cat = (d.cats || []).find((c) => c.name.toLowerCase() === n.toLowerCase());
    room(list(d, "recurring"), 100).push({ id: id(), name: n, catId: cat?.id || "", amount: v, day: dd, freq: a.yearly ? "y" : "m", month: Math.min(12, Math.max(1, Math.round(num(a.month)) || 1)), watch: true });
  },
  editBill(d, a) {
    const b = find(list(d, "recurring"), a.id);
    if (a.n !== undefined) b.name = text(a.n, 60, "what it is");
    if (a.v !== undefined) b.amount = money(a.v);
    if (a.day !== undefined) { const dd = Math.round(num(a.day)); if (!(dd >= 1 && dd <= 31)) no("Which day of the month?"); b.day = dd; }
  },
  dropBill(d, a) { drop(d, "recurring", a.id); },
  cut(d, a, today) {                                        // say you are letting a charge go, and have it watched
    const k = normMerchant(optional(a.key, 200)) || no("Which one?"), cuts = obj(d, "cuts");
    if (a.cut) cuts[k] = { on: today, n: optional(a.n, 60) || k, v: cents(a.v) }; else delete cuts[k];
  },
  /* ---------- payments ---------- */
  addPay(d, a, today) {                                     // cash, or anything else no bank saw
    const on = a.on ? day(a.on) : today, c = !a.in && a.cat ? find(list(d, "cats"), a.cat) : null;
    if (on > today) no("Pick a date that isn't in the future.");
    room(list(d, "txns"), 60000).push({ id: id(), date: on, kind: a.in ? "in" : "out", amount: money(a.v), note: text(a.n, 80, "what it was"), catId: c ? c.id : "", accountId: "", kindSet: true });
  },
  pay(d, a) {                                               // put one right: where it belongs, or that it was only you moving money
    const t = find(list(d, "txns"), a.id);
    if (a.kind !== undefined) { if (!["in", "out", "xfer"].includes(a.kind)) no("Money comes in, goes out, or moves."); t.kind = a.kind; t.kindSet = true; if (a.kind !== "out") t.catId = ""; }
    if (a.cat === undefined) return;
    const c = a.cat === "" ? null : find(list(d, "cats"), a.cat), k = normMerchant(t.note), more = a.all && k ? d.txns.filter((x) => x !== t && x.kind === "out" && normMerchant(x.note) === k && x.catId !== a.cat) : [];
    for (const x of [t, ...more]) x.catId = c ? c.id : "";
    return more.length ? more.length + (more.length === 1 ? " other moved" : " others moved") + " to " + (c ? c.name : "unsorted") + "." : null;
  },
  dropPay(d, a) {
    if (find(list(d, "txns"), a.id).tellerId) no("That came from your bank and can't be removed. Mark it as a transfer to stop counting it.");
    drop(d, "txns", a.id);
  },

  /* a file from the bank, already read by the page. The same file twice adds nothing:
     each day, name and amount is only ever there as often as the file has it */
  bankFile(d, a, today) {
    let x = a.acc ? find(list(d, "accounts"), a.acc) : null;
    if (x?.tellerId) no("That account already comes from your bank.");
    const l = (Array.isArray(a.l) ? a.l : []).slice(0, 10000).filter((q) => q && isDay(q.on) && q.on <= today && Math.abs(num(q.v)) > 0 && Math.abs(num(q.v)) < 1e8);
    if (!l.length) no("No transactions found in that file.");
    if (!x) { x = { id: id(), name: "Checking", type: "Checking", balance: 0, rate: "" }; room(list(d, "accounts"), 80).push(x); }
    const T = list(d, "txns"), key = (on, n, v) => on + "|" + cents(Math.abs(v)) + "|" + String(n).toLowerCase(), had = new Map(), mem = buildMerchantMemory(T, d.cats); let n = 0;
    for (const t of T) if (t.accountId === x.id && (t.was || !t.splitOf)) { const k = t.was || key(t.date, t.note, t.amount); had.set(k, (had.get(k) || 0) + 1); }
    for (const q of l) {
      const v = num(q.v) * (a.flip ? -1 : 1), note = optional(q.n, 60), k = key(q.on, note, v);
      if (had.get(k)) { had.set(k, had.get(k) - 1); continue; }
      const kind = classifyKind(v, x.type, note);
      const row = { id: id(), accountId: x.id, date: q.on, kind, amount: cents(Math.abs(v)), note, catId: kind === "out" ? autoCategorize(note, d.cats, mem, Math.abs(v)) : "", ...(kind === "xfer" ? { dir: v < 0 ? -1 : 1 } : {}) };
      /* a split payment remembers the line it came from, so the same file again finds it */
      const parts = splitByRules(row, d.settings?.splitRules); if (parts) parts[0].was = k;
      room(T, 60000).push(...(parts || [row])); n++;
    }
    return n ? n + (n === 1 ? " transaction" : " transactions") + " added" + (l.length > n ? ", " + (l.length - n) + " already here" : "") : "Those are all here already";
  },
  /* one payment that is really two things, split every time it comes in */
  addSplit(d, a) {
    const A = find(list(d, "cats"), a.cat), B = find(list(d, "cats"), a.rest); if (A === B) no("Pick two different categories.");
    room(list(obj(d, "settings"), "splitRules"), 30).push({ id: id(), match: text(a.n, 60, "the name on the payment"), minAmount: 0, parts: [{ catId: A.id, amount: money(a.v), label: A.name }], remainderCatId: B.id });
  },
  dropSplit(d, a) { const l = list(obj(d, "settings"), "splitRules"), i = Math.round(num(a.i)); if (!l[i] || l[i].match !== a.n) no("Already removed.", 404); l.splice(i, 1); },

  /* ---------- what it gets sorted into ---------- */
  addCat(d, a) {
    const n = text(a.n, 40, "a name"), l = list(d, "cats");
    if (l.some((c) => String(c.name || "").toLowerCase() === n.toLowerCase())) no("That name is already used.");
    room(l, 60).push({ id: id(), name: n, limit: a.v ? money(a.v) : 0 });
  },
  cat(d, a) { find(list(d, "cats"), a.id).name = text(a.n, 40, "a name"); },
  dropCat(d, a) { drop(d, "cats", a.id); for (const k of ["txns", "recurring"]) for (const x of list(d, k)) if (x.catId === a.id) x.catId = ""; },
  limits(d, a) { for (const [k, v] of (Array.isArray(a.l) ? a.l : []).slice(0, 60)) find(list(d, "cats"), k).limit = between(v, 0, 1e6); },
  limit(d, a) { const c = find(list(d, "cats"), a.cat); c.limit = Math.max(0, Math.min(1e6, cents(a.v))); },
  sort(d, a) {                                              // put one payment, and every unsorted one like it, where it belongs
    const t = find(list(d, "txns"), a.txn), c = find(list(d, "cats"), a.cat), k = normMerchant(t.note); let n = 0;
    for (const x of d.txns) if (x === t || (k.length >= 3 && x.kind === "out" && !x.catId && normMerchant(x.note) === k)) { x.catId = c.id; n++; }
    return n > 1 ? n + " like it went to " + c.name + " too." : null;
  },

  /* ---------- putting money away ---------- */
  addSave(d, a) {
    const tied = a.from ? find(list(d, "accounts"), a.from).id : "";
    room(list(d, "goals"), 40).push({ id: id(), name: text(a.n, 60, "what it is for"), target: money(a.v, 1e8), current: tied ? 0 : between(a.has, 0, 1e8), accountId: tied, monthly: between(a.monthly, 0, 1e6), deadline: a.by ? day(a.by) : "" });
  },
  save(d, a) {                                              // put some in, or change what it is
    const g = find(list(d, "goals"), a.id);
    if (a.put !== undefined) { if (g.accountId) no("That goal tracks an account balance."); g.current = Math.max(0, cents(num(g.current) + plain(a.put))); }
    if (a.n !== undefined) g.name = text(a.n, 60, "what it is for");
    if (a.has !== undefined) { if (g.accountId) no("That goal tracks an account balance."); g.current = between(a.has, 0, 1e8); }
    if (a.v !== undefined) g.target = money(a.v, 1e8);
    if (a.monthly !== undefined) g.monthly = between(a.monthly, 0, 1e6);
    if (a.by !== undefined) g.deadline = a.by === "" ? "" : day(a.by);
  },
  dropSave(d, a) { drop(d, "goals", a.id); },
  addWant(d, a) { room(list(d, "purchases"), 60).push({ id: id(), name: text(a.n, 60, "what it is"), cost: money(a.v, 1e7), by: "", monthly: 0 }); },
  dropWant(d, a) { drop(d, "purchases", a.id); },

  /* ---------- accounts ---------- */
  addAccount(d, a) {
    if (!KINDS.includes(a.t)) no("Pick an account type.");
    room(list(d, "accounts"), 80).push({ id: id(), name: text(a.n, 60, "a name"), type: a.t, balance: between(a.v, 0, 1e9), rate: "" });
  },
  account(d, a, today) {
    const x = find(list(d, "accounts"), a.id);
    if (a.n !== undefined) x.name = text(a.n, 60, "a name");
    if (a.t !== undefined) { if (!KINDS.includes(a.t)) no("Pick an account type."); x.type = a.t; x.typeSet = true; if (DEBT.includes(a.t)) x.balance = Math.abs(num(x.balance)); }
    if (a.v !== undefined) { if (x.tellerId) no("That balance comes from your bank."); x.balance = between(a.v, 0, 1e9); if (DEBT.includes(x.type)) x.balanceOn = today; }
    if (a.rate !== undefined) { const r = a.rate === "" ? "" : plain(a.rate); if (r > 60 || r < 0) no("Interest is a number from 0 to 60."); x.rate = r; }
    if (a.pay !== undefined) x.minPay = a.pay === "" ? "" : between(a.pay, 0, 1e6);
    if (a.from !== undefined) x.principal = a.from === "" ? "" : between(a.from, 0, 1e8);
    if (a.start !== undefined) x.startDate = a.start === "" ? "" : day(a.start);
    if (a.term !== undefined) x.termMonths = a.term === "" ? "" : Math.round(between(a.term, 1, 480));
  },
  dropAccount(d, a) {
    if (find(list(d, "accounts"), a.id).tellerId) no("That account comes from your bank. Disconnect the bank to remove it.");
    drop(d, "accounts", a.id);
  },

  /* ---------- investments ---------- */
  addHolding(d, a) {                                        // the same symbol again replaces what was there
    const s = symbol(a.s), n = plain(a.shares), l = invest(d).holdings, had = l.find((h) => h.symbol === s);
    if (!(num(String(a.shares ?? "").replace(/,/g, "")) > 0)) no("How many shares?");
    if (had?.src === "simplefin") no("That holding comes from your brokerage.");
    const row = { id: had?.id || id(), symbol: s, shares: num(String(a.shares).replace(/,/g, "")) || n, cost: between(a.cost, 0, 1e9) };
    if (had) Object.assign(had, row); else room(l, 200).push(row);
  },
  dropHolding(d, a) { drop(invest(d), "holdings", a.id); },
  watch(d, a) { const l = invest(d).watch, s = symbol(a.s); if (a.off) d.invest.watch = l.filter((x) => x !== s); else if (!l.includes(s)) room(l, 40).push(s); },

  /* ---------- tax ---------- */
  tax(d, a, today) {
    const year = taxYear(today), t = obj(d, "tax");
    /* the first word about it writes down what the deposits already said */
    if (!Array.isArray(t.sources) || Number(t.year) !== year) { t.sources = sources(shape(d), year); t.year = year; }
    if (a.id !== undefined) { if (!["w2", "se", "none", "unknown"].includes(a.k)) no("Was tax taken out of it?"); (list(t, "sources").find((x) => x.id === a.id) || no("That item no longer exists. Refresh the page.", 404)).type = a.k; }
    if (a.paid !== undefined) t.paidAlready = between(a.paid, 0, 1e7);
  },

  /* ---------- what the sums start from ---------- */
  setting(d, a) {
    const s = obj(d, "settings");
    if (a.lands !== undefined) s.incomeMonthly = between(a.lands, 0, 1e6);
    if (a.living !== undefined) obj(obj(d, "career"), "settings").homeCol = between(a.living, 40, 400);
    if (a.growth !== undefined) s.expReturn = between(a.growth, 0, 15);
    if (a.months !== undefined) s.efMonths = Math.round(between(a.months, 1, 24));
    if (a.match !== undefined) s.match = ["all", "some", "none"].includes(a.match) ? a.match : "";
    if (a.clears !== undefined) s.cardsPaid = !!a.clears;
  },
};
