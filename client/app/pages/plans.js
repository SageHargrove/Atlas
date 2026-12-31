/* What a year holds besides ordinary days: classes, trips and birthdays. */
import { el, html, all, top, brief, clock, gap, left, long, monthName, press, pressed, price, usd, when, wd, plus, and, adder, field, tidy, tidyButton } from "../parts.js";
import { today } from "../store.js";
import { semester } from "./semester.js";

/* ---------- classes ----------
   Which days, the next one, and what is due for it. */
const days = (l) => and(l.map((i) => wd(plus("2027-01-03", i))));
export function classes(c) {
  const L = c.v().calendar.courses, T = tidy("classes");
  const p = el`<div>${top("Classes", L.length || "", L.length ? "" : "No classes yet.")}${L.map((x) => html`<section class="klass"><h3>${x.n}</h3><p class="lede">${[...x.meet.map((m) => [days(m.days), clock(m.at)].filter(Boolean).join(", ")), x.next ? `next ${when(x.next.on)}` : ""].filter(Boolean).join(". ").replace(/\. next/, ", next")}</p>${x.due.length ? html`<ul class="rows">${x.due.slice(0, 6).map((e) => html`<li><time>${brief(e.on)}</time><span>${e.t.startsWith(x.n + ": ") ? e.t.slice(x.n.length + 2) : e.t}</span><b class="${gap(e.on) < 4 ? "bad" : ""}">${left(gap(e.on))}</b></li>`)}</ul>` : ""}${x.due.length > 6 ? html`<p class="note">Plus ${x.due.length - 6} more</p>` : ""}${T ? html`<button type="button" class="quiet drop" data-n="${x.n}">Remove ${x.n}</button>` : ""}</section>`)}<div class="tools"></div></div>`;
  all(p, ".drop").forEach((b) => b.addEventListener("click", () => c.do({ type: "dropCourse", n: b.dataset.n })));
  p.querySelector(".tools").append(tidyButton(c, "classes", L.length > 0));
  p.append(semester(c));
  return p;
}

/* ---------- trips ---------- */
export function trips(c) {
  const L = c.v().life.trips, T = tidy("trip");
  const p = el`<div>${top("Trips", L.length || "", L.length ? "" : "No trips planned.")}${L.map((t) => { const n = t.todo.filter((x) => !x.done).length; return html`<section class="trip" data-id="${t.id}"><div class="head"><h3>${t.n}<small>${long(t.on)}</small></h3><b>${t.in > 1 ? `${t.in} days` : t.in === 1 ? "Tomorrow" : t.in === 0 ? "Today" : "Over"}</b></div>${t.todo.length ? html`<ul class="ticks">${t.todo.map((x) => html`<li><button type="button" aria-pressed="${x.done}" data-t="${t.id}" data-id="${x.id}" data-k="td-${x.id}"><i></i><span>${x.t}</span></button>${T ? html`<button type="button" class="quiet drop" data-t="${t.id}" data-id="${x.id}" aria-label="Remove ${x.t}">Remove</button>` : ""}</li>`)}</ul>${n ? "" : html`<p class="note">All set</p>`}` : ""}<div class="tools"></div></section>`; })}<div class="tools end"></div></div>`;
  all(p, ".ticks button[aria-pressed]").forEach((q) => q.addEventListener("click", () => { const v = !pressed(q); press(q, v); c.do({ type: "todo", trip: q.dataset.t, id: q.dataset.id, done: v }); }));
  all(p, ".ticks .drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropTodo", trip: q.dataset.t, id: q.dataset.id })));
  for (const t of L) {
    const tools = p.querySelector(`.trip[data-id="${CSS.escape(t.id)}"] .tools`);
    tools.append(adder(c, { id: "todo-" + t.id, say: "Add a to-do", fields: [{ k: "t", say: "To-do", need: 1, max: 120, wide: 1 }], make: (v) => ({ type: "addTodo", trip: t.id, ...v }) }));
    if (T) { const b = el`<button type="button" class="quiet">Cancel trip</button>`; b.addEventListener("click", () => c.do({ type: "dropTrip", id: t.id })); tools.append(b); }
  }
  p.querySelector(".end").append(adder(c, { id: "trip", say: "Add a trip", open: !L.length, fields: [{ k: "n", say: "Name", hint: "Weekend at the lake", need: 1, max: 80 }, { k: "on", say: "When", type: "date", v: plus(today(), 14), need: 1 }], make: (v) => ({ type: "addTrip", ...v }) }), tidyButton(c, "trip", L.length > 0));
  return p;
}

