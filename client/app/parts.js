/* Small parts every page is made of. */
import { today } from "./store.js";

/* ---------- writing HTML ----------
   Most of what these pages say was written by somebody else: a bank, a job
   board, a commit. So everything put into a template is treated as text, and
   only another template counts as markup. */
const RAW = Symbol("markup");
const esc = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const put = (v) => (Array.isArray(v) ? v.map(put).join("") : v && v[RAW] !== undefined ? v[RAW] : v == null ? "" : String(v).replace(/[&<>"']/g, (c) => esc[c]));
export const html = (s, ...v) => ({ [RAW]: s.reduce((a, x, i) => a + put(v[i - 1]) + x) });
export const el = (s, ...v) => {
  const t = document.createElement("template");
  t.innerHTML = html(s, ...v)[RAW].trim();
  return t.content.firstElementChild;
};
/* the inside of a drawing, for one that is drawn more than once */
export const svgs = (s, ...v) => { const t = document.createElement("template"); t.innerHTML = "<svg>" + html(s, ...v)[RAW] + "</svg>"; return [...t.content.firstElementChild.childNodes]; };
export const all = (n, q) => [...n.querySelectorAll(q)];

/* ---------- numbers in words ---------- */
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const usd = (n) => (n < 0 ? "-$" : "$") + whole.format(Math.abs(Math.round(n)));
/* small sums keep their cents, because $2.99 is not $3 to anyone checking a statement */
export const price = (n) => (Number.isInteger(n) || Math.abs(n) >= 100 ? usd(n) : "$" + n.toFixed(2));
export const num = (n) => Number(n).toLocaleString("en-US");
export const some = (n, one, many = one + "s") => num(n) + " " + (n === 1 ? one : many);
/* the part of a company's name you would say */
export const calls = (s) => { const w = String(s).split(" "); return w.slice(0, /^(&|and|of|the)$/i.test(w[1] || "") ? 3 : w[0].length < 4 || w.length > 2 ? 2 : 1).join(" ").replace(/,$/, ""); };
export const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/* "a, b and c" */
export const and = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);

/* ---------- days in words ----------
   Days travel as YYYY-MM-DD; noon keeps them on the right side of midnight. */
const at = (day) => new Date(day + "T12:00:00");
/* one formatter each, kept: making them is the slow part */
const say = (o) => { const f = new Intl.DateTimeFormat("en-US", o); return (day) => f.format(at(day)); };
export const brief = say({ month: "short", day: "numeric" });
export const long = say({ weekday: "long", month: "long", day: "numeric" });
export const weekday = say({ weekday: "long" });
export const wd = say({ weekday: "short" });
const inFull = say({ month: "long" });
export const monthName = (m) => inFull(m + "-15");
export const plus = (day, n) => {
  const d = at(day);
  d.setDate(d.getDate() + n);
  return today(d);
};
export const gap = (day, from = today()) => Math.round((at(day) - at(from)) / 864e5);
export const when = (day) => {
  const n = gap(day);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 && n < 7 ? weekday(day) : brief(day);
};
export const on = (day) => (gap(day) >= -1 && gap(day) <= 1 ? when(day) : "on " + when(day));
export const left = (n) => (n < 0 ? some(-n, "day") + " late" : n === 0 ? "today" : n === 1 ? "1 day" : n < 70 ? n + " days" : Math.round(n / 30.4) + " months");
export const clock = (t) => {
  if (!/^\d\d:\d\d$/.test(t || "")) return "";
  const [h, m] = t.split(":").map(Number);
  return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " am" : " pm");
};

/* ---------- pieces ---------- */
/* Every part of a place opens the same way: what it is, the one number that sums
   it up, and a line about it. Read down the heads and you have read the place. */
export const top = (t, n = "", say = "") => html`<div class="top"><h2>${t}</h2>${n === "" || n == null ? "" : html`<b>${n}</b>`}</div>${say ? html`<p class="lede">${say}</p>` : ""}`;
/* A long list shows its first few and says how many more there are. */
const unfolded = new Set();
export function fold(ul, id, n, more = (k) => `Show all ${k}`) {
  const l = [...ul.children], k = l.length;
  if (k <= n + 1) return "";
  const b = el`<button type="button" class="quiet fold" data-k="fold-${id}"></button>`;
  const draw = () => {
    const o = unfolded.has(id);
    l.forEach((e, i) => (e.hidden = !o && i >= n));
    b.textContent = o ? "Show fewer" : more(k);
    b.setAttribute("aria-expanded", o);
  };
  b.addEventListener("click", () => { unfolded.has(id) ? unfolded.delete(id) : unfolded.add(id); draw(); });
  draw();
  return b;
}
export const rows = (a) => html`<ul class="rows">${a.map((r) => html`<li><time>${r[0]}</time><span>${r[1]}</span><b>${r[2]}</b></li>`)}</ul>`;
/* a course of cut stone, one block for every finished piece */
export const blocks = (a, b, say = `${a} of ${b} done`) => html`<i class="course" role="img" aria-label="${say}">${Array.from({ length: b }, (_, k) => html`<u class="${k < a ? "in" : ""}" style="--i:${k}"></u>`)}</i>`;
export const press = (b, v) => b.setAttribute("aria-pressed", v);
export const pressed = (b) => b.getAttribute("aria-pressed") === "true";
/* what gets opened is a web page, whatever was typed or read from somewhere */
export const web = (url) => (/^(?:https?:\/\/|\/(?!\/))/i.test(url) ? url : "");
export const link = (url, words, cls = "quiet") => (web(url) ? html`<a class="${cls}" href="${url}" target="_blank" rel="noreferrer noopener">${words}</a>` : "");

/* numbers run up to where they belong, once, and from where they last were */
const shown = new Map(), calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
export function count(e, to, { key = "", ms = 850, f = usd } = {}) {
  if (!e) return;
  const from = calm ? to : shown.get(key) ?? 0, t = performance.now(), id = (e._c = (e._c || 0) + 1);
  shown.set(key, to);
  if (from === to) return void (e.textContent = f(to));
  const step = () => {
    if (e._c !== id) return;
    const k = Math.min(1, (performance.now() - t) / ms);
    e.textContent = f(from + (to - from) * (1 - Math.pow(1 - k, 4)));
    if (k < 1) requestAnimationFrame(step);
  };
  step();
}

/* a stone on a line. f(v) hears where it is and says what that means */
export function slide({ key, min = 0, max, step = 1, v = min }, f) {
  const e = el`<label class="slide"><span></span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" id="${key}" data-k="${key}"></label>`, r = e.querySelector("input");
  const go = () => {
    r.style.setProperty("--k", (+r.value - min) / (max - min || 1));
    e.firstElementChild.textContent = f(+r.value);
  };
  r.addEventListener("input", go);
  go();
  return e;
}

/* Read a chart with a finger, a mouse or the arrow keys. n steps; look(i) says
   what is there. Gives back a way to say it again when the chart has changed. */
export function scrub(box, n, look, start) {
  let i = -1;
  const to = (k) => {
    k = Math.max(0, Math.min(n - 1, k));
    if (k !== i) look((i = k));
    box.setAttribute("aria-valuenow", i);
  };
  const x = (e) => {
    const r = box.getBoundingClientRect();
    to(Math.round(((e.clientX - r.left) / r.width) * (n - 1)));
  };
  box.tabIndex = 0;
  box.setAttribute("role", "slider");
  box.setAttribute("aria-valuemin", 0);
  box.setAttribute("aria-valuemax", n - 1);
  box.dataset.drag = "";
  box.addEventListener("pointerdown", (e) => {
    try { box.setPointerCapture(e.pointerId); } catch {}
    x(e);
  });
  box.addEventListener("pointermove", (e) => (e.pointerType === "mouse" || e.buttons) && x(e));
  box.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && to(start));
  box.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    to(i + d);
  });
  to(start);
  return () => look(i);
}

