/* What the five places show, and what touching them does.
   Run: npm test */
import { person, board } from "./fixtures/person.mjs";
import { addDays, dayIn, isDay, lastDay, month, nextMonth, readable, todayFor } from "../server/atlas/days.js";
import { accountsView, bills, billsView, flowView, latestView, layers, letGo, monthView, paydays, spendingView, worthView } from "../server/atlas/money.js";
import { careerView, openingsView, rank, roadView } from "../server/atlas/career.js";
import { callsView, weekView, yardView } from "../server/atlas/projects.js";
import { calendarView } from "../server/atlas/calendar.js";
import { lifeView, streak } from "../server/atlas/life.js";
import { homeView } from "../server/atlas/home.js";
import { find } from "../server/atlas/find.js";
import { act, DO } from "../server/atlas/act.js";
import { weekWork } from "../server/sessions.js";
import { buildBrief } from "../client/rules/applyQueue.js";
import { read } from "../client/app/words.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + a + ", wanted " + b); } };
const refuses = (label, f, status = 400) => { try { f(); fail++; console.log("  FAIL " + label + ": it went through"); } catch (e) { eq(label, [e.mine, e.status], [true, status]); } };
const T = "2026-12-27", near = (a, b) => Math.abs(a - b) < 0.02;

console.log("days");
eq("the browser may be a day ahead or behind", [todayFor("2026-12-26", new Date("2026-12-27T03:00:00Z")), todayFor("2026-12-28", new Date("2026-12-27T20:00:00Z"))], ["2026-12-26", "2026-12-28"]);
eq("but not a week", todayFor("2027-01-03", new Date("2026-12-27T12:00:00Z")), "2026-12-27");
eq("nonsense is not a day", [isDay("2026-02-30"), isDay("tomorrow"), isDay(""), isDay("2026-02-28")], [false, false, false, true]);
eq("bills on the 31st fall on the 28th, like the old ledger", dayIn("2026-02", 31), "2026-02-28");
eq("the bank's wording, made readable", ["SQ *CORNER CAFE #0442", "NETFLIX.COM 866-579-7172", "7-ELEVEN 33012", "H&R BLOCK", "Trader Joe's", "#1", "POS 4417"].map(readable), ["Corner Cafe", "Netflix.com", "7-Eleven", "H&R Block", "Trader Joe's", "#1", "4417"]);
eq("month ends", [lastDay("2026-02"), lastDay("2028-02"), nextMonth("2026-12")], ["2026-02-28", "2028-02-29", "2027-01"]);

