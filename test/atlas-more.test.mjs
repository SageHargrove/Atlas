/* Loans, savings, tax, investments, somewhere to live, the car, an offer, what
   you bring, and asking for things in plain words.
   Run: npm test */
import { mineActs } from "../server/atlas/mine.js";
import { board, furnished, person } from "./fixtures/person.mjs";
import { act, DO } from "../server/atlas/act.js";
import career from "../server/atlas/act/career.js";
import fill from "../server/atlas/act/fill.js";
import life from "../server/atlas/act/life.js";
import money from "../server/atlas/act/money.js";
import projects from "../server/atlas/act/projects.js";
import { mailActs } from "../server/atlas/mail.js";
import { askPrompt } from "../server/atlas/ask.js";
import { rank } from "../server/atlas/career.js";
import { find } from "../server/atlas/find.js";
import { loansView, owing } from "../server/atlas/loans.js";
import { spendingView } from "../server/atlas/money.js";
import { orderView } from "../server/atlas/order.js";
import { pastView } from "../server/atlas/past.js";
import { recapView } from "../server/atlas/recap.js";
import { savingView, usual } from "../server/atlas/saving.js";
import { shape } from "../server/atlas/shape.js";
import { span } from "../server/atlas/span.js";
import { taxView, taxYear } from "../server/atlas/tax.js";
import { view } from "../server/atlas/view.js";
import { clearAll, monthsBetween, payoff, scheduledPayment, standing } from "../client/rules/loanMath.js";
import { aMonth, median, takeHome } from "../client/rules/offerMath.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + a + ", wanted " + b); } };
const refuses = (label, f, status = 400) => { try { f(); fail++; console.log("  FAIL " + label + ": it went through"); } catch (e) { eq(label, [e.mine, e.status], [true, status]); } };
const T = "2026-12-27", near = (a, b, by = 0.02) => Math.abs(a - b) < by;
const see = (d) => view(d, { today: T, tz: 0, ranked: rank(d, board(T)) });

console.log("changes");
eq("no two of them share a name", [money, career, projects, life, fill, mailActs, mineActs].reduce((n, x) => n + Object.keys(x).length, 0), Object.keys(DO).length);

console.log("loans");
{
  const pay = scheduledPayment(20000, 6, 60);
  eq("the payment on $20,000 at 6% for five years", Math.round(pay * 100) / 100, 386.66);
  eq("and it is gone in sixty", [payoff(20000, 6, pay + 0.01).months, near(payoff(20000, 6, pay).interest, pay * 60 - 20000, 1)], [60, true]);
  eq("months only count once the day comes round", [monthsBetween("2026-01-15", "2026-12-14"), monthsBetween("2026-01-15", "2026-12-15"), monthsBetween("2027-01-01", "2026-12-15"), monthsBetween("", "2026-12-15")], [10, 11, 0, 0]);
  const s = standing({ principal: 20000, rate: 6, months: 60, start: "2025-12-27" }, T);
  eq("a year in", [s.k, near(s.bal, 16464, 3)], [12, true]);
  eq("what the statement says beats what the term implies", standing({ principal: 20000, rate: 6, months: 60, start: "2025-12-27", pay: 400 }, T).pay, 400);
  eq("without the terms there is nothing to work out", standing({ principal: 0, rate: 6, months: 60, start: "2025-12-27" }, T), null);
  const hand = { id: "l", type: "Auto loan", balance: 19000, principal: 20000, rate: 6, termMonths: 60, startDate: "2025-12-27" };
  eq("one typed in by hand keeps its own balance", near(owing(hand, T), 16464, 3), true);
  eq("one from the bank is what the bank says", owing({ ...hand, tellerId: "sf:1" }, T), 19000);
  {
    const d = { accounts: [structuredClone(hand)] }, bal = (t) => owing(d.accounts[0], t);
    act(d, { type: "account", id: "l", v: "$9,000.50" }, T);
    eq("but a balance you type off a statement is the balance", [bal(T), loansView(d, T)[0].bal], [9000.5, 9000.5]);
    eq("and it runs on from there", near(bal("2027-02-28"), 9000.5 - 2 * 386.66 + 90, 6), true);
    act(d, { type: "account", id: "l", pay: "$500", rate: "4%" }, T); eq("the payment and rate can be changed after", [loansView(d, T)[0].pay, loansView(d, T)[0].rate, loansView(d, T)[0].bal], [500, 4, 9000.5]);
    act(d, { type: "account", id: "l", v: "0" }, T); eq("and one that is paid off is gone", [bal(T), bal("2027-06-01"), loansView(d, T).length], [0, 0, 0]);
    const free = { ...hand, rate: 0, minPay: 100, balance: 1000, balanceOn: T }; eq("no interest is still a loan", owing(free, "2027-03-28"), 700);
  }
  const two = [{ bal: 5000, rate: 22, pay: 150 }, { bal: 9000, rate: 5, pay: 200 }], a = clearAll(two), b = clearAll(two, 200);
  eq("extra goes at the dearest one first", [b.gone[0] < a.gone[0], b.months < a.months, b.interest < a.interest, b.ends], [true, true, true, true]);
  eq("nothing extra means nothing changes", [a.gone[0], a.gone[1]], [payoff(5000, 22, 150).months, payoff(9000, 5, 200).months]);
  eq("every dollar owed is on the chart, and it ends at nothing", [a.rows[0], a.rows.at(-1)], [[5000, 9000], [0, 0]]);
  eq("a payment that can't keep up says so", [clearAll([{ bal: 10000, rate: 30, pay: 100 }]).ends, payoff(10000, 30, 100).impossible], [false, true]);
  const d = person(T); d.accounts.push({ id: "st", name: "Student loan", type: "Student loan", balance: 9000, rate: 5.5, minPay: 200 });
  const l = loansView(d, T); eq("dearest first, and it asks about the one it can't work out", [l.map((x) => x.id), l.find((x) => x.id === "car").ask, l.find((x) => x.id === "cc").ask, l[0].months], [["st", "car", "cc"], true, false, 51]);
  act(d, { type: "account", id: "car", rate: "4.9%", pay: "$155" }, T);
  eq("until you say", [loansView(d, T).find((x) => x.id === "car").ask, loansView(d, T).find((x) => x.id === "car").ends], [false, true]);
  refuses("the bank's balance isn't yours to type", () => act(d, { type: "account", id: "car", v: 1 }, T));
  refuses("nor its account yours to remove", () => act(d, { type: "dropAccount", id: "car" }, T));
  const w = see({ accounts: [hand, { id: "c", type: "Checking", name: "C", balance: 20000 }] }).money;
  eq("worth, accounts and loans all say the same", [near(w.worth.debts, 16464, 3), w.accounts.owe[0].v === w.worth.debts, w.loans[0].bal === w.worth.debts], [true, true, true]);
}