/* ---------- adding things ----------
   A quiet line that opens into a short form where it stands. The form stays
   open after each one, because people add three things in a row. Some open by
   themselves, but not again once you have closed them. */
const opened = new Set(), closed = new Set();
export function adder(c, { id, say, go = "Add", fields, make, wire, open = false }) {
  if (open && !closed.has(id)) opened.add(id);
  const box = el`<div class="adder"><button type="button" class="quiet">${say}</button></div>`, b = box.firstElementChild;
  const show = (focus) => {
    const f = el`<form class="form" autocomplete="off">${fields.map((x) => field(id, x))}<div class="two"><button class="go" type="submit">${go}</button><button class="quiet" type="button">Close</button></div></form>`;
    b.hidden = true;
    box.append(f);
    wired(f);
    wire?.(f);
    f.querySelector(".two .quiet").addEventListener("click", () => {
      opened.delete(id);
      closed.add(id);
      f.remove();
      b.hidden = false;
      b.focus();
    });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(fields.map((x) => [x.k, x.type === "check" ? f.elements[x.k].checked : f.elements[x.k].value.trim()]));
      const miss = fields.find((x) => x.need && !v[x.k]);
      if (miss) return f.elements[miss.k].focus();
      const b = f.querySelector(".go");
      b.disabled = true;
      /* some things have to be looked up before they can be kept */
      let act = null;
      try { act = await make(v, (t) => (b.textContent = t)); } catch (x) { c.toast(x.message); }
      if (!act || !(await c.do(act, { focus: "f-" + id + "-" + fields[0].k }))) { b.disabled = false; b.textContent = go; }
    });
    if (focus) f.elements[fields[0].k].focus();
  };
  if (opened.has(id)) show(false);
  b.addEventListener("click", () => {
    opened.add(id);
    show(true);
  });
  return box;
}
/* the days of the week are buttons, and what is pressed is written down as a list */
export function wired(f) {
  for (const w of all(f, ".days")) all(w, "button").forEach((b) => b.addEventListener("click", () => { press(b, !pressed(b)); w.querySelector("input").value = all(w, "button").filter(pressed).map((x) => x.dataset.day).join(","); }));
}
export function field(id, x) {
  const n = "f-" + id + "-" + x.k;
  if (x.type === "check") return html`<label class="flip"><input type="checkbox" name="${x.k}" id="${n}" ${x.v ? html`checked` : ""}><span>${x.say}</span></label>`;
  if (x.type === "days") {
    const on = String(x.v || "").split(",");
    return html`<div class="field wide days"><span id="${n}-t">${x.say}</span><input type="hidden" name="${x.k}" value="${x.v || ""}"><div class="week" role="group" aria-labelledby="${n}-t">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((t, i) => html`<button type="button" aria-pressed="${on.includes(String(i))}" data-day="${i}">${t}</button>`)}</div></div>`;
  }
  const input = x.options
    ? html`<select name="${x.k}" id="${n}">${x.options.map(([v, t]) => html`<option value="${v}" ${v === x.v ? html`selected` : ""}>${t}</option>`)}</select>`
    : x.type === "long" ? html`<textarea name="${x.k}" id="${n}" rows="${x.rows || 4}" maxlength="${x.max || 4000}" placeholder="${x.hint || ""}">${x.v || ""}</textarea>`
    : html`<input name="${x.k}" id="${n}" data-k="${n}" type="${x.type || "text"}" value="${x.v ?? ""}" maxlength="${x.max || 200}" placeholder="${x.hint || ""}" ${x.mode ? html`inputmode="${x.mode}"` : ""} ${x.auto ? html`autocomplete="${x.auto}"` : ""}>`;
  return html`<div class="field ${x.wide ? "wide" : ""}"><label for="${n}">${x.say}</label>${input}</div>`;
}

