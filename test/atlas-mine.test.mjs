/* Making it yours: which pages there are, where the job search looks, and a
   second search for somebody else. Run: npm test */
import { board, furnished } from "./fixtures/person.mjs";
import { act } from "../server/atlas/act.js";
import { rank } from "../server/atlas/career.js";
import { PLACES } from "../server/atlas/mine.js";
import { back, undo } from "../server/atlas/undo.js";
import { view } from "../server/atlas/view.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 500) + ", wanted " + String(b).slice(0, 500)); } };
const T = "2026-12-28", see = (d) => view(d, { today: T, tz: 0, ranked: rank(d, board(T)) }), no = (f) => { try { f(); return "went through"; } catch (e) { return e.message; } };

console.log("pages");
{
  const d = furnished(T), was = structuredClone(d), P = () => see(d).mine.places;
  eq("untouched, all four are there", P().map((p) => [p.n, p.off]), Object.values(PLACES).map((n) => [n, false]));
  act(d, { type: "place", id: "calendar", off: true }, T); eq("one can be turned off", P().map((p) => p.off), [false, false, false, true]);
  eq("and what is in it stays", see(d).life.trips.length, see(was).life.trips.length);
  eq("only the pages there are", [no(() => act(d, { type: "place", id: "life", off: true }, T)), no(() => act(d, { type: "place", id: "constructor", off: true }, T))], ["Which page?", "Which page?"]);
  act(d, { type: "place", id: "career", off: true }, T);
  eq("two always stay", no(() => act(d, { type: "place", id: "money", off: true }, T)), "Keep at least two pages.");
  act(d, { type: "place", id: "career", off: false }, T); eq("and back on", P().filter((p) => p.off).length, 1);
  const old = furnished(T); old.settings.places = { life: { off: true }, money: { n: "Cash", color: "sea" } }; eq("what an older version kept does no harm", see(old).mine.places.map((p) => [p.n, p.off]), Object.values(PLACES).map((n) => [n, false]));
}
console.log("somebody new");
{
  const d = { settings: { fresh: true } }; eq("is asked, and has no second search", [see(d).mine.fresh, see(d).career.both.on, see({}).mine.fresh, see({ _rev: 1 }).career.both.on], [true, false, true, false]);
  act(d, { type: "chosen" }, T); eq("once", [see(d).mine.fresh, see(d).career.both.on], [false, false]);
  eq("nobody who was here before is asked", see(furnished(T)).mine.fresh, false);
}
{
  /* nothing in a new account may be a guess about whoever opened it */
  const v = view({ settings: { fresh: true } }, { today: T, tz: 0, ranked: rank({ settings: { fresh: true } }, board(T)) }), C = v.career, L = v.life;
  eq("nothing is assumed about work", [C.openings.look.on, C.openings.look.partner.on, C.openings.look.partner.kinds, C.openings.look.only, C.openings.look.never, C.openings.rows, C.you.level, C.offer.home], [[], false, [], [], "", [], null, 100]);
  eq("or about money and home", [v.money.accounts.have, v.money.accounts.owe, v.money.bills.rows, v.money.spending.cats, v.money.loans, v.set.lands, L.car.mine.n, L.car.budget.monthly, L.car.budget.aprPct, L.car.cap, L.homes.rows, L.nights, L.trips], [[], [], [], [], [], 0, "", 0, 0, 0, [], [], []]);
}
console.log("the job search");
{
  const d = furnished(T), O = () => see(d).career, all = O(), base = { type: "lookFor", on: all.openings.look.on, never: "" }, city = all.both.cities.find((c) => c.kind === "both").n;
  eq("the second search is as it was", [all.both.on, all.both.name, all.both.theirs > 0], [true, "Robin", true]);
  act(d, { ...base, cities: [city, "Atlantis"] }, T);
  const one = O(); eq("one city, and work from anywhere", [one.openings.look.only, one.both.cities.map((c) => c.n), one.openings.seen < all.openings.seen, one.openings.rows.every((r) => r.city === "Remote" || r.city.includes(city))], [[city], [city], true, true]);
  act(d, { ...base, cities: [] }, T); eq("none is all of them", O().openings.seen, all.openings.seen);
  act(d, { ...base, partner: { on: true, name: "Maya", kinds: ["nursing", "data"] } }, T);
  const two = O().both; eq("somebody in another line of work", two.name, "Maya");
  eq("needs to be some line of work", no(() => act(d, { ...base, partner: { on: true, name: "Maya", kinds: ["nonsense"] } }, T)), "Pick at least one job type for them.");
  act(d, { ...base, partner: { on: false, name: "", kinds: [] } }, T); const off = O(); eq("and off is off", [off.both.on, off.both.theirs, off.openings.rows.some((r) => r.both)], [false, 0, false]);
}
console.log("said to Claude");
{
  const d = { settings: { fresh: true } }, fill = (text) => act(d, { type: "fill", text }, T), S = () => d.career.settings;
  const said = fill("work | Design, teaching\npartner | Maya | healthcare\nemployer | Acme | https://boards.greenhouse.io/acme\ncity | Denver | Near family\nwork | wizardry\nemployer | Evil | https://10.0.0.1/jobs");
  eq("job types, a second search, an employer and a note on a city", [S().jobFamilies, S().partner, S().boards.map((b) => [b.company, b.kind, b.token]), S().cities.find((c) => c.name === "Denver").note], [["design", "teaching"], { on: true, name: "Maya", kinds: ["health"] }, [["Acme", "greenhouse", "acme"]], "Near family"]);
  eq("what isn't one is refused in words", [/isn't one of the job types/.test(said), /isn't a job board/.test(fill("employer | Evil | https://10.0.0.1/jobs\nemployer | Acme | https://boards.greenhouse.io/acme"))], [true, true]);
  const was = JSON.stringify(d.career); fill("work | design\npartner | Maya | healthcare\nemployer | Acme | https://boards.greenhouse.io/acme\ncity | Denver | Near family"); eq("twice is once", JSON.stringify(d.career), was);
}
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