/* ---------- something to do together ---------- */
let last = -1;
export function dates(c) {
  const N = c.v().life.nights, all_ = N.map((x) => x.t), T = tidy("nights");
  const p = el`<div>${top("Date ideas", all_.length || "", all_.length ? "" : "No ideas yet.")}<p class="pickd" aria-live="polite">${last >= 0 && all_[last] ? all_[last] : ""}</p>${all_.length > 1 ? html`<div class="two"><button class="go pick" type="button">Pick one</button></div>` : ""}${N.length ? html`<ul class="kept">${N.map((x) => html`<li><span>${x.t}</span>${T ? html`<button type="button" class="quiet" data-id="${x.id}" aria-label="Remove ${x.t}">Remove</button>` : ""}</li>`)}</ul>` : ""}<div class="tools"></div></div>`, o = p.querySelector(".pickd");
  p.querySelector(".pick")?.addEventListener("click", () => {
    let k = 0;
    const spin = () => {
      let i;
      do i = Math.floor(Math.random() * all_.length); while (i === last && all_.length > 1);
      o.textContent = all_[(last = i)];
      o.classList.remove("land");
      if (++k < 9 && !c.calm) setTimeout(spin, 50 + k * k * 3);
      else { void o.offsetWidth; o.classList.add("land"); }
    };
    spin();
  });
  all(p, ".kept button").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropNight", id: q.dataset.id })));
  p.querySelector(".tools").append(adder(c, { id: "night", say: "Add an idea", fields: [{ k: "t", say: "Idea", need: 1, max: 120, wide: 1 }], make: (v) => ({ type: "addNight", ...v }) }), tidyButton(c, "nights", N.length > 0));
  return p;
}

/* ---------- birthdays ----------
   By month, soonest first. A tap opens one, to change it or to say the gift is in. */
let openOne = "";
const fields = (b = {}) => [{ k: "n", say: "Name", v: b.n, need: 1, max: 60 }, { k: "on", say: "Birthday", type: "date", v: b.md ? `${b.year || today().slice(0, 4)}-${b.md}` : "", need: 1 }, { k: "noYear", say: "Year unknown", type: "check", v: b.id ? !b.year : false }, { k: "gift", say: "Gift idea", v: b.gift, max: 120 }, { k: "v", say: "Budget", v: b.v ? price(b.v) : "", hint: "$40", mode: "decimal", max: 9 }];
export function birthdays(c) {
  const B = c.v().life.birthdays, L = B.rows, by = new Map();
  for (const b of L) { const m = b.on.slice(0, 7); by.set(m, [...(by.get(m) || []), b]); }
  const p = el`<div>${top("Birthdays", L.length || "", !L.length ? "No birthdays yet." : B.soon ? `${usd(B.soon)} of gifts in the next 2 months.` : "")}${[...by].map(([m, l]) => html`<h3>${monthName(m)}</h3><ul class="bdays">${l.map((b) => html`<li class="${b.got ? "got" : ""}"><button type="button" class="who" aria-expanded="false" data-id="${b.id}" data-k="bd-${b.id}"><time><b>${+b.on.slice(8)}</b>${wd(b.on)}</time><span>${b.n}<small>${[b.turns ? `turns ${b.turns}` : "", b.in === 0 ? "today" : b.in === 1 ? "tomorrow" : b.in < 60 ? `in ${b.in} days` : ""].filter(Boolean).join(", ")}</small></span><b>${b.got ? "Got it" : b.gift || (b.v ? "Gift" : "")}<small>${b.v ? price(b.v) : ""}</small></b></button></li>`)}</ul>`)}<div class="tools"></div></div>`;
  const show = (q, focus) => {
    const b = L.find((x) => x.id === q.dataset.id), f = el`<form class="form edit" autocomplete="off">${fields(b).map((x) => field("bd-" + b.id, x))}<div class="two"><button class="go" type="submit">Save</button><button type="button" class="quiet got-it">${b.got ? "Not yet" : "Got the gift"}</button><button type="button" class="quiet out">Delete</button></div></form>`;
    q.setAttribute("aria-expanded", true);
    q.after(f);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const E = f.elements, v = { n: E.n.value.trim(), on: E.on.value, noYear: E.noYear.checked, gift: E.gift.value, v: E.v.value };
      if (!v.n || !v.on) return E[v.n ? "on" : "n"].focus();
      if (await c.do({ type: "birthday", id: b.id, ...v }, { kept: () => (openOne = "") })) c.toast("Saved");
    });
    f.querySelector(".got-it").addEventListener("click", () => c.do({ type: "birthday", id: b.id, got: !b.got }, { kept: () => (openOne = "") }));
    f.querySelector(".out").addEventListener("click", () => c.do({ type: "dropBirthday", id: b.id }, { kept: () => (openOne = "") }));
    if (focus) f.elements.gift.focus({ preventScroll: true });
  };
  all(p, ".who").forEach((q) => {
    if (q.dataset.id === openOne) show(q);
    q.addEventListener("click", () => {
      const was = openOne === q.dataset.id;
      all(p, ".edit").forEach((f) => { f.previousElementSibling.setAttribute("aria-expanded", false); f.remove(); });
      openOne = was ? "" : q.dataset.id;
      if (!was) show(q, !matchMedia("(pointer:coarse)").matches);
    });
  });
  p.querySelector(".tools").append(adder(c, { id: "birthday", say: "Add a birthday", open: !L.length, fields: fields(), make: (v) => ({ type: "addBirthday", ...v }) }));
  return p;
}
