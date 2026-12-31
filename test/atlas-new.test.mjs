/* Months, birthdays, plans read out of a repo, and money day by day.
   Run: npm test */
import { furnished, person } from "./fixtures/person.mjs";
import { act } from "../server/atlas/act.js";
import { birthdaysView } from "../server/atlas/birthdays.js";
import { gridView } from "../server/atlas/calendar.js";
import { letter } from "../server/atlas/career.js";
import { find } from "../server/atlas/find.js";
import { cashView } from "../server/atlas/money.js";
import { feedView, squares, yardView } from "../server/atlas/projects.js";
import { shape } from "../server/atlas/shape.js";
import { back, undo } from "../server/atlas/undo.js";
import { fetchSpecs, readTasks, specOf } from "../server/specs.js";
import { fetchRepoSessions, lately, tokenOn } from "../server/sessions.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 500) + ", wanted " + String(b).slice(0, 500)); } };
const T = "2026-12-28", no = (f) => { try { f(); return "went through"; } catch (e) { return e.message; } };

console.log("a month");
{
  const d = shape(furnished(T)), g = (m) => gridView(d, T, m), now = g("2026-12"), next = g("2027-03"), was = g("2026-10"), on = (x, t) => x.rows.filter((e) => e.t === t).map((e) => e.on);
  eq("whole weeks, Sunday to Saturday", [now.from, now.to, next.from, next.to], ["2026-11-29", "2027-01-02", "2027-02-28", "2027-04-03"]);
  eq("bills turn up in every month there is", [on(next, "Phone"), on(g("2028-07"), "Gym")], [["2027-03-03", "2027-04-03"], ["2028-07-12"]]);
  eq("the rent already went out in October", was.rows.filter((e) => e.t === "Riverside Apartments").map((e) => [e.on, e.done]), [["2026-10-01", true]]);
  eq("and so did the paydays", on(was, "Payday").length >= 2, true);
  const fresh = shape({ recurring: [{ id: "z", name: "New thing", amount: 10, day: 5, freq: "m" }] });
  eq("a bill added today was not owed last spring", [gridView(fresh, T, "2026-04").rows.length, gridView(fresh, T, "2027-04").rows.length], [0, 1]);
  eq("nothing at all is still a month", gridView(shape({}), T, "2027-02").rows, []);
  eq("only one of each", new Set(now.rows.map((e) => e.id)).size, now.rows.length);
}
console.log("birthdays");
{
  const d = furnished(T), B = (t = T) => birthdaysView(shape(d), t); delete d.life.birthdays;
  act(d, { type: "addBirthday", n: "Robin", on: "1998-01-04", gift: "Tea", v: "$20" }, T); act(d, { type: "addBirthday", n: "Casey", on: "03-19" }, T); act(d, { type: "addBirthday", n: "Leap", on: "2000-02-29" }, T);
  eq("soonest first, with the age if there is a year", B().rows.map((r) => [r.n, r.on, r.in, r.turns]), [["Robin", "2027-01-04", 7, 29], ["Leap", "2027-02-28", 62, 27], ["Casey", "2027-03-19", 81, 0]]);
  const id = d.life.birthdays[0].id; eq("the gifts still to get", B().soon, 20);
  act(d, { type: "birthday", id, got: true }, T); eq("got it", [B().rows[0].got, B().soon], [true, 0]);
  eq("and next year it is waiting again", birthdaysView(shape(d), "2027-06-01").rows.find((r) => r.n === "Robin").got, false);
  eq("on the calendar every year", [gridView(shape(d), T, "2027-01"), gridView(shape(d), T, "2029-01")].map((g) => g.rows.filter((e) => e.k === "bday").map((e) => [e.on, e.t])), [[["2027-01-04", "Robin's birthday"]], [["2029-01-04", "Robin's birthday"]]]);
  eq("needs a name and a day", [no(() => act(d, { type: "addBirthday", n: "", on: "03-01" }, T)), no(() => act(d, { type: "addBirthday", n: "X", on: "soon" }, T))], ["Write a name first.", "Pick a date."]);
  eq("can be looked for", find(d, "robin", T).hits.map((h) => [h.k, h.go]), [["birthday", "calendar/birthdays"]]);
  const was = structuredClone(d); act(d, { type: "dropBirthday", id }, T); undo(d, back(was, d)); eq("and comes back when undone", B().rows.length, 3);
  eq("one line adds one, and twice is once", [act(d, { type: "fill", text: "birthday | Dana | 07-08 | Socks | 15" }, T), act(d, { type: "fill", text: "birthday | Dana | 07-08" }, T)], ["1 added.", "1 already here."]);
}
console.log("a plan in a repo");
{
  eq("where plans are kept", ["openspec/changes/add-login/tasks.md", "openspec/changes/archive/2026-05-01-first-map/tasks.md", "specs/003-search-page/tasks.md", ".kiro/specs/photo_upload/tasks.md", "packages/a/openspec/changes/x/tasks.md", "docs/tasks.md", "openspec/changes/tasks.md"].map((p) => specOf(p)),
    [{ n: "add login", over: false }, { n: "first map", over: true }, { n: "search page", over: false }, { n: "photo upload", over: false }, { n: "x", over: false }, null, null]);
  eq("boxes, and what is left", readTasks("## 1. Map\n- [x] 1.1 Draw it\n- [ ] 1.2 Label `rivers`\n  - [X] small one\n* [ ] [P] [US1] Zoom\nnot - [ ] this"), { a: 2, b: 4, left: ["Label rivers", "Zoom"] });
  let calls = []; const box = (t) => ({ content: Buffer.from(t).toString("base64") }), files = { s1: "- [x] a\n- [ ] b", s2: "- [x] c\n- [ ] d", s3: "no boxes" };
  const gh = async (p) => { calls.push(p); return p.includes("/trees/") ? { tree: [{ type: "blob", path: "openspec/changes/one/tasks.md", sha: "s1" }, { type: "blob", path: "openspec/changes/archive/2026-01-02-two/tasks.md", sha: "s2" }, { type: "blob", path: "specs/three/tasks.md", sha: "s3" }, { type: "blob", path: "src/a.js", sha: "s4" }] } : box(files[p.split("/").pop()]); };
  const got = await fetchSpecs(gh, "sam-rivers-example/harbor", "main"); eq("one that was archived is finished", got.map((s) => [s.n, s.a, s.b]), [["one", 1, 2], ["two", 2, 2]]);
  calls = []; await fetchSpecs(gh, "sam-rivers-example/harbor", "main", got); eq("what didn't change isn't read again", calls.length, 2);
  const many = Array.from({ length: 300 }, (_, i) => ({ type: "blob", path: `openspec/changes/part-${i}/tasks.md`, sha: "m" + i })), slow = async (p) => (p.includes("/trees/") ? { tree: many } : (await new Promise((r) => setTimeout(r, Math.random() * 3)), box("- [x] a\n- [ ] b")));
  eq("hundreds of plans, all read and still in order", (await fetchSpecs(slow, "sam-rivers-example/harbor", "main")).map((s) => s.sha).join(), many.map((f) => f.sha).join());
}
console.log("where the work has got to");
{
  eq("one token for everybody", [tokenOn("abc", "sam"), tokenOn("", "sam"), tokenOn(undefined, "sam")], ["abc", undefined, undefined]);
  eq("or one for each owner", ["sam", "Harbor-Games", "somebody"].map((o) => tokenOn("sam:abc,harbor-games:def", o)), ["abc", "def", undefined]);
  eq("and one for the rest", ["sam", "somebody"].map((o) => tokenOn("sam:abc, xyz", o)), ["abc", "xyz"]);
  const push = (ref, timestamp) => ({ ref: "refs/heads/" + ref, timestamp });
  eq("newest push first, only branches still there", lately([push("old", "2026-12-01"), push("gone", "2026-12-20"), push("main", "2026-12-19"), push("night", "2026-12-18"), push("night", "2026-12-02")], ["main", "old", "night"], "main"), ["night", "old"]);
  eq("no history is no branches", lately({ missing: true }, ["main"], "main"), []);
  const real = globalThis.fetch, asked = [], commit = (sha, message) => ({ sha, commit: { message, author: { date: new Date().toISOString() } } });
  const say = (night) => (globalThis.fetch = async (u, o) => {
    const p = u.replace("https://api.github.com/repos/sam-rivers-example/harbor", ""); asked.push([p, o.headers.authorization]);
    const j = p === "" ? { default_branch: "main" } : p.startsWith("/branches") ? [{ name: "main" }, { name: "night" }] : p.startsWith("/activity") ? [push("night", "2026-12-18")] : p.startsWith("/compare") ? night
      : p.startsWith("/commits?sha=night") ? [commit("b", "Night work")] : p.startsWith("/commits") ? [commit("a", "Main work")] : p.includes("/trees/") ? { tree: [{ type: "blob", path: "specs/one/tasks.md", sha: p.includes("night") ? "n" : "m" }] }
      : { content: Buffer.from(p.endsWith("/n") ? "- [x] a" : "- [ ] a").toString("base64") };
    return { ok: true, status: 200, json: async () => j };
  });
  say({ ahead_by: 3, behind_by: 0 }); const r = await fetchRepoSessions("sam-rivers-example/harbor", "sam-rivers-example:abc,other:def");
  eq("read from the branch the work is on", [r.live, r.specs[0].a, r.commits.map((c) => c.t).sort(), r.branches], ["night", 1, ["Main work", "Night work"], []]);
  eq("with the token for that owner", [...new Set(asked.map((a) => a[1]))], ["Bearer abc"]);
  say({ ahead_by: 3, behind_by: 2 }); const q = await fetchRepoSessions("sam-rivers-example/harbor", "");
  eq("but not when it is missing something main has", [q.live, q.specs[0].a], [undefined, 0]);
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) }); const gone = await fetchRepoSessions("sam-rivers-example/harbor", "", r);
  eq("a repo it can't see any more keeps what it had", [gone.specs, gone.commits], [r.specs, r.commits]);
  globalThis.fetch = real;
}
console.log("how far along");
{
  const d = furnished(T), p = () => yardView(shape(d), T, Date.parse(T + "T12:00:00Z")).rows.find((r) => r.id === "p2"), r = d.work.sessions.repos.find((x) => x.repo === "sam-rivers-example/harbor");
  r.specs = [{ n: "sign in", sha: "a", a: 3, b: 4, left: ["Expired links"] }, { n: "map", sha: "b", a: 2, b: 2, over: true, left: [] }]; d.work.ideas = [];
  eq("specs and steps together", p().sq, { done: 10, spec: 4, loose: 0, all: 14, pct: 71 });
  act(d, { type: "addIdea", t: "Works on slow wifi", project: "p2" }, T); act(d, { type: "addIdea", t: "For nobody" }, T);
  eq("feedback no spec covers counts against it", p().sq, { done: 10, spec: 4, loose: 1, all: 15, pct: 66 });
  const id = d.work.ideas.find((x) => x.projectId).id; act(d, { type: "idea", id, done: true }, T); eq("until it is done", [p().sq.pct, p().loose.map((x) => x.done)], [73, [true]]);
  act(d, { type: "idea", id, project: "" }, T); eq("or belongs to something else", p().sq.all, 14);
  eq("never says 100 until it is", squares({ tracks: [] }, { specs: [{ a: 999, b: 1000 }] }, []).pct, 99);
  eq("nothing written down has no percent", squares({}, null, []).pct, null);
  eq("what is still open comes first", p().specs.map((s) => s.n), ["sign in", "map"]);
  eq("the newest push first, with its project", feedView(shape(d), T).slice(0, 1).map((x) => [typeof x.t, ["Atlas", "Harbor"].includes(x.p)]), [["string", true]]);
  eq("needs a project that exists", no(() => act(d, { type: "addIdea", t: "x", project: "nope" }, T)), "That item no longer exists. Refresh the page.");
  eq("feedback by line", [act(d, { type: "fill", text: "idea | Bigger buttons | Harbor" }, T), d.work.ideas[0].projectId], ["1 added.", "p2"]);
}
console.log("money and jobs");
{
  const d = shape(person(T)), c = cashView(d, T);
  eq("today is what is there now", c.line.at(-1), 1486.2 + 7714);
  eq("a day for every day", [c.line.length > 150, c.line.every(Number.isFinite)], [true, true]);
  eq("each account has its own", Object.keys(c.each).sort(), ["chk", "sav"]);
  const e = { accounts: [{ id: "a", name: "A", type: "Checking", balance: 100 }], txns: [{ id: "1", date: "2026-12-26", kind: "out", amount: 30, accountId: "a", note: "x" }, { id: "2", date: "2026-12-27", kind: "in", amount: 50, accountId: "a", note: "y" }] };
  eq("worked back from now", cashView(shape(e), T), { from: "2026-12-26", line: [50, 100, 100], each: {} });
  eq("no bank, no line", cashView(shape({}), T), { from: T, line: [], each: {} });
  eq("letters", [80, 60, 50, 20].map(letter), ["S", "A", "B", "C"]);
}
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
