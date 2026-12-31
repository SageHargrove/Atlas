/* A syllabus in, a term on the calendar. It is read here on the page and shown
   first: every date can be unticked or moved, and wherever the syllabus was vague
   or wrong, it says so. */
import { el, html, all, brief, clock, press, pressed } from "../parts.js";
import { today } from "../store.js";
import { fileWords } from "../../rules/docText.js";
import { readSyllabus } from "../../rules/syllabus.js";

let open = false, got = null, typed = "";
const plus = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function semester(c) {
  const p = el`<div class="semester"><div class="tools"></div></div>`, tools = p.querySelector(".tools");
  const draw = () => {
    p.querySelector(".sy")?.remove();
    tools.replaceChildren();
    if (!open) { const b = el`<button type="button" class="quiet" data-k="syllabus">Add from a syllabus</button>`; b.addEventListener("click", () => { open = true; draw(); }); return tools.append(b); }
    p.append(got ? review(c, draw) : ask(c, draw));
  };
  draw();
  return p;
}
const shut = () => { open = false; got = null; typed = ""; };

/* ---------- hand it over ---------- */
function ask(c, draw) {
  const p = el`<div class="sy"><h3>Add a class</h3><p class="lede">Check the dates before they're added.</p><input type="file" accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden><div class="two"><button type="button" class="go pick">Choose a PDF or Word file</button><button type="button" class="quiet shut">Close</button></div><form class="form"><div class="field wide"><label for="sy-t">Or paste the schedule</label><textarea id="sy-t" rows="4" placeholder="Oct 14 Quiz 1">${typed}</textarea></div><button class="go" type="submit" hidden>Read</button></form></div>`, file = p.querySelector("input"), go = p.querySelector(".pick"), t = p.querySelector("textarea"), send = p.querySelector("form .go");
  const take = (text) => {
    const r = readSyllabus(text, today());
    if (!r.items.length && !r.meets) return c.toast(r.gone ? "Every date in that has already passed." : "Couldn't find any dates in that. Try pasting just the schedule.");
    got = { ...r, on: new Set(r.items.map((x, i) => (x.kind === "off" ? -1 : i))), klass: !!r.meets, end: r.items.some((x) => x.week) ? new Date(r.items.find((x) => x.week).on + "T12:00:00").getDay() : 5 };
    draw();
  };
  go.addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const f = file.files[0]; file.value = ""; if (!f) return;
    go.disabled = true; go.textContent = "Reading";
    try { if (f.size > 15e6) throw new Error("That file is over 15 MB."); take(await fileWords(await f.arrayBuffer(), f.name)); } catch (e) { c.toast(e.message || "Couldn't read that file."); }
    go.disabled = false; go.textContent = "Choose a PDF or Word file";
  });
  t.addEventListener("input", () => { typed = t.value; send.hidden = !typed.trim(); });
  send.hidden = !typed.trim();
  p.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); take(t.value); });
  p.querySelector(".shut").addEventListener("click", () => { shut(); draw(); });
  return p;
}

/* ---------- look it over ---------- */
function review(c, draw) {
  const G = got, m = G.meets, weeks = G.items.filter((x) => x.week).length;
  /* "that week" is the day you say, inside the week the syllabus named */
  const when = (x) => x.moved || (x.week ? plus(x.on, G.end - new Date(x.on + "T12:00:00").getDay() + (G.end === 0 ? 7 : 0)) : x.on);
  const p = el`<div class="sy"><h3>Check dates</h3><form class="form"><div class="field wide"><label for="sy-n">Class</label><input id="sy-n" value="${G.course}" maxlength="40" placeholder="Biology 101"></div></form>
    <ul class="ticks">${m ? html`<li><button type="button" class="k" aria-pressed="${G.klass}"><i></i><span>Class, ${m.days.map((d) => DAYS[d].slice(0, 3)).join(" and ")} at ${clock(m.at)}<small>${[m.where, `until ${brief(m.until)}`, m.skip.filter((d) => d >= today()).length ? `no class ${m.skip.filter((d) => d >= today()).slice(0, 4).map(brief).join(", ")}` : ""].filter(Boolean).join(", ")}</small></span></button></li>` : ""}
      ${G.items.map((x, i) => html`<li class="${x.note ? "check" : ""}"><button type="button" class="i" data-i="${i}" aria-pressed="${G.on.has(i)}"><i></i><span>${x.t}<small>${x.note ? `${x.note}. Check with your professor.` : [x.kind === "exam" ? "Exam" : x.kind === "off" ? "No class" : "Due", x.at ? clock(x.at) : "", x.week ? "that week" : "", x.to ? `through ${brief(x.to)}` : ""].filter(Boolean).join(", ")}</small></span></button><input type="date" data-i="${i}" value="${when(x)}" aria-label="Date of ${x.t}"></li>`)}</ul>
    ${weeks ? html`<p class="lede">${weeks === 1 ? "One of these only says" : `${weeks} of these only say`} which week, so they're set to <select aria-label="Day of the week">${[1, 2, 3, 4, 5, 6, 0].map((d) => html`<option value="${d}" ${d === G.end ? html`selected` : ""}>${DAYS[d]}</option>`)}</select></p>` : ""}${G.gone ? html`<p class="note">${G.gone} already passed and left out.</p>` : ""}
    <div class="two"><button type="button" class="go add"></button><button type="button" class="quiet shut">Cancel</button></div></div>`, go = p.querySelector(".add");
  const count = () => { const n = G.items.filter((_, i) => G.on.has(i)).length + (G.klass ? 1 : 0); go.textContent = n ? `Add ${n} to the calendar` : "Nothing selected"; go.disabled = !n; };
  p.querySelector(".k")?.addEventListener("click", (e) => { const b = e.currentTarget; G.klass = !pressed(b); press(b, G.klass); count(); });
  all(p, ".i").forEach((b) => b.addEventListener("click", () => { const v = !pressed(b), i = +b.dataset.i; press(b, v); v ? G.on.add(i) : G.on.delete(i); count(); }));
  all(p, "input[type=date]").forEach((d) => d.addEventListener("change", () => { if (d.value) G.items[+d.dataset.i].moved = d.value; }));
  p.querySelector("select")?.addEventListener("change", (e) => { G.end = +e.target.value; all(p, "input[type=date]").forEach((d) => (d.value = when(G.items[+d.dataset.i]))); });
  p.querySelector("#sy-n").addEventListener("input", (e) => (G.course = e.target.value));
  p.querySelector("form").addEventListener("submit", (e) => e.preventDefault());
  p.querySelector(".shut").addEventListener("click", () => { shut(); draw(); });
  go.addEventListener("click", () => {
    const n = G.course.trim(); if (!n) return p.querySelector("#sy-n").focus();
        c.do({ type: "course", n, skip: m?.skip || [], l: [...(G.klass && m ? [{ t: n + (m.where ? `, ${m.where}` : ""), on: m.from, at: m.at, unit: "week", n: 1, days: m.days, until: m.until }] : []), ...G.items.map((x, i) => [x, i]).filter(([, i]) => G.on.has(i)).map(([x]) => ({ t: `${n}: ${x.t}`, on: when(x), at: x.at || "", due: x.kind !== "off" }))] }, { kept: shut });
  });
  count();
  return p;
}
