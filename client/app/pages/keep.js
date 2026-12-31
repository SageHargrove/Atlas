/* What you keep, what it is for, and what of it was never yours. */
import { el, html, all, adder, brief, cap, monthName, on, some, change, editor, editingIs, top, usd, gap } from "../parts.js";
import { today } from "../store.js";
import { next } from "./next.js";

/* ---------- what you keep ----------
   Each month is a jar: how tall it is, is what came in; how full, what went out
   again. What is written over it is what you kept. */
export function keep(c) {
  const L = c.v().money.flow;
  if (!L.some((x) => x.in)) return null;
  const full = L.filter((x) => x.m !== today().slice(0, 7)), use = full.length ? full : L, avg = use.reduce((s, x) => s + x.in - x.out, 0) / use.length, most = Math.max(...L.map((x) => Math.max(x.in, x.out)));
  const p = el`<div>${top("Saved per month", (avg < 0 ? "" : "+") + usd(avg), "Average income minus spending. Jars show spending.")}
    <ul class="jars">${L.map((x) => { const k = x.in - x.out; return html`<li class="${k < 0 ? "bad" : ""}" aria-label="${monthName(x.m)}: ${usd(x.in)} in, ${usd(x.out)} out"><b>${(k < 0 ? "" : "+") + (Math.abs(k) >= 1000 ? (k < 0 ? "-" : "") + "$" + (Math.abs(k) / 1000).toFixed(1) + "k" : usd(k))}</b><i style="--h:${Math.round(18 + (Math.max(x.in, x.out) / most) * 82)}px"><u style="--f:${x.in ? Math.min(100, (x.out / Math.max(x.in, x.out)) * 100) : 100}%"></u></i><span>${monthName(x.m).slice(0, 3)}</span></li>`; })}</ul>
    <div class="for"></div></div>`;
  p.querySelector(".for").append(...pots(c), next(c));
  p.append(...tax(c));
  return p;
}
/* ---------- what it is for ----------
   A bar for everything you are saving up for, and when it gets there. */
