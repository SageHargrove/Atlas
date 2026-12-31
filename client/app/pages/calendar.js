/* Calendar: a month at a time, and the days around today. */
import { el, html, all, top, field, fold, some, and, cap, usd, press, adder, wired, brief, long, monthName, clock, wd, gap, left, plus } from "../parts.js";
import { daysOf, today } from "../store.js";

const E = (c, day) => c.v().calendar.rows.filter((e) => e.on === day);
const right = (e) => (e.k === "money" ? (e.done ? "paid" : (e.v > 0 ? "+" : "") + usd(Math.abs(e.v))) : clock(e.at));
/* ---------- one event ----------
   The same few fields to add one and to change one. How it repeats only shows
   once it does. */
const OFTEN = [["", "Doesn't repeat"], ["week", "Every week"], ["week2", "Every 2 weeks"], ["month", "Every month"], ["year", "Every year"]];
const often = (e) => (!e.unit ? "" : e.unit === "week" && e.n === 2 ? "week2" : e.unit);
const fields = (e, due) => [{ k: "t", say: due ? "What's due" : "Event", v: e.t, need: 1, max: 140, wide: 1 }, { k: "on", say: e.unit ? "Starts" : "Day", type: "date", v: e.on, need: 1 }, { k: "at", say: "Time", type: "time", v: e.at }, ...(due ? [] : [{ k: "rep", say: "Repeats", options: [...OFTEN, ...(e.unit && e.n > 1 && often(e) !== "week2" ? [["same", `Every ${e.n} ${e.unit}s`]] : [])], v: e.unit && e.n > 1 && often(e) !== "week2" ? "same" : often(e) }, { k: "until", say: "Until (optional)", type: "date", v: e.until }, { k: "days", say: "On", type: "days", v: (e.days || []).join(",") }, { k: "due", say: "This is a deadline", type: "check", v: e.due }])];
const wire = (f) => {
  const r = f.elements.rep; if (!r) return;
  const up = () => {
    const w = /^week/.test(r.value) || (r.value === "same" && f.elements.days.value), d = f.elements.days;
    f.querySelector(".days").hidden = !w;
    f.elements.until.closest(".field").hidden = !r.value;
    /* a weekly thing starts out on the day you picked */
    if (w && !d.value && f.elements.on.value) f.querySelector(`[data-day="${new Date(f.elements.on.value + "T12:00:00").getDay()}"]`).click();
  };
  r.addEventListener("change", up);
  up();
};
const packed = ({ rep, days, ...v }, was = {}) => ({ ...v, ...(rep ? { unit: rep === "same" ? was.unit : rep.replace("2", ""), n: rep === "same" ? was.n : rep === "week2" ? 2 : 1, days: days ? days.split(",").map(Number) : [] } : { until: "" }) });
export const said = (e) => (!e.unit ? "" : `${e.unit === "week" ? `${e.n === 2 ? "Every other " : "Every "}${e.days.length === 7 ? "day" : e.days.length ? and(e.days.map((i) => wd(plus("2027-01-03", i)))) : "week"}` : e.n > 1 ? `Every ${e.n} ${e.unit}s` : `Every ${e.unit}`}${e.until ? ` until ${brief(e.until)}` : ""}`);

