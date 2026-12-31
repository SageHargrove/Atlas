/* Lists: habits, chores, and a backlog. */
import { el, html, all, top, fold, some, cap, press, pressed, adder, tidy, tidyButton, left } from "../parts.js";
import { today } from "../store.js";

/* ---------- habits ---------- */
export function habits(c) {
  const H = c.v().life.habits, T = tidy("habits"), best = H.reduce((m, h) => (h.run > (m?.run || 0) ? h : m), null), T0 = today();
  const p = el`<div>${top("Habits", H.length ? `${H.filter((h) => h.days[27]).length} of ${H.length}` : "", H.length ? `Done today. ${best ? `Best streak: ${best.n}, ${some(best.run, "day")}.` : ""}`.trim() : "No habits yet.")}
    <ul class="habit">${H.map((h) => html`<li><span>${h.n}</span><b>${T ? html`<button type="button" class="quiet drop" data-id="${h.id}" aria-label="Stop tracking ${h.n}">Remove</button>` : h.run ? some(h.run, "day") : ""}</b><div>${h.days.map((v, i) => (i < 27 ? html`<u class="${v ? "in" : ""}"></u>` : html`<button type="button" class="now" aria-pressed="${!!v}" data-id="${h.id}" data-k="h-${h.id}" aria-label="${h.n}, today"></button>`))}</div></li>`)}</ul><div class="tools"></div></div>`;
  all(p, ".now").forEach((q) => q.addEventListener("click", () => { const v = !pressed(q); press(q, v); c.do({ type: "habit", id: q.dataset.id, on: T0, done: v }); }));
  all(p, ".drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropHabit", id: q.dataset.id })));
  p.querySelector(".tools").append(adder(c, { id: "habit", say: "Add a habit", open: !H.length, fields: [{ k: "n", say: "Habit", hint: "Read before bed", need: 1, max: 40, wide: 1 }], make: (v) => ({ type: "addHabit", ...v }) }), tidyButton(c, "habits", H.length > 0));
  return p;
}

/* ---------- shelf ---------- */
const VERB = { Read: "Finished", Play: "Finished", Watch: "Watched" };
let kind = "Read";
export function shelf(c) {
  const S = c.v().life.shelf, T = tidy("shelf"), L = S[kind], any = Object.values(S).some((l) => l.length);
  const p = el`<div>${top("Backlog", Object.values(S).reduce((a, l) => a + l.length, 0) || "", any ? "" : "Nothing saved yet.")}<div class="sort" role="group" aria-label="Type">${Object.keys(S).map((k) => html`<button type="button" aria-pressed="${k === kind}" data-k="k-${k}" data-s="${k}">${k}${S[k].length ? html` <small>${S[k].length}</small>` : ""}</button>`)}</div>
    <ul class="spines">${L.map((x) => html`<li><span>${x.t}</span>${T ? html`<button type="button" class="quiet done" data-id="${x.id}">${VERB[kind]}</button><button type="button" class="quiet drop" data-id="${x.id}" aria-label="Remove ${x.t}">Remove</button>` : ""}</li>`)}</ul><div class="two">${L.length > 1 ? html`<button class="go" type="button">Pick for me</button>` : ""}</div><div class="tools"></div></div>`, ul = p.querySelector(".spines");
  all(p, ".sort button").forEach((q) => q.addEventListener("click", () => { kind = q.dataset.s; c.redraw(); }));
  all(p, ".done").forEach((q) => q.addEventListener("click", () => { c.do({ type: "shelf", id: q.dataset.id, done: true }); }));
  all(p, ".drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropShelf", id: q.dataset.id })));
  p.querySelector(".go")?.addEventListener("click", () => {
    const li = all(ul, "li"), end = Math.floor(Math.random() * li.length), n = (c.calm ? 0 : li.length * 2) + end;
    let k = c.calm ? end : 0;
    const step = () => {
      li.forEach((e, i) => (e.className = i === k % li.length ? "lit" : ""));
      if (k++ < n) setTimeout(step, 60 + Math.pow(k / n, 3) * 210);
      else { li[end].className = "lit land"; }
    };
    step();
  });
  p.querySelector(".tools").append(adder(c, { id: "shelf", say: "Add to backlog", open: !L.length, fields: [{ k: "t", say: `What to ${kind.toLowerCase()}`, need: 1, max: 100, wide: 1 }], make: (v) => ({ type: "addShelf", k: kind, ...v }) }), tidyButton(c, "shelf", L.length > 0));
  return p;
}

/* ---------- upkeep ---------- */
export function upkeep(c) {
  const U = c.v().life.upkeep, T = tidy("upkeep"), n = U[0], late = U.filter((u) => u.in < 0).length;
  const p = el`<div>${top("Chores", late ? `${late} late` : "", !n ? "No chores yet." : late > 1 ? `${cap(some(late, "chore"))} overdue.` : n.in < 0 ? `${n.n} is ${left(n.in)}.` : n.in === 0 ? `${n.n} is due today.` : n.in < 8 ? `${n.n} is next, in ${some(n.in, "day")}.` : "Nothing due this week.")}
    <ul class="care">${U.map((u) => html`<li><span>${u.n}<small>${u.in < 0 ? left(u.in) : u.in === 0 ? "today" : "in " + left(u.in)}</small></span>${T ? html`<button type="button" class="quiet drop" data-id="${u.id}" aria-label="Remove ${u.n}">Remove</button>` : html`<button type="button" class="quiet did" data-id="${u.id}" data-k="u-${u.id}" aria-label="${u.n} is done">Done</button>`}<i class="${u.in < 0 ? "late" : ""}"><u style="--w:${Math.max(0, Math.min(100, (1 - u.in / u.every) * 100))}%"></u></i></li>`)}</ul><div class="tools"></div></div>`;
  p.append(fold(p.querySelector(".care"), "care", 5));
  all(p, ".did").forEach((q) => q.addEventListener("click", () => { const u = U.find((x) => x.id === q.dataset.id); c.do({ type: "upkeep", id: u.id }).then((ok) => ok && c.toast(`${u.n} done. Next in ${left(u.every)}`)); }));
  all(p, ".drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropUpkeep", id: q.dataset.id })));
  p.querySelector(".tools").append(adder(c, { id: "upkeep", say: "Add a chore", open: !n, fields: [{ k: "n", say: "Chore", hint: "Oil change", need: 1, max: 60, wide: 1 }, { k: "every", say: "How often", v: "180", options: [["7", "Every week"], ["30", "Every month"], ["90", "Every 3 months"], ["180", "Every 6 months"], ["365", "Every year"], ["730", "Every 2 years"]] }, { k: "last", say: "Last time", type: "date", v: today() }], make: (v) => ({ type: "addUpkeep", ...v }) }), tidyButton(c, "upkeep", U.length > 0));
  return p;
}
