/* One box for everything: look for a payment, a job, a date or a step, or put
   something new down, from wherever you are. */
import { el, html, all, brief, cap, clock, gap, long, nth, price, usd, when } from "./parts.js";
import { priced } from "./afford.js";
import { partsOf, shown } from "./mine.js";
import { PAGES } from "./pages.js";
import { said } from "./pages/calendar.js";
import { wonder } from "./pages/money.js";
import { payments } from "./pages/payments.js";
import { SETUP } from "./settings.js";
import { find, question, store, today } from "./store.js";
import { read } from "./words.js";

const KIND = { account: "Account", bill: "Bill", budget: "Budget", deadline: "Deadline", plan: "Event", application: "Job", project: "Project", step: "Step", idea: "Idea", trip: "Trip", birthday: "Birthday", "to do": "To do", habit: "Habit", read: "To read", play: "To play", watch: "To watch", finished: "Finished", upkeep: "Upkeep", note: "Note", payment: "Payment", saving: "Saving for", want: "Want", holding: "Holding", win: "Accomplishment", certification: "Studying", resume: "Resume", home: "A home", car: "Car", past: "Milestone", prompt: "Prompt", setting: "Settings" };
/* what to light up once you are there */
const spot = (h) => (h.k === "budget" ? "cat-" + h.cat : h.k === "application" ? "job-" + h.id : h.k === "project" || h.k === "step" ? "p-" + h.id : h.k === "plan" ? (h.on?.slice(0, 7) === today().slice(0, 7) ? "m-" + h.on : "") : "");
/* it takes a sentence to be a question */
const asks = (t) => /\?$|^(who|what|when|where|why|how|can|could|should|do|does|did|am|is|are|will|which|tell)\b/i.test(t.trim()) && t.trim().split(/\s+/).length > 2;