console.log("putting money away");
{
  const d = person(T); d.goals.push({ id: "g2", name: "Moving out", target: 6000, current: 2300, monthly: 250, deadline: "2027-04-01" });
  const s = savingView(d, T);
  eq("one follows its account", [s.rows[0].has, s.rows[0].left, s.rows[0].tied], [7714, 1286, "Savings"]);
  eq("one has a date to make", [s.rows[1].months, s.rows[1].need > 1100, s.rows[1].late], [15, true, false]);
  act(d, { type: "save", id: "g2", put: "$200" }, T); eq("putting some in", savingView(d, T).rows[1].has, 2500);
  act(d, { type: "save", id: "g2", put: "-300" }, T); eq("and taking some out", savingView(d, T).rows[1].has, 2200);
  refuses("the one that follows an account fills by itself", () => act(d, { type: "save", id: "g1", put: 5 }, T));
  act(d, { type: "addSave", n: "A piano", v: "$2,400", monthly: "120", by: "2027-09-01" }, T); eq("a new one", [d.goals.at(-1).target, d.goals.at(-1).monthly, d.goals.at(-1).current], [2400, 120, 0]);
  refuses("not without an amount", () => act(d, { type: "addSave", n: "A piano", v: "lots" }, T));
  act(d, { type: "dropSave", id: d.goals.at(-1).id }, T); eq("gone", d.goals.length, 2);
  act(d, { type: "addWant", n: "A tent", v: "210" }, T); eq("something you want", savingView(d, T).wants[0].v, 210);
  eq("a usual month is whole months only", [usual({ txns: [{ kind: "in", amount: 100, date: "2026-11-05" }, { kind: "out", amount: 40, date: "2026-11-06" }, { kind: "in", amount: 999, date: "2026-12-05" }, { kind: "xfer", amount: 50, date: "2026-11-07" }] }, T), usual({}, T)], [60, 0]);
}