console.log("nothing in the file yet");
{
  const d = {}, r = rank(d, { jobs: [] });
  eq("home says nothing it doesn't know", homeView(d, T), { next: null, safe: null });
  eq("no place falls over", [monthView(d, T).any, spendingView(d, T).list.length, billsView(d, T).rows.length, worthView(d, T).total, careerView(d, r, T).road.rows.length, yardView(d, T).rows.length, callsView(d, T).rows.length, weekView(d, T).total, calendarView(d, T).rows.length, lifeView(d, T).trips.length], [false, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
}

console.log("money");
{
  const d = person(T), m = monthView(d, T);
  eq("payday is read off the deposits", [m.pay.on, m.pay.v], ["2027-01-01", 1950]);
  eq("interest is not a payday", paydays({ txns: [...d.txns, ...[1, 2, 3].map((n) => ({ kind: "in", date: "2026-" + (9 + n) + "-20", amount: 3.2, note: "INTEREST PAID" }))] }, T, "2027-01-31").every((x) => x.v > 100), true);
  const pays = (l) => paydays({ txns: l.map((date) => ({ kind: "in", date, amount: 900, note: "PAYROLL" })) }, "2026-06-20", "2026-08-05").map((x) => x.on);
  eq("every other Friday stays every other Friday", pays(["2026-04-24", "2026-05-08", "2026-05-22", "2026-06-05", "2026-06-19"]), ["2026-07-03", "2026-07-17", "2026-07-31"]);
  eq("the 15th and the last day", pays(["2026-03-31", "2026-04-15", "2026-04-30", "2026-05-15", "2026-05-29", "2026-06-15"]), ["2026-06-30", "2026-07-15", "2026-07-31"]);
  eq("once a month keeps its day", pays(["2026-03-25", "2026-04-24", "2026-05-26", "2026-06-25"]).slice(0, 2), ["2026-07-25"]);
  eq("yours to spend is what's there, less the bills before payday, less what you save", m.safe, Math.round((1486.2 - 1050 - 150) * 100) / 100);
  eq("a goal that is full stops being taken out", monthView({ ...d, goals: [{ id: "g", target: 100, current: 100, monthly: 150 }] }, T).aside, 0);
  let ok = true; for (let i = 1; i < m.past.length; i++) { const on = m.past[i].on, f = d.txns.filter((t) => t.date === on && t.accountId === "chk").reduce((s, t) => s + (t.kind === "in" ? t.amount : t.kind === "out" ? -t.amount : t.amount * t.dir), 0); if (!near(m.past[i - 1].v + f, m.past[i].v)) ok = false; }
  eq("yesterday plus what moved is today, all the way back", ok, true);
  eq("the river ends at what is in the account", m.past.at(-1), { ...m.past.at(-1), on: T, v: 1486.2 });
  eq("the low point is the lowest", m.low.v, Math.min(...m.next.map((x) => x.v)));
  eq("rent and payday land on the first", [m.next.find((x) => x.on === "2027-01-01").out.length, m.next.find((x) => x.on === "2027-01-01").inn.length], [1, 1]);
  const old = { ...d, txns: d.txns.map(({ dir, ...t }) => t) };
  eq("an older transfer is read off the bank's wording", monthView(old, T).past[0].v, m.past[0].v);

  const B = bills(d, T);
  eq("one row a bill, soonest first", [B.length, B[0].n, B[0].on], [5, "Riverside Apartments", "2027-01-01"]);
  act(d, { type: "bill", key: B[0].key, paid: true }, T);
  eq("ticking rent off gives the money back", monthView(d, T).safe, Math.round((1486.2 - 150) * 100) / 100);
  act(d, { type: "bill", key: B[0].key, paid: false }, T);
  eq("and unticking takes it again", monthView(d, T).safe, 286.2);
  const mid = person("2026-12-10"), late = bills(mid, "2026-12-10");
  eq("the bank shows the insurance went out yesterday, so next month's is the one listed", late.find((b) => b.id === "b3").on, "2027-01-09");
  mid.txns = mid.txns.filter((t) => !/SAFE HARBOR/.test(t.note));
  eq("with no sign of it, it is still waiting", bills(mid, "2026-12-10").find((b) => b.id === "b3").on, "2026-12-09");
  mid.txns.push({ id: "x", kind: "out", date: "2026-12-09", amount: 138, note: "Car insurance (recurring)", catId: "util", recId: "b3" });
  eq("the old screen logging it by itself proves nothing", bills(mid, "2026-12-10").find((b) => b.id === "b3").paid, false);
  mid.txns.push({ id: "y", kind: "out", date: "2026-12-08", amount: 131.5, note: "INSURANCE PMT 88", catId: "" });
  eq("a slightly different amount under the same name counts", bills(mid, "2026-12-10").find((b) => b.id === "b3").on, "2027-01-09");

  const S = spendingView(d, T), real = d.txns.filter((t) => t.kind === "out" && t.date.startsWith("2026-12")).reduce((s, t) => s + t.amount, 0);
  eq("spending adds up to the ledger", near(S.total, real), true);
  eq("transfers are not spending", S.list.some((c) => c.list.some((t) => /transfer/i.test(t.n))), false);
  eq("payments with no category wait to be sorted", S.list.find((c) => c.id === "").count, 2);
  const stray = d.txns.find((t) => t.note === "BLUE DOOR LLC"); d.txns.push({ ...stray, id: "again", date: "2026-11-05" });
  eq("sorting one sorts the ones like it", act(d, { type: "sort", txn: stray.id, cat: "eat" }, T), "2 like it went to Eating out too.");
  act(d, { type: "limit", cat: "eat", v: 10 }, T);
  eq("a limit you set is a limit you can go over", spendingView(d, T).over.n, "Eating out");

  const L = letGo(d, T);
  eq("charges nobody listed as a bill", L.map((x) => x.n), ["Streambox.com", "Cloud Locker 200gb"]);
  act(d, { type: "cut", key: L[0].key, n: L[0].n, v: L[0].v, cut: true }, T);
  eq("letting one go is remembered", letGo(d, T).find((x) => x.key === L[0].key).cut, T);
  d.txns.push({ id: "z1", kind: "out", date: "2027-01-06", amount: 11.99, note: "STREAMBOX.COM 4471" });
  eq("and if it charges again it says so, first", [letGo(d, "2027-01-07")[0].key, letGo(d, "2027-01-07")[0].back], [L[0].key, "2027-01-06"]);
  const quiet = person(T); act(quiet, { type: "cut", key: L[0].key, n: "x", v: 12, cut: true }, T);
  eq("a month of silence means it's gone", letGo(quiet, "2027-02-15").find((x) => x.key === L[0].key).gone, true);

  const W = worthView(d, T);
  eq("worth is what you have less what you owe", W.total, Math.round((1486.2 + 7714 + 11830 + 17640 - 212.4 - 3650) * 100) / 100);
  eq("the layers are the accounts", layers(d.accounts), { cash: 9200.2, invested: 11830, later: 17640, things: 0 });
  eq("one point a month, ending today", [W.points.length, W.points.at(-1).m], [10, "2026-12"]);
}

console.log("career");
{
  const d = person(T), jobs = board(T), r = rank(d, jobs), R = roadView(d, T);
  eq("a name on the starter list is not a saved job", [R.count, R.aims], [[1, 3, 2, 2, 0], 3]);
  act(d, { type: "app", id: "a4", stage: 2 }, T);
  eq("they wrote back: a new stone, and the old screen still reads Applied", [roadView(d, T).count[2], d.career.apps.find((a) => a.id === "a4").status], [3, "Applied"]);
  act(d, { type: "app", id: "a7", stage: 1 }, T);
  eq("sending a saved one dates it", d.career.apps.find((a) => a.id === "a7").dateApplied, T);
  act(d, { type: "app", id: "a7", over: true }, T);
  eq("over is over", roadView(d, T).rows.some((x) => x.id === "a7"), false);
  const O = openingsView(d, r, T);
  eq("sales jobs and senior jobs stay out", O.rows.some((j) => /principal|sales/i.test(j.role)), false);
  eq("a job already applied to is not offered again", O.rows.some((j) => j.co === "Juniper Bank"), false);
  eq("cities with a job for the other person are marked", [O.rows.find((j) => /Seattle/.test(j.city)).both, O.rows.find((j) => /Cleveland/.test(j.city)).both], [true, false]);
  const two = O.rows.slice(0, 2).map((j) => j.id);
  act(d, { type: "apply", ids: two }, T, { jobs: r.mine });
  const q = d.career.settings.applyQueue.filter((x) => x.state === "approved");
  eq("ticking them is the approval", q.length, 2);
  eq("and they leave the list", openingsView(d, r, T).rows.some((j) => two.includes(j.id)), false);
  eq("with no letter yet, Claude is told how to write one", /write one/i.test(buildBrief(q, {}, { write: true })), true);
  eq("results come back as a sentence", act(d, { type: "results", text: q[0].id + " | applied | done\n" + q[1].id + " | blocked | wants a GPA" }, T), "1 sent, 1 needs you.");
  eq("one is now out the door", roadView(d, T).rows.some((x) => x.co === q[0].company && x.stage === 1 && x.sent === T), true);
  eq("the other became a question for you", callsView(d, T).rows.some((c) => c.q.startsWith(q[1].company)), true);
  refuses("an opening that vanished can't be applied to", () => act(d, { type: "apply", ids: ["nope"] }, T, { jobs: r.mine }), 404);
  const C = careerView(d, r, T);
  eq("both of you: a real pair of cities", C.both.cities[0].kind, "both");
  act(d, { type: "cert", id: "c2", done: 7 }, T);
  eq("progress on a certificate", careerView(d, r, T).prep.certs.find((c) => c.id === "c2").done, 7);
}

console.log("projects");
{
  const d = person(T), now = Date.parse(T + "T12:00:00Z"), Y = yardView(d, T, now);
  eq("who each one is waiting on", Object.fromEntries(Y.rows.map((p) => [p.n, p.who])), { Atlas: "you", Harbor: "claude", "Recipe box": "open", Lantern: "rest", "Plant tracker": "done" });
  eq("a long plan is drawn in proportion", [Y.rows.find((p) => p.n === "Recipe box").a, Y.rows.find((p) => p.n === "Recipe box").b], [3, 12]);
  const Q = callsView(d, T, now).rows;
  eq("questions from every corner", Q.map((q) => q.from), ["Career", "Career", "Career", "Atlas", "Atlas"]);
  const late = Q.find((q) => /Copperline/.test(q.q));
  act(d, late.o[0].do, T); eq("answering one does the thing", d.career.apps.find((a) => a.id === "a9").status, "Offer");
  eq("and it stops asking", callsView(d, T, now).rows.some((q) => q.id === late.id), false);
  const pr = Q.find((q) => /pull request/.test(q.why));
  act(d, { type: "later", id: pr.id, days: 2 }, T);
  eq("not now means not now", [callsView(d, T, now).rows.some((q) => q.id === pr.id), callsView(d, addDays(T, 2), now).rows.some((q) => q.id === pr.id)], [false, true]);
  const W = weekView(d, T, 300);
  eq("everything finished in seven days", [W.days.length, W.days.at(-1).on, W.total], [7, T, 16]);
  eq("a push at one in the morning UTC is still yesterday evening here", weekView({ work: { sessions: { repos: [{ repo: "a/b", commits: [{ sha: "1", at: T + "T01:00:00Z", t: "Late one" }] }] } } }, T, 300).days.at(-2).n, 1);
  eq("merges are not work", [weekWork({ sha: "x", commit: { message: "Merge pull request #4", author: { date: T } } }, "2026"), weekWork({ sha: "x", commit: { message: "Fix it\n\nlong", author: { date: T } } }, "2026").t], [null, "Fix it"]);
  act(d, { type: "step", id: "p2", track: 0, item: 5, done: true }, T);
  eq("ticking a step counts for today", weekView(d, T, 300).days.at(-1).what.some((w) => w[0] === "Harbor" && w[1] === "Piece 6"), true);
  act(d, { type: "addIdea", t: "  what   if  " }, T); eq("an idea is kept as written, minus the stray spaces", d.work.ideas[0].t, "what if");
}

console.log("calendar and life");
{
  const d = person(T), C = calendarView(d, T);
  eq("deadlines are deadlines", C.far.map((e) => e.t), ["Term paper", "Scholarship form", "Harbor: Let ten people try it", "UX Certificate exam", "Recipe box: Share it with family"]);
  eq("bills are money, and rent is on the first", C.rows.find((e) => e.t === "Riverside Apartments"), { id: "bill:b1@2027-01-01", on: "2027-01-01", t: "Riverside Apartments", at: "", k: "money", v: -1050, done: false });
  eq("home picks the next plan, not the next bill", homeView(d, T).next.t, "Dentist");
  act(d, { type: "addEvent", t: "Lunch", on: T, at: "12:00" }, T); eq("a plan for today comes first", homeView(d, T).next.t, "Lunch");
  eq("a run survives until the day is over", [streak({ "2026-12-25": 1, "2026-12-26": 1 }, T), streak({ "2026-12-25": 1 }, T)], [2, 0]);
  const L = lifeView(d, T);
  eq("the trip counts down", [L.trips[0].in, L.trips[0].todo.filter((x) => !x.done).length], [12, 3]);
  eq("upkeep is sorted by what's next", [L.upkeep[0].n, L.upkeep[0].in], ["Back up the laptop", 2]);
  act(d, { type: "upkeep", id: "u3" }, T); eq("done starts it over", lifeView(d, T).upkeep.find((u) => u.id === "u3").in, 30);
  act(d, { type: "habit", id: "h1", done: true }, T); eq("a habit ticked today", lifeView(d, T).habits[0].days.at(-1), 1);
  refuses("tomorrow can't be ticked", () => act(d, { type: "habit", id: "h1", on: addDays(T, 1), done: true }, T));
}

console.log("what it refuses");
{
  const d = person(T), before = JSON.stringify(d);
  for (const t of ["", "constructor", "__proto__", "toString", "dropTable"]) refuses("no such action: " + (t || "(empty)"), () => act(d, { type: t }, T));
  refuses("nothing at all", () => act(d, null, T));
  refuses("a bill without an amount", () => act(d, { type: "addBill", n: "Water", v: "lots", day: 4 }, T));
  refuses("a plan on a day that doesn't exist", () => act(d, { type: "addEvent", t: "x", on: "2026-02-30" }, T));
  for (const [t, a] of Object.entries({ bill: { key: "zz@2026-12-28" }, limit: { cat: "zz" }, app: { id: "zz" }, queue: { id: "zz" }, dropIdea: { id: "zz" }, todo: { trip: "tr1", id: "zz" }, upkeep: { id: "zz" } })) refuses("something that is gone: " + t, () => act(d, { type: t, ...a }, T), 404);
  eq("and none of that touched the file", JSON.stringify(d) === before, true);
  eq("every action works on an empty file or says why not", Object.keys(DO).filter((t) => { try { act({}, { type: t }, T); return false; } catch (e) { return !e.mine; } }), []);
}

console.log("what is where, and what moved");
{
  const d = person(T), a = accountsView(d), m = monthView(d, T), l = latestView(d, T), f = flowView(d, T);
  eq("what you spend from comes first, what you owe last", [a.have.map((x) => x.id), a.owe.map((x) => x.id)], [["chk", "sav", "brk", "ira"], ["car", "cc"]]);
  eq("every account knows what it is for", a.have.map((x) => x.k), ["cash", "cash", "invested", "later"]);
  eq("the accounts add up to what you are worth", Math.round((a.have.reduce((s, x) => s + x.v, 0) - a.owe.reduce((s, x) => s + x.v, 0)) * 100) / 100, worthView(d, T).total);
  eq("an empty account is not worth a line", accountsView({ accounts: [{ id: "x", name: "Old one", type: "Checking", balance: 0 }] }).have.length, 0);
  eq("the bills before payday are the ones that were taken out", [m.due.map((x) => x.n), m.due.reduce((s, x) => s + x.v, 0)], [["Riverside Apartments"], m.owed]);
  eq("yours, the bills and the savings are the whole account", Math.round((m.safe + m.owed + m.aside) * 100) / 100, m.now);
  eq("the last payments, newest first, without moves between your own accounts", [l.length, l.every((x, i) => !i || x.on <= l[i - 1].on), l.some((x) => /transfer/i.test(x.n)), l[0].v < 0], [12, true, false, true]);
  eq("six months, this one last", [f.length, f.at(-1).m, f.at(-1).in], [6, "2026-12", 3900]);
  eq("a month is what came in and what went out", near(f.at(-1).out, spendingView(d, T).total), true);
  eq("months before there was anything are left out", flowView({ txns: [{ kind: "in", date: "2026-11-02", amount: 5 }] }, T).map((x) => x.m), ["2026-11", "2026-12"]);
  const o = openingsView(d, rank(d, board(T)), T).rows.filter((x) => !x.star);
  const both = (x) => x.fit * 0.6 + x.odds * 0.4;
  eq("openings are ordered by the two numbers they show", [o.length > 5, o.every((x) => x.odds != null), o.every((x, i) => !i || both(x) <= both(o[i - 1]) + 1e-9)], [true, true, true]);
}

console.log("looking for something");
{
  const d = person(T), k = (q) => find(d, q, T).hits.map((h) => h.k);
  const n = find(d, "noodle", T), all = d.txns.filter((t) => /NOODLE/.test(t.note));
  eq("a shop, and what it has come to", [n.paid.n, n.paid.v, n.hits[0].go], [all.length, Math.round(all.reduce((s, t) => s + t.amount, 0) * 100) / 100, "money/spending"]);
  eq("words match from their start", [k("nood").length > 0, find(d, "rent", T).hits.some((h) => /Current/.test(h.t))], [true, false]);
  eq("and from the middle when nothing starts that way", find(d, "uper", T).hits[0].t, "Supermarket");
  eq("every word has to be there", [find(d, "gym friend", T).hits.map((h) => h.t), find(d, "gym zebra", T).hits.length], [["Gym with a friend"], 0]);
  eq("a company leads to where it stands", (({ k, id, go }) => [k, id, go])(find(d, "juniper", T).hits.find((h) => h.k === "application")), ["application", "a3", "career/talks"]);
  eq("an amount finds the payment", find(d, "$" + d.txns.at(-1).amount, T).hits.some((h) => h.k === "payment" && h.v === -d.txns.at(-1).amount), true);
  eq("it looks in all five places", [k("dentist")[0], k("lake").includes("trip"), k("read before")[0], k("receipt")[0], k("oil change")[0], k("harbor")[0], k("roth")[0]], ["plan", true, "habit", "idea", "upkeep", "project", "account"]);
  eq("one letter is not a question", find(d, "a", T), { hits: [], paid: null });
  eq("nothing in the file, nothing found", find({}, "rent", T).hits.length, 0);
  eq("a list of employers you never wrote to stays out of it", k("big name").length, 0);
}

console.log("plain words");
{
  const w = (q) => { const { t, on, at } = read(q, T); return [t, on, at]; };
  eq("a day and a time", w("dentist friday 9:30"), ["Dentist", "2027-01-01", "09:30"]);
  eq("half past two is the afternoon", w("eye doctor friday 2:30"), ["Eye doctor", "2027-01-01", "14:30"]);
  eq("tonight, noon, tomorrow", [w("movie tonight 7pm"), w("lunch with casey sat noon"), w("call dana tomorrow")], [["Movie", T, "19:00"], ["Lunch with casey", "2027-01-02", "12:00"], ["Call dana", "2026-12-28", ""]]);
  eq("a date without a year is the next one", [w("oil change jan 5"), w("exam 1/14 8am"), w("party 12/27")], [["Oil change", "2027-01-05", ""], ["Exam", "2027-01-14", "08:00"], ["Party", T, ""]]);
  eq("today's weekday means a week from now", w("sunday brunch"), ["Brunch", "2027-01-03", ""]);
  eq("in two weeks, on the 1st", [w("meeting in 2 weeks at 3pm"), w("pay rent on the 1st")], [["Meeting", "2027-01-10", "15:00"], ["Pay rent", "2027-01-01", ""]]);
  eq("words that only look like days are left alone", ["satin sheets", "marathon training", "book club feb 30", "what if the cat sings"].map((q) => w(q)[1]), ["", "", "", ""]);
  eq("money and a day of the month make a bill", (({ t, v, dom }) => [t, v, dom])(read("gym $25 on the 12th", T)), ["Gym", 25, 12]);
  const again = (q) => { const { t, on, at, rep } = read(q, "2026-12-28"); return [t, on, at, rep && [rep.unit, rep.n, rep.days.join(""), rep.until || ""]]; };
  eq("a class, said the way you would", again("Drawing class mon wed fri 10am until may 7"), ["Drawing class", "2026-12-28", "10:00", ["week", 1, "135", "2027-05-07"]]);
  eq("every other Tuesday", again("club meeting every other tuesday 6pm"), ["Club meeting", "2026-12-29", "18:00", ["week", 2, "2", ""]]);
  eq("Tuesdays and Thursdays", again("lab every tues and thurs at 1:30 pm"), ["Lab", "2026-12-29", "13:30", ["week", 1, "24", ""]]);
  eq("every month, from the day you name", again("pay rent every month on jan 3"), ["Pay rent", "2027-01-03", "", ["month", 1, "", ""]]);
  eq("weekdays", again("standup every weekday 9am")[3], ["week", 1, "12345", ""]);
  eq("one Friday is one Friday", again("dentist friday 9:30"), ["Dentist", "2027-01-01", "09:30", undefined]);
  eq("until, with nothing repeating, is just a word", again("wait until march 3")[3], undefined);
  eq("nothing in, nothing out", read("", T), { t: "", on: "", at: "", v: 0, dom: 0 });
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