let openEvent = "";
/* what a day holds, one line each. Your own open where they stand */
function plans(c, a, own = c.v().calendar.own) {
  const ul = el`<ul class="plans">${a.map((e) => html`<li class="${e.k} ${e.done ? "past" : ""}">${e.own ? html`<button type="button" class="ev" aria-expanded="false" data-id="${e.id}" data-k="ev-${e.id}"><span>${e.t}</span><b>${right(e)}</b></button>` : html`<span>${e.t}</span><b>${right(e)}</b>`}</li>`)}</ul>`;
  const show = (b, focus) => {
    const e = a.find((x) => x.id === b.dataset.id), w = own[e.own]; if (!w) return;
    const f = el`<form class="form edit" autocomplete="off">${w.unit ? html`<p class="note">${said(w)}</p>` : ""}${fields(w).map((x) => field("ev", x))}<div class="two"><button class="go" type="submit">Save</button>${w.unit ? html`<button type="button" class="quiet" data-how="one">Cancel ${gap(e.on) === 0 ? "today" : brief(e.on)}</button><button type="button" class="quiet" data-how="rest">End it here</button>` : ""}<button type="button" class="quiet" data-how="all">Delete${w.unit ? " all" : ""}</button></div></form>`;
    wired(f);
    wire(f);
    f.addEventListener("submit", async (x) => {
      x.preventDefault();
      const v = Object.fromEntries(["t", "on", "at", "rep", "until", "days"].map((k) => [k, f.elements[k].value.trim()]));
      if (!v.t || !v.on) return f.elements[v.t ? "on" : "t"].focus();
      if (await c.do({ type: "event", id: e.own, ...packed({ ...v, due: f.elements.due.checked }, w) }, { kept: () => (openEvent = "") })) c.toast("Saved");
    });
    all(f, "[data-how]").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropEvent", id: e.own, ...(q.dataset.how === "all" ? {} : { on: e.on, how: q.dataset.how }) }, { kept: () => (openEvent = "") })));
    b.setAttribute("aria-expanded", true);
    b.after(f);
    if (focus) f.elements.t.focus({ preventScroll: true });
  };
  all(ul, ".ev").forEach((b) => {
    if (b.dataset.id === openEvent) show(b);
    b.addEventListener("click", () => {
      const was = openEvent === b.dataset.id;
      all(b.closest(".part") || ul, ".edit").forEach((f) => { f.previousElementSibling.setAttribute("aria-expanded", false); f.remove(); });
      openEvent = was ? "" : b.dataset.id;
      if (!was) show(b, !matchMedia("(pointer:coarse)").matches);
    });
  });
  return ul;
}
const plan = (c, day, id = "plan", due = false) => adder(c, { id, say: due ? "Add a deadline" : "Add an event", go: "Add", fields: fields({ on: day }, due), wire, make: (v) => ({ type: "addEvent", ...packed(v), due: due || v.due }) });

/* ---------- the next two weeks ----------
   Every day that has something on it, in order, with nothing to open. */
export function ahead(c) {
  const T0 = today(), d = Array.from({ length: 14 }, (_, i) => plus(T0, i)), n = d.reduce((s, q) => s + E(c, q).filter((e) => e.k !== "money" && !e.done).length, 0);
  const p = el`<div>${top("Next two weeks", n || "")}<ol class="agenda"></ol></div>`, ol = p.querySelector("ol");
  let month = T0.slice(5, 7);
  for (const q of d) {
    const a = E(c, q).filter((e) => !e.done), g = gap(q);
    if (!a.length && g) continue;
    const li = el`<li class="${g ? "" : "today"}" data-day="${q}"><time datetime="${q}"><b>${+q.slice(8)}</b>${g === 0 ? "Today" : g === 1 ? "Tomorrow" : wd(q)}${q.slice(5, 7) !== month ? `, ${brief(q).split(" ")[0]}` : ""}</time></li>`;
    month = q.slice(5, 7);
    li.append(a.length ? plans(c, a) : el`<p class="none">None right now</p>`);
    ol.append(li);
  }
  const t = el`<div class="tools"></div>`;
  t.append(plan(c, plus(T0, 1)));
  p.append(t);
  return p;
}

/* ---------- month ----------
   Squares, a month at a time, as far either way as you like. This month comes with
   everything else; the others are asked for once and kept until something changes. */