export function seeker({ visit, c }) {
  const box = el`<dialog class="seek" aria-label="Find or add anything"><div class="ask-bar"><label class="sr" for="q">Find or add anything</label><input id="q" type="text" placeholder="Find or add anything" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" maxlength="120"><button class="quiet" type="button">Close</button></div><div class="found"></div></dialog>`;
  document.body.append(box);
  const q = box.querySelector("input"), out = box.querySelector(".found");
  let run = 0, t = 0, past = [];
  /* a payment can be put right from here, and then what was found is looked up again */
  const here = { ...c, do: async (a, o) => { const ok = await c.do(a, o); if (ok && box.open) await look(q.value, ++run); return ok; } };
  const shut = () => box.close();
  const off = (path, k) => { shut(); visit(path, k); };

  /* with nothing typed it is a map of the whole thing */
  const map = () => out.replaceChildren(el`<p class="hintline">Search, or add something: <b>dentist friday 9:30</b>, <b>class mon wed 10am until may 7</b>, <b>gym $25 on the 12th</b>.</p>`, el`<nav class="atlas-map" aria-label="Everything there is">${shown().map((n) => [n, PAGES[n]]).map(([n, p]) => html`<section data-app="${n}"><h3><a href="#${n}">${p.name}</a></h3><p>${partsOf(n).map((x) => html`<a href="#${n}/${x.id}">${x.name}</a> `)}</p></section>`)}<section><h3><a href="#settings">Settings</a></h3><p>${SETUP.map(([k, t]) => html`<a href="#settings/${k}">${t}</a> `)}</p></section></nav>`);
  out.addEventListener("click", (e) => { const a = e.target.closest("a[href^='#']"); if (a) { e.preventDefault(); e.stopPropagation(); off(a.getAttribute("href").slice(1)); } });

  /* what the words could become, spelled out before anything is kept */
  const offers = (text) => {
    const r = read(text, today()), l = [];
    if (r.v && r.t) l.push(["A bill", `${r.t}, ${price(r.v)} on the ${nth(r.dom || 1)} of every month`, { type: "addBill", n: r.t, v: String(r.v), day: String(r.dom || 1) }, "money/bills"]);
    if (r.t && r.on) l.push(["An event", `${r.t}, ${r.rep ? said(r.rep).replace(/^E/, "e") + (r.rep.unit === "week" && r.rep.days.length ? "" : ", from " + when(r.on)) : gap(r.on) < 7 ? when(r.on) : long(r.on)}${r.at ? " at " + clock(r.at) : ""}`, { type: "addEvent", t: r.t, on: r.on, at: r.at, ...(r.rep || {}), due: /\b(due|deadline)\b/i.test(text) }, "calendar/ahead"]);
    if (text.trim().length > 2) {
      l.push(["An idea", cap(text.trim()), { type: "addIdea", t: cap(text.trim()) }, "projects/ideas"]);
      if (!r.on && !r.v) for (const k of ["Read", "Play", "Watch"]) l.push([`To ${k.toLowerCase()}`, cap(text.trim()), { type: "addShelf", k, t: cap(text.trim()) }, "calendar/shelf"]);
    }
    return l;
  };
  const draw = (text, r) => {
    /* a thing with a price on it is a question before it is a bill */
    const add = r.paid?.when ? [] : offers(text), n = r.hits.length, pays = r.hits.filter((h) => h.k === "payment"), w = priced(text), x = read(text, today()), wants = w.v > 0 && (w.n || /\$/.test(text)) && store.view?.money.month.any && !x.dom && !x.on && !n;
    const list = el`<div>${store.view?.you.asks && asks(text) ? html`<button type="button" class="go think">Ask Atlas</button><p class="answer" role="status"></p>` : ""}${wants ? html`<button type="button" class="go get">Can I afford it?</button>` : ""}${r.paid ? html`<p class="sum">${usd(r.paid.v)}<small>${r.paid.n === 1 ? "one payment" : `${r.paid.n} payments`} ${r.paid.when || `since ${brief(r.paid.since)}`}</small></p>` : ""}<ul class="hits">${r.hits.map((h, i) => h.k === "payment" ? "" : html`<li><button type="button" data-i="${i}"><small>${KIND[h.k] || h.k}</small><span>${h.t}${h.s ? html`<small>${h.s}</small>` : ""}</span><b>${h.v != null ? price(Math.abs(h.v)) : ""}${h.on ? html`<small>${gap(h.on) > -2 && gap(h.on) < 7 ? when(h.on) : brief(h.on)}${h.at ? ", " + clock(h.at) : ""}</small>` : ""}</b></button></li>`)}</ul>${n || wants ? "" : html`<p class="hintline">No results</p>`}${add.length && n && !/bill|event/.test(add[0][0]) ? html`<div class="or"><span>Or add as</span>${add.map((a, i) => html`<button type="button" class="quiet" data-a="${i}">${a[0].toLowerCase()}</button>`)}</div>` : add.length ? html`<h3>Add as</h3><ul class="offers">${add.map((a, i) => html`<li><button type="button" data-a="${i}"><b>${a[0]}</b><span>${a[1]}</span></button></li>`)}</ul>` : ""}</div>`;
    if (pays.length) list.querySelector(".hits").after(payments(here, pays.map((h) => h.pay), { where: "f" }));
    all(list, "[data-i]").forEach((b) => b.addEventListener("click", () => { const h = r.hits[+b.dataset.i]; off(h.go, spot(h)); }));
    all(list, "[data-a]").forEach((b) => b.addEventListener("click", async () => {
      const a = add[+b.dataset.a];
      b.disabled = true;
      if (await c.do(a[2])) off(a[3]);
      else b.disabled = false;
    }));
    list.querySelector(".get")?.addEventListener("click", () => { wonder(text.trim()); off("money/month", "wish"); });
    const think = list.querySelector(".think"), answer = list.querySelector(".answer");
    think?.addEventListener("click", async () => {
      think.disabled = true;
      think.textContent = "Searching";
      try {
        const a = (await question(text.trim(), past)).text;
        past = [...past.slice(-2), { q: text.trim(), a }];
        answer.textContent = a;
        think.remove();
      } catch (e) { answer.textContent = e.message; think.disabled = false; think.textContent = "Ask again"; }
    });
    /* a plan or a bill spelled out in full is what you meant; put it first */
    if (add.length && !wants && /bill|event/.test(add[0][0])) list.prepend(list.querySelector("h3"), list.querySelector(".offers"));
    out.replaceChildren(list);
  };
  const look = async (text, me) => {
    let r = { hits: [], paid: null };
    try { r = await find(text.trim()); } catch (e) { if (me === run) out.replaceChildren(el`<p class="hintline">${e.message}</p>`); return; }
    if (me === run) draw(text, r);
  };
  q.addEventListener("input", () => {
    const text = q.value, me = ++run;
    clearTimeout(t);
    if (text.trim().length < 2) return map();
    t = setTimeout(() => look(text, me), 130);
  });
  /* down the list with the arrows, and Enter takes the first one */
  box.addEventListener("keydown", (e) => {
    const l = all(out, "button,a"), i = l.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); (l[i + 1] || l[0])?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); i <= 0 ? q.focus() : l[i - 1].focus(); }
    else if (e.key === "Enter" && e.target === q) { e.preventDefault(); out.querySelector(".get,[data-a],[data-i],.pays button")?.click(); }
    e.stopPropagation();
  });
  box.querySelector(".quiet").addEventListener("click", shut);
  box.addEventListener("click", (e) => e.target === box && shut());
  box.addEventListener("close", () => { run++; clearTimeout(t); });
  return () => { q.value = ""; past = []; map(); box.showModal(); q.focus(); };
}