console.log("tax");
{
  eq("until April it is still last year", [taxYear("2027-04-15"), taxYear("2027-04-16"), taxYear(T)], [2026, 2027, 2026]);
  const d = person(T); eq("a paycheck alone owes nothing", [taxView(d, T).any, taxView(d, T).owed, taxView(d, T).next], [false, 0, null]);
  d.txns.push({ id: "x", date: "2026-10-02", kind: "in", amount: 9000, note: "UPWORK CONTRACT" });
  const t = taxView(d, T);
  eq("work nobody taxed does", [t.any, t.on, t.owed > 1900 && t.owed < 2700, t.next.on, t.next.last], [true, 9000, true, "2027-01-15", false]);
  eq("and it is on the calendar", see(d).calendar.far.some((e) => e.on === "2027-01-15" && /tax/i.test(e.t)), true);
  eq("a small one waits for April", (() => { const e = person(T); e.txns.push({ id: "x", date: "2026-10-02", kind: "in", amount: 2000, note: "UPWORK CONTRACT" }); return taxView(e, T).next.on; })(), "2027-04-15");
  act(d, { type: "tax", paid: "1000" }, T); eq("what you already sent comes off", near(t.owed - taxView(d, T).owed, 1000), true);
  act(d, { type: "tax", id: "upwork contract", k: "w2" }, T); eq("unless you say it was taxed", taxView(d, T).owed, 0);
  d.txns.push({ id: "y", date: "2026-11-02", kind: "in", amount: 1000, note: "UPWORK CONTRACT" }); eq("a deposit that keeps coming keeps counting", taxView(d, T).sources.find((s) => /upwork/i.test(s.n)).v, 10000);
  refuses("a source that isn't there", () => act(d, { type: "tax", id: "zz", k: "se" }, T), 404);
}

console.log("investments");
{
  const d = person(T);
  act(d, { type: "addHolding", s: "vti", shares: "24.5", cost: "$6,100" }, T); act(d, { type: "addHolding", s: "VTI", shares: "30", cost: "7000" }, T);
  eq("the same symbol again replaces it", d.invest.holdings.map((h) => [h.symbol, h.shares, h.cost]), [["VTI", 30, 7000]]);
  refuses("that is not a symbol", () => act(d, { type: "addHolding", s: "v t i!", shares: 1 }, T));
  refuses("nor is none a number of shares", () => act(d, { type: "addHolding", s: "VTI", shares: "" }, T));
  d.invest.holdings.push({ id: "b", symbol: "SCHD", shares: 3, cost: 80, src: "simplefin" }); refuses("the brokerage's own are left alone", () => act(d, { type: "addHolding", s: "SCHD", shares: 9 }, T));
  act(d, { type: "watch", s: "nvda" }, T); act(d, { type: "watch", s: "NVDA" }, T); eq("watching one twice is watching it once", see(d).money.invest.watch, ["NVDA"]);
  act(d, { type: "watch", s: "NVDA", off: true }, T); eq("and not anymore", d.invest.watch, []);
}

console.log("somewhere to live, and the car");
{
  const d = person(T);
  act(d, { type: "addPlace", n: "", where: "12 Elm St, Cleveland, OH", rent: "$900", util: 120, lat: 41.5, lon: -81.7, url: "javascript:alert(1)" }, T);
  act(d, { type: "addWork", n: "The office", where: "1 Main St", lat: 41.4, lon: -81.6, legs: { [d.housing.options[0].id]: { km: 16, minutes: 18, driving: true } } }, T);
  const h = see(d).life.homes, r = h.rows[0];
  eq("priced with the drive in it", [r.n, r.rent, r.util, r.drive > 200 && r.drive < 400, r.total === r.rent + r.util + r.drive, r.legs[0].min, r.url], ["12 Elm St", 900, 120, true, true, 18, ""]);
  eq("against what you pay now and what lands", [h.now, r.pct], [1050, Math.round((r.total / 3900) * 100)]);
  act(d, { type: "addPlace", n: "Close by", where: "2 Main St", rent: 1000, legs: [{ workId: d.housing.works[0].id, km: 1, minutes: 3, driving: true }, { workId: "made up", km: 1 }] }, T);
  eq("dearer rent, cheaper life", [see(d).life.homes.rows[0].n, d.housing.options[1].legs.length], ["Close by", 1]);
  act(d, { type: "dropWork", id: d.housing.works[0].id }, T); eq("a place you no longer work is nobody's commute", d.housing.options.map((o) => o.legs.length), [0, 0]);
  refuses("rent needs a number", () => act(d, { type: "addPlace", where: "x", rent: "" }, T));

  act(d, { type: "car", year: 2016, make: "Honda", model: "Civic", miles: "88,000" }, T); const c = see(d).life.car.mine;
  eq("how much of the car is left", [c.n, c.used, c.life, c.years > 9], ["2016 Honda Civic", 44, 200000, true]);
  eq("no budget until there is one", [see(d).life.car.cap, see(d).life.car.budget.monthly], [0, 0]); act(d, { type: "carBudget", price: 20000 }, T);
  act(d, { type: "addCar", year: "2021", make: "Toyota", model: "Corolla", miles: 52000, v: "$16,500", seller: "cpo" }, T); act(d, { type: "addCar", year: "2015", make: "Jeep", model: "Patriot", miles: 130000, v: 24000, seller: "marketplace" }, T);
  const l = see(d).life.car.rows; eq("the better one is first, the dear one says by how much", [l[0].n, l[0].over, l[1].over > 0, l[0].score > l[1].score], ["2021 Toyota Corolla", 0, true, true]);
  act(d, { type: "carBudget", price: 25000 }, T); eq("a price instead of a payment", see(d).life.car.cap, 25000);
  act(d, { type: "carBudget", monthly: 300, months: 48, apr: 5, down: 1000 }, T); eq("and back", [see(d).life.car.budget.mode, see(d).life.car.cap > 13500 && see(d).life.car.cap < 14500], ["monthly", true]);
  refuses("a year is a year", () => act(d, { type: "car", year: "old" }, T));
}

