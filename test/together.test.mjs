/* The features where a quiet mistake costs something real: a job drawn in the
   wrong city, an application sent twice or marked sent when it wasn't.
   Run: npm test */
import { fromPaste, parseListing } from "../server/listing.js";
import { metroOf } from "../server/places.js";
import { classifyPosting } from "../server/jobs.js";
import { buildCities, stillOpen } from "../client/rules/bothMap.js";
import { enqueue, buildBrief, readResults, applyResults, missingProfile } from "../client/rules/applyQueue.js";
import { agenda, parseICS } from "../client/rules/agenda.js";
import { trackPct, headline, shares, pace } from "../client/rules/workLogic.js";
import { DEFAULT_CITIES } from "../client/rules/careerData.js";
import { CITY_XY } from "../client/rules/usMap.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + a + ", wanted " + b); }
};
const names = DEFAULT_CITIES.map((c) => c.name);

console.log("places");
eq("a suburb is its city", metroOf("Carlsbad , CA", names), "San Diego");
eq("Bronx is New York", metroOf("Bronx, NY", names), "New York");
eq("Buffalo, New York is not New York City", metroOf("Buffalo, New York", names), "Buffalo");
eq("Portland, ME is not Oregon", metroOf("Portland, ME", names), null);
eq("Columbus, GA is not Ohio", metroOf("Columbus, GA", names), null);
eq("Columbia, SC", metroOf("Columbia, SC", names), "Columbia SC");
eq("Columbia, MD is not South Carolina", metroOf("Columbia, MD", names), null);
eq("Arlington, TX is not Virginia", metroOf("Arlington, TX", names), null);
eq("Fort Worth stays Fort Worth", metroOf("Fort Worth, Texas", names), "Fort Worth");
eq("every city on the list is on the map", names.filter((n) => !CITY_XY[n]), []);

console.log("pasted listings");
const tabbed = "Title\tLocation\tDate Posted\tFeatured\nArt Teacher\nExample School\tDenver , CO\tNov 06, 2026\tYes\nCamp Guide\nExample School\tDenver , CO\tOct 30, 2026\tYes\nMath Tutor, Part Time\nExample Center\tBoulder , CO\t11/10/2026\tYes\nBroken row with no place\tNov 11, 2026";
const P = parseListing(tabbed);
eq("three rows read, one reported unreadable", [P.jobs.length, P.bad.length], [3, 1]);
eq("title and employer split", [P.jobs[0].title, P.jobs[0].company, P.jobs[0].location, P.jobs[0].posted], ["Art Teacher", "Example School", "Denver, CO", "2026-11-06"]);
const F = fromPaste(tabbed, ["teaching"], "2026-11-12");
eq("only the kinds asked for", F.kept.map((j) => [j.family, j.seasonal]), [["teaching", false], ["teaching", true]]);
eq("same page twice gives the same ids", fromPaste(tabbed, ["teaching"]).kept.map((j) => j.id), F.kept.map((j) => j.id));
eq("full text never reaches the cache", "_full" in classifyPosting({ id: "1", title: "Art Teacher", _full: "long" }), false);

console.log("joining the two searches");
const B = buildCities({ cities: DEFAULT_CITIES, mine: [{ id: "a", location: "Denver, CO", adj: 90000 }, { id: "b", location: "Raleigh, NC", adj: 99000 }, { id: "r", remote: true }],
  theirs: [{ title: "Art Teacher", location: "Denver, CO" }, { title: "Tutor", location: "Racine, WI" }] });
eq("the shared city is first", [B.cities[0].name, B.cities[0].kind], ["Denver", "both"]);
eq("remote is counted apart, unknown towns are kept", [B.remote, B.elsewhere.length], [1, 1]);
eq("old postings age out", stillOpen([{ posted: "2026-01-01" }, { posted: "2026-12-01" }], new Date("2026-12-26")).length, 1);