/* ---------- changing things ----------
   One thing in a list can be open to change at a time. The row says so with a
   pencil, and what can be changed about it opens right under it. */
let editing = "";
export const editingIs = (id) => editing === id;
export const pen = html`<svg class="pen" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16.6 3.9a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19 4 20Z"/><path d="m14.5 6 3.5 3.5"/></svg>`;
export function change(c, id, at) {
  const open = editing !== id;
  editing = open ? id : "";
  c.redraw({ focus: open ? `f-${id}-${at}` : `e-${id}` });
  if (!open) return;
  const e = document.getElementById(`f-${id}-${at}`);
  if (e?.type === "text") e.select();
  (e?.form || document.querySelector(`[data-k="${CSS.escape("e-" + id)}"]`))?.scrollIntoView({ block: "nearest" });
}
export function editor(c, { id, note, fields, make, drop, name }) {
  const f = el`<form class="form edit" autocomplete="off">${note ? html`<p class="note">${note}</p>` : ""}${fields.map((x) => field(id, x))}<div class="two"><button class="go" type="submit">Save</button><button class="quiet" type="button" data-shut>Cancel</button>${drop ? html`<button class="quiet drop" type="button" aria-label="Remove ${name}">Remove</button>` : ""}</div></form>`, shut = () => { if (editing === id) editing = ""; };
  f.querySelector("[data-shut]").addEventListener("click", () => change(c, id));
  f.querySelector(".drop")?.addEventListener("click", () => c.do(drop, { kept: shut }));
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = Object.fromEntries(fields.map((x) => [x.k, f.elements[x.k].value.trim()])), miss = fields.find((x) => x.need && !v[x.k]);
    if (miss) return f.elements[miss.k].focus();
    c.do(make(v), { kept: shut, focus: "e-" + id });
  });
  return f;
}

/* ---------- tidying ----------
   Lists stay clean until you ask to tidy them; then every row can go. */
const tidying = new Set();
export const tidy = (id) => tidying.has(id);
export const tidyButton = (c, id, any = true) => {
  if (!any) return "";
  const b = el`<button type="button" class="quiet tidy" aria-pressed="${tidying.has(id)}" data-k="tidy-${id}">${tidying.has(id) ? "Done editing" : "Edit"}</button>`;
  b.addEventListener("click", () => {
    tidying.has(id) ? tidying.delete(id) : tidying.add(id);
    c.redraw();
  });
  return b;
};

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    t.style.cssText = "position:fixed;opacity:0";
    document.body.append(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    t.remove();
    return ok;
  }
}