console.log("an offer, and what you bring");
{
  eq("the middle month", [median([3, 1, 2]), median([4, 1, 2, 3]), median([]), median([0, 5])], [2, 2.5, 0, 5]);
  eq("more pay lands more", [takeHome(0), Math.round(takeHome(60000)), takeHome(120000) > takeHome(99000)], [0, 46200, true]);
  const near2 = aMonth({ base: 60000, col: 100 }, { spend: 2000, homeCol: 100 }), far = aMonth({ base: 60000, col: 200 }, { spend: 2000, homeCol: 100 });
  eq("spending travels with you", [Math.round(near2.there), Math.round(far.there), Math.round(near2.left - far.left)], [2000, 4000, 2000]);
  const d = person(T); act(d, { type: "floor", co: "Prairie Paper", base: "$52,000", bonus: "3", city: "Cleveland" }, T);
  const o = see(d).career.offer; eq("what everything is held against", [o.floor.co, o.floor.base, o.floor.bonus, o.floor.col < 100, o.spend > 1500], ["Prairie Paper", 52000, 3, true, true]);
  act(d, { type: "floor", off: true }, T); eq("or nothing", see(d).career.offer.floor, null);

  eq("the resume that was there from before", see(d).career.you.resumes.map((r) => [r.slot, r.n, r.words > 10]), [[1, "General", true]]);
  act(d, { type: "resume", slot: 2, n: "Print", text: "Sam Rivers, but shorter", file: "sam.pdf", pages: 1, bytes: 9000 }, T);
  const S = d.career.settings; eq("a second one, and the first still counts", [S.resumes.length, S.resume.startsWith("Sam Rivers\nDesign intern"), S.resumes[1].meta.name], [2, true, "sam.pdf"]);
  act(d, { type: "dropResume", slot: 1 }, T); eq("drop the first and the next one counts", [S.resumes.length, S.resume], [1, "Sam Rivers, but shorter"]);
  refuses("six is too many", () => act(d, { type: "resume", slot: 6, n: "x" }, T));
  act(d, { type: "addWin", t: "Cut monthly reports from 2 days to 3 hours", on: "2026-08-02" }, T); act(d, { type: "addWin", t: "Tomorrow's news", on: "2027-01-02" }, T);
  eq("what you did, newest first, never in the future", see(d).career.you.wins.map((w) => w.on), [T, "2026-08-02"]);
}

console.log("in plain words");
{
  const s = (q) => { const r = span(q, T); return r && [r.from, r.to, r.rest]; };
  eq("months, weeks and years", ["coffee last month", "kroger november", "gas 2025", "last week", "january", "yesterday"].map(s), [["2026-11-01", "2026-11-30", "coffee"], ["2026-11-01", "2026-11-30", "kroger"], ["2025-01-01", "2025-12-31", "gas"], ["2026-12-14", "2026-12-20", ""], ["2026-01-01", "2026-01-31", ""], ["2026-12-26", "2026-12-26", ""]]);
  eq("a month that hasn't come yet was last year's", span("tacos march", "2026-02-10").from, "2025-03-01");
  eq("words that only look like months", ["marching band", "may i", "junebug", "decaf"].map(s), [null, null, null, null]);
  const d = person(T), f = (q) => find(d, q, T), sum = (cats, m) => Math.round(d.txns.filter((t) => t.kind === "out" && cats.includes(t.catId) && t.date.startsWith(m)).reduce((n, t) => n + t.amount, 0) * 100) / 100;
  eq("a question gets its number", [f("how much did I spend on food in september?").paid.v, f("rent last month").paid.v], [sum(["groc", "eat"], "2026-09"), 1050]);
  eq("a month by itself is everything that went out, big things first", [f("november").paid.v, f("november").hits[0].v], [Math.round(d.txns.filter((t) => t.kind === "out" && t.date.startsWith("2026-11")).reduce((n, t) => n + t.amount, 0) * 100) / 100, 1950]);
  eq("nothing then is nothing then", [f("noodle january 2025").hits.length, f("noodle january 2025").paid], [0, null]);
  eq("the setup is findable too", [f("password").hits[0].go, f("connect bank").hits.at(-1).go, f("notifications").hits[0].go], ["settings/door", "settings/bank", "settings/alerts"]);
  eq("and none of it answers to nothing", [f("").hits.length, f("?").hits.length, f("   ").paid], [0, 0, null]);
  const p = askPrompt(d, "can I afford a trip?", T, [{ q: "hi", a: "hello" }]);
  eq("what goes out has no keys or bank ids in it", [/secret|sf:|accessToken|tellerId/.test(p), p.length < 24000, /Just before this/.test(p), /Sam Rivers/.test(p)], [false, true, true, false]);
  eq("the resume only when it is about work", /Sam Rivers/.test(askPrompt(d, "is my resume any good for this job", T)), true);
  const big = person(T); big.txns = Array.from({ length: 15000 }, (_, i) => ({ id: "t" + i, date: "2026-12-" + String((i % 27) + 1).padStart(2, "0"), kind: "out", amount: 12.5, note: "SOME LONG SHOP NAME NUMBER " + i, catId: "groc" }));
  eq("years of payments still fit", askPrompt(big, "hi", T).length < 24000, true);
}