let shown = "", square = null, kept = new Map(), wait = "", way = 0;
const step = (m, n) => { const [y, k] = m.split("-").map(Number); return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 7); };
/* short enough to read in a square */
const tight = (t) => t.replace(/^[^:]{2,24}: /, "").replace(/'s birthday$/, "");
export function month(c) {
  const T0 = today(), V = c.v(), here = V.calendar.grid, key = V.rev + V.day, m = shown || here.m, G = m === here.m ? here : kept.get(m)?.key === key ? kept.get(m).g : null;
  const go = async (to) => {
    wait = to;
    if (to !== here.m && kept.get(to)?.key !== key) {
      let g;
      try { g = await daysOf(to); } catch (e) { return c.toast(e.message); }
      kept.set(to, { key, g });
      if (kept.size > 24) kept.delete(kept.keys().next().value);
      /* somebody quicker than the answer has already gone somewhere else */
      if (wait !== to) return;
    }
    way = Math.sign(to.localeCompare(m));
    shown = to === here.m ? "" : to;
    square = null;
    c.redraw();
    way = 0;
  };
  /* something changed while another month was on the page, so ask again */
  if (!G) { go(m); if (kept.get(m)) return grid(c, kept.get(m).g, T0, go); shown = ""; return grid(c, here, T0, go); }
  return grid(c, G, T0, go);
}
function grid(c, G, T0, go) {
  const n = gap(G.to, G.from) + 1, d = Array.from({ length: n }, (_, i) => plus(G.from, i)), on = new Map(), y = G.m.slice(0, 4), room = c.wide() ? Math.max(2, Math.floor((Math.max(92, (innerHeight - 270) / (n / 7)) - 34) / 24)) : 3;
  for (const e of G.rows) on.set(e.on, [...(on.get(e.on) || []), e]);
  const cls = (e) => (e.course && e.k !== "due" ? "class" : e.k) + (e.done ? " past" : "");
  const p = el`<div class="cal"><div class="a"><div class="turn"><h2>${monthName(G.m)}${y === T0.slice(0, 4) ? "" : html` <span>${y}</span>`}</h2>${G.m === T0.slice(0, 7) ? "" : html`<button type="button" class="quiet" data-go="${T0.slice(0, 7)}" data-k="m-now">Today</button>`}<button type="button" class="arrow" data-go="${step(G.m, -1)}" data-k="m-back" aria-label="Previous month"><svg viewBox="0 0 10 16" aria-hidden="true"><path d="M8 2 2 8l6 6"/></svg></button><button type="button" class="arrow" data-go="${step(G.m, 1)}" data-k="m-on" aria-label="Next month"><svg viewBox="0 0 10 16" aria-hidden="true"><path d="m2 2 6 6-6 6"/></svg></button></div>
    <div class="names" aria-hidden="true">${["S", "M", "T", "W", "T", "F", "S"].map((t, i) => html`<span>${c.wide() ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i] : t}</span>`)}</div>
    <div class="grid ${way > 0 ? "on" : way < 0 ? "back" : ""}" role="group" aria-label="${monthName(G.m)} ${y}" data-turn style="--weeks:${n / 7}">${d.map((q) => {
      const e = on.get(q) || [], more = e.length > room ? e.length - room + 1 : 0;
      return html`<button type="button" aria-pressed="false" class="${q.slice(0, 7) === G.m ? "" : "other"} ${q === T0 ? "today" : ""}" data-day="${q}" data-k="m-${q}" aria-label="${long(q)}${e.length ? ", " + e.map((x) => x.t).join(", ") : ""}"><b>${+q.slice(8)}</b>${e.slice(0, more ? room - 1 : room).map((x) => html`<u class="${cls(x)}">${tight(x.t)}</u>`)}${more ? html`<u class="more-of">${more} more</u>` : ""}</button>`;
    })}</div></div><div class="b"><div class="day"></div><div class="tools"></div></div></div>`, b = all(p, ".grid button"), tools = p.querySelector(".tools");
  const show = (q) => {
    square = q;
    b.forEach((x) => press(x, x.dataset.day === q));
    const l = on.get(q) || [];
    p.querySelector(".day").replaceChildren(el`<h3>${long(q)}</h3>`, l.length ? plans(c, l.map((e) => ({ ...e, k: e.course && e.k !== "due" ? "class" : e.k })), G.own) : el`<p class="none">Nothing planned</p>`);
    tools.replaceChildren(plan(c, q, "plan-m"));
  };
  b.forEach((q) => q.addEventListener("click", () => show(q.dataset.day)));
  all(p, "[data-go]").forEach((q) => q.addEventListener("click", () => go(q.dataset.go)));
  p.querySelector(".grid").addEventListener("turn", (e) => go(step(G.m, e.detail)));
  show(d.includes(square) ? square : G.m === T0.slice(0, 7) ? T0 : G.m + "-01");
  return p;
}