console.log("apply queue");
const J = { id: "gh:1", company: "Acme", title: "Web Designer", url: "https://boards.greenhouse.io/acme/jobs/1", location: "Denver, CO", comp: 60000, cat: "enterprise" };
const q1 = enqueue([J, J, { ...J, id: "2", title: "No link", url: "" }], [], []);
eq("no duplicates, no linkless jobs", [q1.added, q1.skipped.map((s) => s.why)], [1, ["already queued", "no posting link"]]);
eq("never queue what you already applied to", enqueue([J], [], [{ company: "acme", role: "Web Designer", status: "Applied" }]).added, 0);
eq("a tracked target can be queued", enqueue([J], [], [{ company: "Acme", role: "Web Designer", status: "Target" }]).added, 1);
const Q = q1.queue.map((x) => ({ ...x, state: "approved", letter: "Dear Hiring Team," }));
const brief = buildBrief(Q, { name: "Test Person", phone: "" });
eq("brief carries the answers and skips blanks", [brief.includes("Test Person"), brief.includes("Phone:")], [true, false]);
eq("pasting the brief itself marks nothing applied", readResults(brief, Q), []);
eq("result line reads", readResults("- " + Q[0].id + " | applied | confirmation seen", Q), [{ id: Q[0].id, state: "applied", note: "confirmation seen" }]);
eq("a hedge is not an application", readResults(Q[0].id + " | probably applied | ?", Q), []);
eq("unknown id ignored", readResults("qzzzzzzzzz | applied | x", Q), []);
let n = 0; const uid = () => "u" + n++;
const C0 = { apps: [{ id: "t", company: "Acme", role: "Web Designer", status: "Target" }], settings: { applyQueue: Q } };
const C1 = applyResults([{ id: Q[0].id, state: "applied", note: "" }], C0, "2026-12-26", uid);
eq("the tracked target becomes Applied, not a second row", C1.apps.map((a) => [a.id, a.status, a.dateApplied]), [["t", "Applied", "2026-12-26"]]);
eq("blocked never touches the tracker", applyResults([{ id: Q[0].id, state: "blocked", note: "asked GPA" }], C0, "2026-12-26", uid).apps[0].status, "Target");
eq("a late 'blocked' can't undo an application", applyResults([{ id: Q[0].id, state: "blocked" }], C1, "2026-12-27", uid).settings.applyQueue[0].state, "applied");
eq("missing essentials are named", missingProfile({ name: "a", email: "b" }).length, 3);

console.log("calendar");
const D = { recurring: [{ id: "r", name: "Rent", amount: 900, day: 31, freq: "m" }, { id: "y", name: "Domain", amount: 12, day: 5, month: 1, freq: "y" }], txns: [], cats: [],
  career: { apps: [{ id: "a", company: "Fernwood", status: "Interviewing", nextDate: "2027-01-06" }, { id: "b", company: "Gone", status: "Rejected", nextDate: "2027-01-08" }] },
  work: { projects: [{ id: "p", name: "Recipe box" }], goals: [{ id: "g", projectId: "p", t: "ship it", date: "2027-01-19" }] }, events: [{ id: "e", title: "Dentist", date: "2027-01-02", time: "09:00" }] };
eq("everything lands once, in order", agenda(D, "2026-12-26", "2027-01-31").map((e) => e.date + " " + e.title),
  ["2026-12-28 Rent", "2027-01-02 Dentist", "2027-01-05 Domain", "2027-01-06 Fernwood: interview step", "2027-01-19 Recipe box: ship it", "2027-01-28 Rent"]);
const ics = parseICS("BEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Finals\\, day 1\r\nDTSTART;VALUE=DATE:20270315\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:2\r\nSUMMARY:Class\r\nDTSTART;TZID=America/New_York:20270105T110000\r\nRRULE:FREQ=WEEKLY\r\nEND:VEVENT");
eq("ics import", [ics.events.map((e) => [e.date, e.time, e.title]), ics.repeating], [[["2027-03-15", "", "Finals, day 1"], ["2027-01-05", "11:00", "Class"]], 0]);
eq("and the class keeps repeating", ics.events[1].repeat, { unit: "week", n: 1, days: [2] });

console.log("projects");
eq("empty track is 0", trackPct({ items: [] }), 0);
eq("headline is the first unfinished track", headline({ tracks: [{ name: "MVP", items: [{ done: true }] }, { name: "v1", items: [{ done: true }, {}] }] }), { track: "v1", pct: 50 });
eq("all-zero sliders split evenly", shares([{ id: "a", status: "active" }, { id: "b", status: "active" }]), { a: 50, b: 50 });
eq("last week's readings don't poison this week's pace", pace([{ date: "2026-12-18", pct: 95 }, { date: "2026-12-21", pct: 10 }, { date: "2026-12-23", pct: 70 }], 0, new Date("2026-12-23T12:00:00")).state, "hot");

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