console.log("nothing in the file yet");
{
  const v = see({}); eq("nothing falls over", [v.money.loans, v.money.saving.rows, v.money.tax.any, v.money.invest.rows, v.life.homes.rows, v.life.car.mine.n, v.career.you.resumes, v.career.offer.floor, v.set.lands], [[], [], false, [], [], "", [], null, 0]);
  const odd = see({ accounts: [{ id: "a", type: "Auto loan", principal: "abc", termMonths: "x", startDate: "soon", balance: "12" }], goals: [{ id: "g" }, { id: "h", name: null, target: "50" }], purchases: [{ id: "p" }], invest: null, housing: { options: [{ id: "o" }] }, cars: { options: [{ id: "c" }] }, tax: { sources: null }, career: { settings: { resumes: [{ slot: 1 }], wins: [{ id: "w" }] } } });
  eq("nor over half-written things", [odd.money.loans[0].bal, odd.money.saving.rows.length, odd.life.homes.rows.length, odd.life.car.rows.length, odd.career.you.wins.length], [12, 1, 1, 1, 1]);
}

console.log("any month, and putting a payment right");
{
  const d = person(T), nov = spendingView(shape(d), T, "2026-11"), dec = spendingView(shape(d), T), of = (s, n) => s.list.find((c) => c.n === n);
  eq("a month that is over is the whole of it", near(nov.total, d.txns.filter((t) => t.kind === "out" && t.date.startsWith("2026-11")).reduce((s, t) => s + t.amount, 0)), true);
  eq("and is held up against the whole month before it", near(nov.before, d.txns.filter((t) => t.kind === "out" && t.date.startsWith("2026-10")).reduce((s, t) => s + t.amount, 0)), true);
  eq("this month against last month up to the same day", near(dec.before, d.txns.filter((t) => t.kind === "out" && t.date.startsWith("2026-11") && t.date <= "2026-11-27").reduce((s, t) => s + t.amount, 0)), true);
  eq("every budget comes with its last six months", [of(dec, "Rent").past, dec.six.length, dec.first], [[1050, 1050, 1050, 1050, 1050, 1050], 6, "2026-06"]);
  eq("and what it usually comes to, as somebody would type it", [of(dec, "Rent").usual, of(dec, "Groceries").usual % 5], [1050, 0]);
  eq("a month before there was anything is empty", spendingView(shape(d), T, "2025-01").list.filter((c) => c.spent).length, 0);

  const n = of(dec, "Eating out").list.find((t) => t.n === "Noodle House"), all = d.txns.filter((t) => /NOODLE/.test(t.note)).length;
  eq("a payment says how many others went the same way", n.like, all - 1);
  act(d, { type: "pay", id: n.id, cat: "fun" }, T);
  eq("put one where it belongs and only that one moves", d.txns.filter((t) => /NOODLE/.test(t.note) && t.catId === "fun").length, 1);
  eq("or take the others along", [act(d, { type: "pay", id: n.id, cat: "groc", all: true }, T), d.txns.filter((t) => /NOODLE/.test(t.note)).every((t) => t.catId === "groc")], [all - 1 + " others moved to Groceries.", true]);
  const was = spendingView(shape(d), T).total; act(d, { type: "pay", id: n.id, kind: "xfer" }, T);
  eq("your own money moving is not spending", near(was - spendingView(shape(d), T).total, -n.v), true);
  act(d, { type: "pay", id: n.id, kind: "out" }, T); eq("and it can be put back", near(spendingView(shape(d), T).total, was), true);
  refuses("a payment can't go into a budget that isn't there", () => act(d, { type: "pay", id: n.id, cat: "nope" }, T), 404);
  refuses("what the bank says happened stays", () => act(d, { type: "dropPay", id: n.id }, T));
  act(d, { type: "addPay", n: "Haircut", v: "$25", cat: "fun" }, T);
  const h = d.txns.at(-1); eq("cash is written down by hand", [h.date, h.kind, h.amount, h.catId, h.tellerId], [T, "out", 25, "fun", undefined]);
  eq("and shows as yours to remove", view(d, { today: T, ranked: rank(d, board(T)) }).money.latest[0].hand, true);
  act(d, { type: "dropPay", id: h.id }, T); eq("gone again", d.txns.some((t) => t.id === h.id), false);
  refuses("not for tomorrow", () => act(d, { type: "addPay", n: "Haircut", v: "25", on: "2026-12-28" }, T));

  act(d, { type: "addCat", n: "The cat", v: "40" }, T); const c = d.cats.at(-1); eq("a new budget", [c.name, c.limit], ["The cat", 40]);
  refuses("not twice", () => act(d, { type: "addCat", n: "the CAT" }, T));
  act(d, { type: "cat", id: c.id, n: "Biscuit" }, T); act(d, { type: "limits", l: [[c.id, 55], ["fun", 90]] }, T); eq("a better name, and limits all at once", [c.name, c.limit, d.cats.find((x) => x.id === "fun").limit], ["Biscuit", 55, 90]);
  const g = d.txns.filter((t) => t.catId === "groc").length; act(d, { type: "dropCat", id: "groc" }, T); eq("what was in it is waiting to be sorted, not lost", [d.txns.some((t) => t.catId === "groc"), g > 0], [false, true]);
}