/* ---------- deadlines ----------
   A fuse for each: the shorter it is, the sooner it goes off. */
export function deadlines(c) {
  const a = c.v().calendar.far, T0 = today(), n = a.length ? gap(a[0].on) : 0;
  const p = el`<div>${top("Deadlines", a.length || "", a.length ? (n < 1 ? `${a[0].t} is due today${a[0].at ? " at " + clock(a[0].at) : ""}.` : `${cap(some(n, "day"))} until the next one`) : "No deadlines.")}<ul class="far">${a.map((e) => html`<li class="${gap(e.on) < 8 ? "soon" : ""}" style="--k:${Math.max(0.02, Math.min(1, Math.sqrt(Math.max(0, gap(e.on)) / 220)))}"><span>${e.t}<small>${brief(e.on)}${e.at ? ", " + clock(e.at) : ""}</small></span><b>${left(gap(e.on))}</b><i></i></li>`)}</ul><div class="tools"></div></div>`;
  p.querySelector(".tools").append(fold(p.querySelector(".far"), "far", 5), plan(c, plus(T0, 7), "due", true));
  return p;
}

/* ---------- the week behind you ----------
   One screen: a number, and a sentence about it. */
export function recap(c) {
  const W = c.v().calendar.recap, S = W.spent, l = [];
  const say = (app, to, n, t) => l.push(html`<li data-app="${app}"><a href="#${to}"><b>${n}</b><span>${t}</span></a></li>`);
  if (S) { const k = S.usual ? S.v - S.usual : 0; say("money", "money/latest", usd(S.v), [`spent${S.usual ? (Math.abs(k) < S.usual * 0.1 ? ", about average" : `, ${usd(Math.abs(k))} ${k > 0 ? "above" : "below"} your weekly average`) : ""}.`, S.big && S.n > 1 ? `Largest: ${S.big.n}, ${usd(S.big.v)}.` : ""].join(" ")); }
  if (W.worth && Math.abs(W.worth) >= 1) say("money", "money/worth", (W.worth > 0 ? "+" : "-") + usd(Math.abs(W.worth)), "change in net worth");
  if (W.done) say("projects", "projects/moved", W.done.n, `${W.done.n === 1 ? "task" : "tasks"} done${W.done.on.length ? ` (${W.done.on.join(", ")})` : ""}`);
  if (W.sent) say("career", "career/road", W.sent.n, `${W.sent.n === 1 ? "application" : "applications"} sent${W.sent.co.length ? `: ${W.sent.co.join(", ")}${W.sent.n > W.sent.co.length ? ` and ${W.sent.n - W.sent.co.length} more` : ""}` : ""}`);
  if (W.kept) { const n = W.kept.reduce((s, x) => s + x.k.reduce((a, b) => a + b, 0), 0), best = [...W.kept].sort((a, b) => b.k.filter(Boolean).length - a.k.filter(Boolean).length)[0]; say("calendar", "calendar/habits", `${n} of ${W.kept.length * 7}`, `habit check-ins. Best: ${best.n}, ${best.k.filter(Boolean).length} of 7 days.`); }
  return el`<div>${top(`${brief(W.from)} to ${brief(W.to)}`, "", l.length ? "" : "Nothing recorded this week.")}<ul class="recap">${l}</ul><h3>Next 7 days</h3>${W.next.length ? html`<ul class="plans">${W.next.map((e) => html`<li><span>${e.t}</span><b>${gap(e.on) === 1 ? "Tomorrow" : wd(e.on)}${e.at ? `, ${clock(e.at)}` : ""}</b></li>`)}</ul>` : html`<p class="none">Nothing scheduled</p>`}</div>`;
}
