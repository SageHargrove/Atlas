/* Spending: a month at a time, by what it went on. Any month, not only this one. */
import { el, html, all, adder, brief, cap, fold, monthName, num, price, some, tidy, tidyButton, top, usd } from "../parts.js";
import { monthOf } from "../store.js";
import { payments } from "./payments.js";

/* which budget is open, and which month is on the page when it isn't this one.
   A month that is over is asked for once and kept until something changes. */
let openCat = null, at = null, kept = null, wait = null;
const named = (m, now) => monthName(m) + (m.slice(0, 4) === now.slice(0, 4) ? "" : " " + m.slice(0, 4));
const step = (m, n) => { const [y, k] = m.split("-").map(Number); return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 7); };

export function spending(c) {
  const now = c.v().money.spending, rev = c.v().rev, s = at && at !== now.m && kept?.m === at ? kept.s : now;
  const go = async (m, o = {}) => {
    wait = m;
    if (m !== now.m && (kept?.m !== m || kept.rev !== rev)) {
      let got;
      try { got = await monthOf(m); } catch (e) { return c.toast(e.message); }
      /* somebody quicker than the answer has already gone somewhere else */
      if (wait !== m) return;
      kept = { m, rev, s: got };
    }
    at = m === now.m ? null : m;
    c.redraw(o);
  };
  /* something changed while an older month was on the page, so ask again */
  if (s !== now && kept.rev !== rev) go(at);
  if (tidy("cats")) return sorts(c, now);

  const m = named(s.m, now.m), less = s.before - s.total, prev = step(s.m, -1), next = step(s.m, 1);
  const say = !s.list.length ? (s === now ? `Nothing spent in ${m} yet.` : "Nothing spent that month.")
    : [s.over ? `${s.over.n} is ${usd(s.over.by)} over budget.` : s.set ? "Everything is within budget." : "", s.before ? `${usd(Math.abs(less))} ${less >= 0 ? "less" : "more"} than ${s === now ? "this time last month" : `in ${monthName(prev)}`}.` : ""].filter(Boolean).join(" ");
  const most = Math.max(1, ...s.list.map((x) => Math.max(x.spent, x.limit)));
  const p = el`<div>${top(`Spent in ${m}`, usd(s.total), say)}<div class="months">${s.m > s.first ? html`<button type="button" class="quiet back" data-k="m-back" data-m="${prev}">${named(prev, now.m)}</button>` : ""}${s === now ? "" : html`<button type="button" class="quiet on" data-k="m-on" data-m="${next}">${next === now.m ? "This month" : named(next, now.m)}</button>`}</div>
    <ul class="bars">${s.list.map((x) => {
      const over = x.limit && x.spent > x.limit, w = (v) => (v / most) * 100;
      return html`<li><button type="button" aria-expanded="${openCat === x.id}" class="${over ? "over" : ""}" data-k="cat-${x.id}" data-c="${x.id}"><span>${x.n}</span><b>${usd(x.spent)}<small>${x.limit ? ` of ${usd(x.limit)}` : ""}</small></b><i class="track"><u style="--w:${w(over ? x.limit : x.spent)}%"></u>${over ? html`<s style="--x:${w(x.limit)}%;--w:${w(x.spent - x.limit)}%"></s>` : ""}${x.limit ? html`<em style="left:${w(x.limit)}%"></em>` : ""}</i></button><div class="more"><div></div></div></li>`;
    })}</ul><div class="tools"></div></div>`;
  const b = all(p, ".bars button[aria-expanded]"), tools = p.querySelector(".tools");
  b.forEach((q, i) => {
    const x = s.list[i], inside = q.nextElementSibling.firstElementChild, fill = () => inside.firstChild || inside.append(...budget(c, x, s, go));
    if (openCat === x.id) fill();
    q.addEventListener("click", () => {
      const o = q.getAttribute("aria-expanded") !== "true";
      openCat = o ? x.id : null;
      if (o) fill();
      b.forEach((e) => e.setAttribute("aria-expanded", e === q && o));
    });
  });
  all(p, ".months button").forEach((q) => q.addEventListener("click", () => go(q.dataset.m, { focus: q.dataset.k })));
  tools.append(fold(p.querySelector(".bars"), "bars", 6), usually(c, now), adder(c, { id: "cat", say: "Add a budget", fields: [{ k: "n", say: "Category", hint: "Pets", need: 1, max: 40 }, { k: "v", say: "Monthly limit (optional)", hint: "$40", mode: "decimal" }], make: (v) => ({ type: "addCat", ...v }) }), tidyButton(c, "cats", now.cats.length > 0));
  return p;
}