console.log("changing a number where it stands");
{
  const d = person(T), bill = () => see(d).money.bills.rows.find((b) => b.id === "b2"), goal = () => savingView(d, T).rows.find((g) => g.id === "g9");
  act(d, { type: "editBill", id: "b2", v: "$52.50", day: "14", n: "Phone plan" }, T); eq("a bill: amount, day and name", [bill().v, bill().day, bill().n], [52.5, 14, "Phone plan"]);
  refuses("not on the 40th", () => act(d, { type: "editBill", id: "b2", day: "40" }, T)); refuses("nor for nothing", () => act(d, { type: "editBill", id: "b2", v: "" }, T)); refuses("nor one that isn't there", () => act(d, { type: "editBill", id: "zz", v: "5" }, T), 404);
  d.goals.push({ id: "g9", name: "A boat", target: 900, current: 100, monthly: 0, deadline: "" });
  act(d, { type: "save", id: "g9", v: "1000", has: "$250", monthly: "", by: "", n: "A small boat" }, T); eq("a goal: all of it at once", [goal().target, goal().has, goal().n], [1000, 250, "A small boat"]);
  refuses("what is saved in an account is up to the account", () => act(d, { type: "save", id: "g1", has: "5" }, T));
  refuses("nobody charges 900%", () => act(d, { type: "account", id: "car", rate: "900" }, T));
  const chk = d.accounts.find((x) => x.id === "chk"), kind = chk.type; act(d, { type: "account", id: "chk", n: "Everyday" }, T); eq("the bank's account can have your name on it", [chk.name, chk.type, chk.typeSet, chk.balance], ["Everyday", kind, undefined, 1486.2]);
}

console.log("where the next dollar goes");
{
  const d = person(T), O = (x = d) => orderView(shape(x), T);
  eq("first it asks about the match", [O().steps[O().at].k, O().match], ["match", ""]);
  act(d, { type: "setting", match: "some" }, T); eq("money left behind at work comes first", O().steps[O().at].k, "match");
  act(d, { type: "setting", match: "all" }, T); eq("then what costs a lot", [O().steps[O().at].k, O().dear.map((x) => x.n)], ["dear", ["Blue card"]]);
  act(d, { type: "setting", clears: true }, T); eq("a card that is cleared every month is not a debt", O().dear.length, 0);
  eq("then a few months of what you can't skip", [O().months, O().want === O().need * 6, O().need > 1000 && O().need < 2200], [6, true, true]);
  act(d, { type: "setting", months: 12 }, T); eq("as many as you say", [O().want === O().need * 12, O().steps[O().at].k], [true, "cushion"]);
  act(d, { type: "setting", match: "none" }, T); eq("a job without one doesn't ask again", O().steps[0].k, "dear");
  eq("nothing in the file is not a crash", O({}).steps.length, 5);
}

console.log("looking back");
{
  const d = furnished(T), P = pastView(shape(d), T), says = (q) => P.find((x) => q.test(x.t));
  eq("newest first, and nothing from the future", [P.every((x, i) => !i || x.on <= P[i - 1].on), P.every((x) => x.on <= T)], [true, true]);
  eq("it knows about the certificate you got", says(/Passed Accessibility Basics/)?.on, "2025-04-12");
  eq("rent every month is not a story", P.some((x) => /^\$.* to Riverside/.test(x.t)), false);
  eq("a round number passed once is", P.filter((x) => /Net worth passed \$25,000/.test(x.t)).length, 1);
  act(d, { type: "addPast", t: "Ran a first race", on: "2026-06-20" }, T); const m = pastView(shape(d), T).find((x) => x.mine && x.on > "2026");
  eq("and the rest is a line at a time", [m.t, m.on], ["Ran a first race", "2026-06-20"]);
  eq("where the old screen keeps them too", d.settings.lifeEvents.at(-1).text, "Ran a first race");
  refuses("not before it happens", () => act(d, { type: "addPast", t: "x", on: "2027-06-20" }, T));
  act(d, { type: "dropPast", id: m.id }, T); eq("and off again", d.settings.lifeEvents.some((x) => x.text === "Ran a first race"), false);
}

