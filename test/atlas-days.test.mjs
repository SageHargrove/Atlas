/* Things that repeat, taking things back, and the calendar going out and coming in.
   Run: npm test */
import { furnished } from "./fixtures/person.mjs";
import { agenda, parseICS } from "../client/rules/agenda.js";
import { dates, fromRule, rule, toRule } from "../client/rules/repeat.js";
import { act } from "../server/atlas/act.js";
import { calendarView, plans } from "../server/atlas/calendar.js";
import { feed } from "../server/atlas/feed.js";
import { find } from "../server/atlas/find.js";
import { back, undo } from "../server/atlas/undo.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 500) + ", wanted " + String(b).slice(0, 500)); } };
const T = "2026-12-28", ev = (date, r) => ({ date, repeat: rule(r, date) });

console.log("again and again");
eq("Monday, Wednesday, Friday, until the end of term", dates(ev("2027-01-11", { unit: "week", days: [1, 3, 5], until: "2027-01-22" }), "2027-01-01", "2027-12-31"), ["2027-01-11", "2027-01-13", "2027-01-15", "2027-01-18", "2027-01-20", "2027-01-22"]);
eq("every other week keeps its weeks wherever you look from", dates(ev("2027-01-05", { unit: "week", n: 2 }), "2027-02-01", "2027-03-05"), ["2027-02-02", "2027-02-16", "2027-03-02"]);
eq("every other week, two days, starting on the second of them", dates(ev("2027-01-07", { unit: "week", n: 2, days: [2, 4] }), "2027-01-01", "2027-01-31"), ["2027-01-07", "2027-01-19", "2027-01-21"]);
eq("the 31st is the last day of a short month", dates(ev("2027-01-31", { unit: "month" }), "2027-01-01", "2027-05-31"), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
eq("a leap birthday", dates(ev("2024-02-29", { unit: "year" }), "2026-01-01", "2028-12-31"), ["2026-02-28", "2027-02-28", "2028-02-29"]);
eq("nothing before it starts, nothing after it ends", [dates(ev("2027-06-01", { unit: "month" }), "2027-01-01", "2027-05-31"), dates(ev("2026-01-01", { unit: "year", until: "2026-12-31" }), "2027-01-01", "2030-01-01")], [[], []]);
eq("once is once", [rule({ unit: "" }, T), dates({ date: T }, T, T), dates({ date: "soon" }, T, T)], [null, [T], []]);
for (const r of [{ unit: "week", days: [1, 3], until: "2027-05-07" }, { unit: "month", n: 2 }, { unit: "year" }]) { const x = rule(r, "2027-01-11"); eq("written out and read back: " + toRule(x), fromRule(toRule(x), "2027-01-11"), x); }
eq("so many times becomes a last day", fromRule("FREQ=WEEKLY;COUNT=3;BYDAY=TU", "2027-01-05").until, "2027-01-19");
eq("every day is every day of the week", fromRule("FREQ=DAILY", "2027-01-05").days.length, 7);
eq("the second Tuesday is more than this does", [fromRule("FREQ=MONTHLY;BYDAY=2TU", "2027-01-12"), fromRule("FREQ=HOURLY", T)], [null, null]);

console.log("on the calendar");
{
  const d = {}; act(d, { type: "addEvent", t: "Drawing class", on: "2027-01-04", at: "10:00", unit: "week", days: [1, 3], until: "2027-02-26" }, T);
  const id = d.events[0].id, on = () => plans(d, "2027-01-01", "2027-01-20", T).map((e) => e.on.slice(5));
  eq("one event, every day of it", [d.events.length, on()], [1, ["01-04", "01-06", "01-11", "01-13", "01-18", "01-20"]]);
  eq("each day has its own name for the page", new Set(plans(d, "2027-01-01", "2027-01-20", T).map((e) => e.id)).size, 6);
  act(d, { type: "dropEvent", id, on: "2027-01-11" }, T); eq("a cancelled day", on(), ["01-04", "01-06", "01-13", "01-18", "01-20"]);
  act(d, { type: "event", id, t: "Drawing class, room 210", on: "2027-01-04", at: "10:30", unit: "week", days: [1, 3], until: "2027-02-26" }, T);
  eq("moved to another room, and the cancelled day stays cancelled", [plans(d, "2027-01-04", "2027-01-11", T).map((e) => [e.t, e.at, e.on]), calendarView(d, T).own[id].until], [[["Drawing class, room 210", "10:30", "2027-01-04"], ["Drawing class, room 210", "10:30", "2027-01-06"]], "2027-02-26"]);
  eq("looking for it finds the next one, once", find(d, "drawing", T).hits.map((h) => h.on), ["2027-01-04"]);
  act(d, { type: "dropEvent", id, on: "2027-01-18", how: "rest" }, T); eq("dropped the class", on(), ["01-04", "01-06", "01-13"]);
  act(d, { type: "event", id, t: "Just once", on: "2027-01-04" }, T); eq("no longer repeats", [d.events[0].repeat, on()], [undefined, ["01-04"]]);
  act(d, { type: "dropEvent", id }, T); eq("gone", d.events, []);
  eq("the old screen sees repeats too", agenda({ events: [{ id: "x", title: "Club", date: "2027-01-05", repeat: { unit: "week", n: 1, days: [2] } }] }, "2027-01-01", "2027-01-15").map((e) => e.date), ["2027-01-05", "2027-01-12"]);
}

console.log("out and in");
{
  const d = { events: [{ id: "a", title: "Club; weekly, room 3", date: "2027-01-05", time: "18:00", repeat: { unit: "week", n: 2, days: [2], until: "2027-05-04", skip: ["2027-01-19"] } }, { id: "b", title: "Dentist", date: "2027-01-07", time: "" }], recurring: [{ id: "r", name: "Rent", amount: 900, day: 5 }], career: { apps: [{ id: "j", company: "Acme", status: "Interviewing", nextDate: "2027-01-08", nextNote: "Panel é " + "long ".repeat(20) }] } };
  const text = feed(d, T, new Date("2026-12-28T12:00:00Z")), back_ = parseICS(text);
  eq("what goes out comes back the same", back_.events.slice(0, 2).map(({ id, ...e }) => e), [{ date: "2027-01-05", time: "18:00", title: "Club; weekly, room 3", repeat: { unit: "week", n: 2, days: [2], until: "2027-05-04", skip: ["2027-01-19"] } }, { date: "2027-01-07", time: "", title: "Dentist" }]);
  eq("job steps go, money doesn't", [/Acme: Panel/.test(text), /Rent/.test(text)], [true, false]);
  eq("no line is too long for a phone", text.split("\r\n").every((l) => Buffer.byteLength(l) <= 75), true);
  const e = {}; eq("a file comes in", act(e, { type: "events", l: back_.events }, T), "3 added"); eq("and only once", [act(e, { type: "events", l: back_.events }, T), e.events.length], ["Those are all here already", 3]);
  const class_ = parseICS("BEGIN:VEVENT\nUID:c1\nSUMMARY:Lab\nDTSTART;TZID=America/New_York:20270111T130000\nRRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20270208T235959\nEXDATE;TZID=America/New_York:20270118T130000\nEND:VEVENT\nBEGIN:VEVENT\nUID:c1\nRECURRENCE-ID;TZID=America/New_York:20270125T130000\nSUMMARY:Lab, moved\nDTSTART;TZID=America/New_York:20270126T150000\nEND:VEVENT").events;
  const f = {}; act(f, { type: "events", l: class_ }, T); eq("a holiday off and one week moved", plans(f, "2027-01-01", "2027-02-28", T).map((x) => [x.on, x.at, x.t]), [["2027-01-11", "13:00", "Lab"], ["2027-01-26", "15:00", "Lab, moved"], ["2027-02-01", "13:00", "Lab"], ["2027-02-08", "13:00", "Lab"]]);
}

console.log("taking it back");
{
  const at = (d, x) => JSON.stringify({ ...d, _rev: 0, ...x });
  const p = furnished(T), H = p.life.habits[0].id, TRIP = p.life.trips[0], P = p.work.projects[0].id, APP = p.career.apps[0].id;
  const tries = [{ type: "addEvent", t: "x", on: T }, { type: "dropEvent", id: p.events[1].id }, { type: "dropTrip", id: TRIP.id }, { type: "todo", trip: TRIP.id, id: TRIP.todo[1].id, done: !TRIP.todo[1].done }, { type: "dropTodo", trip: TRIP.id, id: TRIP.todo[1].id }, { type: "habit", id: H, done: true }, { type: "dropHabit", id: H }, { type: "app", id: APP, over: true }, { type: "app", id: APP, stage: 4 }, { type: "addApp", co: "Acme", role: "x" }, { type: "project", id: P, status: "done" }, { type: "addStep", id: P, t: "x" }, { type: "addIdea", t: "x" }, { type: "dropCat", id: "groc" }, { type: "addAccount", n: "Jar", t: "Checking", v: "5" }, { type: "setting", lands: 4000 }, { type: "fill", text: "habit | Floss\nread | A book\nidea | A thing" }];
  const wrong = []; for (const a of tries) { const d = furnished(T), was = structuredClone(d); act(d, a, T); const did = at(d) !== at(was), then = at(d), n = structuredClone(d); undo(d, back(was, d)); const u = structuredClone(d); if (!did || at(d) !== at(was)) wrong.push(a.type); undo(d, back(n, u)); if (at(d) !== then) wrong.push("again: " + a.type); }
  eq(tries.length + " kinds of change, each one undone and redone to the letter", wrong, []);
  const d = furnished(T), was = structuredClone(d); act(d, { type: "dropEvent", id: d.events[0].id }, T); const ops = back(was, d);
  d.txns.push({ id: "new", date: T, kind: "out", amount: 5, note: "Coffee" }); act(d, { type: "addEvent", t: "Later", on: T }, T); undo(d, ops);
  eq("what happened since is left alone", [d.events[0].id === was.events[0].id, d.events.at(-1).title, d.txns.at(-1).id], [true, "Later", "new"]);
  const e = furnished(T), w = structuredClone(e); act(e, { type: "app", id: APP, over: true }, T); const o = back(w, e); act(e, { type: "app", id: APP, stage: 4 }, T); const now = at(e); let said = 0; try { undo(e, o); } catch (x) { said = x.status; }
  eq("changed again since: it says no and touches nothing", [said, at(e) === now], [409, true]);
}
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