/* One budget, opened: how it has gone, what is in it, and what to keep it under. */
function budget(c, x, s, go) {
  const over = x.limit && x.spent > x.limit, most = Math.max(x.limit, ...x.past), out = [];
  const usual = x.usual ? ` You usually spend about ${usd(x.usual)}.` : "";
  out.push(el`<p>${!x.id ? "Pick a category and similar transactions follow." : (over ? `${usd(x.spent - x.limit)} over your ${usd(x.limit)} limit.` : x.limit ? `${usd(x.limit - x.spent)} left.` : `${cap(some(x.count, "transaction"))}, no limit set.`) + usual}</p>`);
  if (x.id && x.past.length > 1 && x.past.some((v) => v > 0)) {
    const g = el`<div class="six" role="group" aria-label="${x.n}, the last ${num(x.past.length)} months">${x.past.map((v, i) => html`<button type="button" class="${v > x.limit && x.limit ? "over" : ""}" ${s.six[i] === s.m ? html`aria-current="true"` : ""} data-m="${s.six[i]}" data-k="six-${x.id}-${s.six[i]}" aria-label="${monthName(s.six[i])}: ${usd(v)}"><b>${usd(v)}</b><i style="--h:${(v / most) * 62}px"></i><span>${monthName(s.six[i]).slice(0, 3)}</span></button>`)}${x.limit ? html`<em style="--at:${x.limit / most}"></em>` : ""}</div>`;
    all(g, "button").forEach((q) => q.addEventListener("click", () => q.dataset.m !== s.m && go(q.dataset.m, { focus: q.dataset.k })));
    out.push(g);
  }
  if (x.id) {
    out.push(payments(c, x.list, { where: "s", small: () => "", day: (t) => brief(t.on) }));
    if (x.count > x.list.length) out.push(el`<p class="note">Plus ${x.count - x.list.length} more</p>`);
    const f = el`<form class="limit" data-cat="${x.id}"><label for="lim-${x.id}">Monthly limit</label><input id="lim-${x.id}" inputmode="decimal" value="${x.limit || ""}" placeholder="None" maxlength="9"><button class="quiet" type="submit">Save</button></form>`;
    f.addEventListener("submit", (e) => { e.preventDefault(); c.do({ type: "limit", cat: x.id, v: f.querySelector("input").value.replace(/[$,\s]/g, "") || 0 }); });
    out.push(f);
  } else {
    const l = el`<ul class="rows sorting">${x.list.map((t) => html`<li><time>${brief(t.on)}</time><span>${t.n}</span><b>${price(-t.v)}</b><select data-txn="${t.id}" aria-label="Category for ${t.n}"><option value="">Pick a category</option>${s.cats.map((k) => html`<option value="${k.id}">${k.n}</option>`)}</select></li>`)}</ul>`;
    all(l, "select").forEach((q) => q.addEventListener("change", () => q.value && c.do({ type: "sort", txn: q.dataset.txn, cat: q.value })));
    out.push(l);
  }
  return out;
}

/* Limits out of what you really spend, shown before anything is set. */
let offered = false;
function usually(c, s) {
  const l = s.cats.filter((x) => x.usual > 0), off = l.filter((x) => x.usual !== x.limit), lands = c.v().set.lands;
  if (!off.length) return "";
  const box = el`<div class="adder"><button type="button" class="quiet" data-k="usually">Suggest limits</button></div>`, b = box.firstElementChild;
  const show = () => {
    b.hidden = offered = true;
    const sum = l.reduce((a, x) => a + x.usual, 0), p = el`<div class="usually"><ul class="rows">${l.map((x) => html`<li><span>${x.n}${x.limit && x.limit !== x.usual ? html`<small>now ${usd(x.limit)}</small>` : ""}</span><b>${usd(x.usual)}</b></li>`)}</ul><p class="lede">${usd(sum)} a month total${lands ? `, out of ${usd(lands)} take-home` : ""}. Based on your median month.</p><div class="two"><button type="button" class="go">Set all</button><button type="button" class="quiet">Cancel</button></div></div>`;
    p.querySelector(".go").addEventListener("click", () => c.do({ type: "limits", l: l.map((x) => [x.id, x.usual]) }, { kept: () => (offered = false) }));
    p.querySelector(".two .quiet").addEventListener("click", () => { offered = false; p.remove(); b.hidden = false; b.focus(); });
    box.append(p);
  };
  b.addEventListener("click", show);
  if (offered) show();
  return box;
}

/* The budgets themselves: what they are called, and which can go. */
function sorts(c, s) {
  const p = el`<div>${top("Categories", s.cats.length, "Transactions in a removed category go back to unsorted.")}<ul class="right">${s.cats.map((x) => html`<li><form class="limit" data-id="${x.id}"><label class="sr" for="cat-n-${x.id}">Name</label><input class="wide" id="cat-n-${x.id}" value="${x.n}" maxlength="40"><button type="submit" class="quiet">Rename</button><button type="button" class="quiet drop" aria-label="Remove ${x.n}">Remove</button></form></li>`)}</ul><div class="tools"></div></div>`;
  all(p, "form").forEach((f) => {
    f.addEventListener("submit", (e) => { e.preventDefault(); c.do({ type: "cat", id: f.dataset.id, n: f.querySelector("input").value }); });
    f.querySelector(".drop").addEventListener("click", () => c.do({ type: "dropCat", id: f.dataset.id }));
  });
  const L = c.v().money.splits, l = s.cats.map((x) => [x.id, x.n]);
  if (L.length) {
    const u = el`<div><h3>Split payments</h3><ul class="kept">${L.map((x) => html`<li><span>${x.n}<small>${x.parts.map((q) => `${price(q.v)} ${q.n}`).join(", ")}${x.rest ? `, the rest ${x.rest}` : ""}</small></span><button type="button" class="quiet" data-i="${x.i}">Remove</button></li>`)}</ul></div>`;
    all(u, "[data-i]").forEach((b, i) => b.addEventListener("click", () => c.do({ type: "dropSplit", i: L[i].i, n: L[i].n })));
    p.querySelector(".tools").before(u);
  }
  if (l.length > 1) p.querySelector(".tools").append(adder(c, { id: "split", say: "Split a payment", fields: [{ k: "n", say: "Name contains", hint: "Rent and parking", need: 1, max: 60 }, { k: "v", say: "First part", hint: "$100", mode: "decimal", need: 1 }, { k: "cat", say: "Goes to", options: l }, { k: "rest", say: "The rest goes to", options: l, v: l[1][0] }], make: (v) => ({ type: "addSplit", ...v }) }));
  p.querySelector(".tools").append(tidyButton(c, "cats"));
  return p;
}