console.log("details of a job, and things to hand Claude");
{
  const d = person(T), a = d.career.apps.find((x) => x.id === "a1");
  act(d, { type: "app", id: "a1", role: "Product designer", city: "remote", pay: "91000", bonus: "7", url: "https://jobs.example.com/9", notes: "Ask about the on-call week" }, T);
  eq("all of it can be put right", [a.role, a.locationType, a.city, a.comp, a.compEst, a.extrasPct, a.link, a.notes], ["Product designer", "Remote", "", 91000, false, 7, "https://jobs.example.com/9", "Ask about the on-call week"]);
  act(d, { type: "app", id: "a1", city: "Cleveland" }, T); eq("and back to somewhere", [a.city, a.locationType], ["Cleveland", "Onsite"]);
  refuses("a job needs a title", () => act(d, { type: "app", id: "a1", role: " " }, T));
  act(d, { type: "addPrompt", t: "Fix the login test", project: "p2" }, T);
  const I = view(d, { today: T, ranked: rank(d, board(T)) }).projects.ideas; eq("a prompt waits with its project's name on it", [I.prompts[0].t, I.prompts[0].p], ["Fix the login test", "Harbor"]);
  act(d, { type: "dropPrompt", id: I.prompts[0].id }, T); eq("until it is handed over", d.work.launchpad.length, 0);
}

console.log("a thousand openings");
{
  const b = board(T), one = b.jobs.filter((j) => j.family === "design"); while (b.jobs.length < 700) { const j = one[b.jobs.length % one.length]; b.jobs.push({ ...j, id: "m" + b.jobs.length, company: "Co " + b.jobs.length }); }
  const d = person(T), O = view(d, { today: T, tz: 0, ranked: rank(d, b) }).career.openings, near = O.rows.filter((r) => r.both).length;
  eq("shows the best sixty or so, and says how many there were", [O.rows.length >= 60, O.rows.length <= 90, O.of > 400], [true, true, true]);
  eq("with enough of them near a job for the other person", near >= 30, true);
}

console.log("the week behind you");
{
  const d = { txns: [["2026-12-26", 40], ["2026-12-21", 60], ["2026-12-20", 500], ["2026-12-10", 80], ["2026-12-03", 90], ["2026-11-20", 70]].map(([date, amount], i) => ({ id: "t" + i, date, amount, kind: "out", note: "Shop " + i, catId: "" })), career: { apps: [{ id: "a", company: "Near", status: "Applied", dateApplied: "2026-12-22" }, { id: "b", company: "Far", status: "Applied", dateApplied: "2026-12-01" }] }, life: { habits: [{ id: "h", n: "Gym", days: { "2026-12-21": 1, "2026-12-27": 1, "2026-12-14": 1 } }] }, events: [{ id: "e", date: "2026-12-28", time: "09:00", title: "Class" }, { id: "f", date: T, time: "", title: "Today" }] };
  const W = recapView(d, T);
  eq("counts these seven days and not the eighth", [W.from, W.spent.v, W.spent.n, W.spent.big.v], ["2026-12-21", 100, 2, 60]);
  eq("and measures them against the weeks before", W.spent.usual > 50 && W.spent.usual < 100, true);
  eq("who heard from you, and what you kept up", [W.sent, W.kept[0].k], [{ n: 1, co: ["Near"] }, [1, 0, 0, 0, 0, 0, 1]]);
  eq("what is next starts tomorrow", W.next.map((x) => x.t), ["Class"]);
  eq("an empty week has nothing to say", recapView({}, T), { from: "2026-12-21", to: T, spent: null, worth: null, done: null, sent: null, kept: null, next: [] });
}