let openPot = null;
function pots(c) {
  const S = c.v().money.saving, month = (m) => new Date(m + "-15T12:00:00").toLocaleDateString("en-US", { month: "long", ...(m.slice(0, 4) === today().slice(0, 4) || gap(m + "-15") < 300 ? {} : { year: "numeric" }) });
  const say = (g) => (!g.left ? "Goal reached." : g.late ? `Past its ${brief(g.by)} date.` : g.by && g.need > g.monthly ? `Needs ${usd(g.need)} a month to hit ${brief(g.by)}${g.monthly ? `. You're at ${usd(g.monthly)}` : ""}.` : g.done ? `On track for ${month(g.done)} at ${usd(g.monthly)} a month.` : g.monthly ? `Over 50 years away at ${usd(g.monthly)} a month.` : "No monthly amount set.");
  const ul = el`<ul class="bars pots">${S.rows.map((g) => html`<li><button type="button" aria-expanded="${openPot === g.id}" data-k="g-${g.id}" data-id="${g.id}"><span>${g.n}<small class="${g.left && (g.late || (g.by && g.need > g.monthly)) ? "bad" : ""}">${say(g)}</small></span><b>${usd(g.has)}<small>of ${usd(g.target)}</small></b><i class="track"><u style="--w:${Math.min(100, (g.has / g.target) * 100)}%"></u></i></button><div class="more"><div>${g.tied ? html`<p>Tracks the balance of ${g.tied}.</p>` : html`<form class="limit" data-id="${g.id}" data-f="put"><label for="put-${g.id}">Add money</label><input id="put-${g.id}" inputmode="decimal" placeholder="$50" maxlength="10"><button class="quiet" type="submit">Add</button></form>`}<button type="button" class="quiet" data-goal="${g.id}" data-k="e-goal-${g.id}">Edit goal</button></div></div></li>`)}</ul>`;
  const b = all(ul, "button[aria-expanded]");
  b.forEach((q) => q.addEventListener("click", () => { const o = q.getAttribute("aria-expanded") !== "true"; openPot = o ? q.dataset.id : null; b.forEach((e) => e.setAttribute("aria-expanded", e === q && o)); }));
  all(ul, "form").forEach((f) => f.addEventListener("submit", (e) => { e.preventDefault(); const v = f.querySelector("input").value; if (v || f.dataset.f !== "put") { c.do({ type: "save", id: f.dataset.id, [f.dataset.f]: v }); } }));
  all(ul, "[data-goal]").forEach((q) => {
    const g = S.rows.find((x) => x.id === q.dataset.goal), id = "goal-" + g.id;
    q.addEventListener("click", () => change(c, id, "v"));
    if (editingIs(id)) q.replaceWith(editor(c, { id, name: g.n, fields: [{ k: "v", say: "Target amount", v: String(g.target), mode: "decimal", need: 1 }, ...(g.tied ? [] : [{ k: "has", say: "Saved so far", v: String(g.has), mode: "decimal" }]), { k: "monthly", say: "Monthly amount", hint: "None", v: g.monthly ? String(g.monthly) : "", mode: "decimal" }, { k: "by", say: "Target date", type: "date", v: g.by || "" }, { k: "n", say: "Goal", v: g.n, need: 1, max: 60 }], make: (v) => ({ type: "save", id: g.id, ...v }), drop: { type: "dropSave", id: g.id } }));
  });
  const tools = el`<div class="tools"></div>`;
  tools.append(adder(c, { id: "save", say: S.rows.length ? "Add a goal" : "Add a savings goal", go: "Add", fields: [{ k: "n", say: "Goal", hint: "Moving out", need: 1, max: 60 }, { k: "v", say: "Target amount", hint: "$6,000", mode: "decimal", need: 1 }, { k: "monthly", say: "Monthly amount", hint: "$250", mode: "decimal" }, { k: "by", say: "Target date (optional)", type: "date" }, { k: "from", say: "Account", options: [["", "Track here"], ...S.from.map((a) => [a.id, a.n])] }], make: (v) => ({ type: "addSave", ...v }) }));
  return [el`<h3>Goals</h3>`, ...(S.rows.length ? [ul] : [el`<p class="lede">Monthly amounts lower what you have left to spend.</p>`]), tools];
}
const on2 = (m) => (/\d/.test(m) ? "in " : "by ") + m;

/* ---------- tax ----------
   Only for money that came without any taken out of it. */
const TAXED = [["unknown", "Was tax taken out?"], ["w2", "Tax was taken out"], ["se", "No tax taken out"], ["none", "Not income"]];
function tax(c) {
  const X = c.v().money.tax;
  if (!X.any) return [];
  const from = X.sources.filter((s) => s.k === "se").map((s) => name(s.n)), n = X.next, p = el`<div class="tax"><h3>Taxes you may owe</h3><p class="lede">${X.ask ? `${cap(some(X.ask, "payment source"))} below: was tax taken out of ${X.ask === 1 ? "it" : "them"}?` : n ? html`About <b>${usd(n.v)}</b> ${n.last ? `with your return, ${on(n.on)}` : `by ${brief(n.on)}`}, on the ${usd(X.on)} from ${from.slice(0, 2).join(" and ")}${from.length > 2 ? " and others" : ""}. Set aside ${X.aside}% of income like this.` : "Nothing owed so far. Estimate only."}</p>
    <ul class="rows sorting">${X.sources.map((s) => html`<li><span>${name(s.n)}</span><b>${usd(s.v)}</b><select data-id="${s.id}" data-k="tax-${s.id}" aria-label="Was tax taken out of ${name(s.n)}?">${TAXED.filter(([k]) => k !== "unknown" || s.k === "unknown").map(([k, t]) => html`<option value="${k}" ${k === s.k ? html`selected` : ""}>${t}</option>`)}</select></li>`)}</ul>
    <form class="limit"><label for="sent">Paid so far this year</label><input id="sent" inputmode="decimal" value="${X.paid || ""}" placeholder="$0" maxlength="10"><button class="quiet" type="submit">Save</button></form><p class="note">Federal only. An estimate based on your ${X.year} deposits.</p></div>`;
  all(p, "select").forEach((q) => q.addEventListener("change", () => c.do({ type: "tax", id: q.dataset.id, k: q.value })));
  p.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); c.do({ type: "tax", paid: p.querySelector("#sent").value || 0 }); });
  return [p];
}
const name = (s) => (/[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s/&-])([a-z])/g, (m, a, b) => a + b.toUpperCase()));