console.log("many things at once");
{
  const d = person(T), jobs = d.career.apps.length, say = act(d, { type: "fill", text: "Here you go:\n```\nproject | Boat | Sand the hull | [x] Buy wood; Paint it | sam-rivers-example/boat\nevent | 2027-01-12 13:00 | Boat show\n- job | Tidewater Bank | UX designer | interview | 2027-01-05 | Panel | Remote\nread | A long book\nnonsense | x\nevent | soon | Something\n```" }, T), p = d.work.projects.at(-1), j = d.career.apps.at(-1);
  eq("says what became of it", say.startsWith("4 added, 2 skipped"), true);
  eq("a project with its plan", [p.name, p.next, p.repo, p.tracks[0].items.map((x) => [x.t, !!x.done])], ["Boat", "Sand the hull", "sam-rivers-example/boat", [["Buy wood", true], ["Paint it", false]]]);
  eq("a job where it has got to", [d.career.apps.length - jobs, j.status, j.nextDate, j.nextNote, j.locationType], [1, "Interviewing", "2027-01-05", "Panel", "Remote"]);
  const same = JSON.stringify(d), again = act(d, { type: "fill", text: "project | boat | Something else | Paint it\nevent | 2027-01-12 | Boat Show\nread | a long book\njob | Tidewater Bank, Inc. | | applied" }, T);
  eq("the same again changes nothing, and a job never goes back", [again, JSON.stringify(d) === same], ["4 already here.", true]);
  act(d, { type: "fill", text: "job | Tidewater Bank | | rejected" }, T);
  eq("mail without a title still finds the job", j.status, "Rejected");
  refuses("words that aren't lines", () => act(d, { type: "fill", text: "Sure, I can help!" }, T));
}

console.log("a file somebody has been at");
{
  const d = furnished(T), txt = JSON.stringify(d), R = rank(d, board(T));
  eq("what is fine is passed along as it is", [shape(d).txns === d.txns, shape(d).accounts === d.accounts, JSON.stringify(d) === txt], [true, true, true]);
  const odd = shape({ txns: [null, "x", { date: 5 }, { date: "2026-12-01T08:00:00Z", note: null }], events: "none", career: { settings: { excludeWords: "sales" } }, work: { projects: [{ name: "A", tracks: [{ items: [null, { t: "b" }] }] }] }, life: null });
  eq("lists are lists, words are words", [odd.txns, odd.events, odd.career.settings.excludeWords, odd.life], [[{ date: "2026-12-01", note: "", kind: "" }], [], [], undefined]);
  eq("a step of a plan keeps its seat", odd.work.projects[0].tracks[0].items.map((x) => x.t), [undefined, "b"]);
  /* every part of the file, one at a time, and every part of those */
  const parts = Object.keys(d).flatMap((k) => [[k], ...(d[k] && typeof d[k] === "object" ? Object.keys(d[k]).slice(0, Array.isArray(d[k]) ? 2 : 20).flatMap((j) => [[k, j], ...(d[k][j] && typeof d[k][j] === "object" ? Object.keys(d[k][j]).slice(0, Array.isArray(d[k][j]) ? 1 : 14).map((i) => [k, j, i]) : [])]) : [])]);
  const fell = [], silly = [];
  for (const p of parts) for (const v of [null, "x", [null], { a: null }]) {
    const x = JSON.parse(txt), last = p.at(-1), o = p.slice(0, -1).reduce((o, k) => o[k], x); o[last] = v;
    try { const say = JSON.stringify(view(x, { today: T, tz: 0, ranked: R })); if (/NaN|Invalid Date/.test(say)) silly.push(p.join(".")); if (v === null) find(x, "food in november", T); } catch (e) { fell.push(p.join(".") + " " + JSON.stringify(v) + " " + e.message); }
  }
  eq("break any one of " + parts.length + " parts four ways and every place still opens", fell, []);
  eq("and says nothing silly", silly, []);
  const n = JSON.parse(txt); n.events.unshift(null, { id: 77, date: T, time: "", title: "By number" }); act(n, { type: "dropEvent", id: "77" }, T);
  eq("an id that was a number is still found", n.events.some((e) => e?.id === 77 || e === null), false);
}

/* cash is everything you could spend today, and the calendar has the next step of a job */
{
  const { monthView } = await import("../server/atlas/money.js"), { plans } = await import("../server/atlas/calendar.js");
  const d = { accounts: [{ id: "c", type: "Checking", balance: 400 }, { id: "s", type: "Savings / HYSA", balance: 1000 }, { id: "i", type: "Brokerage", balance: 9000 }, { id: "k", type: "Credit card", balance: 50 }], recurring: [{ id: "r", name: "Rent", amount: 900, day: 20 }], career: { apps: [{ id: "a", company: "Acme", status: "Applied", nextDate: "2026-12-17", nextNote: "Send times for a call" }, { id: "b", company: "Zed", status: "Applied", nextDate: "2026-12-18" }] } };
  const m = monthView(d, "2026-12-16");
  eq("cash is checking and savings, not investments or debts", [m.cash, m.now, m.from], [1400, 400, "Checking"]);
  const l = plans(d, "2026-12-16", "2026-12-20", "2026-12-16").map((x) => x.t);
  eq("the calendar says what the next step is, if you wrote it down", [l.includes("Acme: Send times for a call"), l.some((t) => /^Zed: next step/.test(t))], [true, true]);
}
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
