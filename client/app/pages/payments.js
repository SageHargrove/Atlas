/* Payments: what went in and out, and one tap to put any of them right. */
import { el, html, all, adder, brief, cap, fold, gap, num, price, top, usd, when } from "../parts.js";
import { today } from "../store.js";

let openPay = null, moved = "";
/* A list of payments. Each one opens into where it belongs, whether it was only
   you moving your own money, and the bank's own words for it. The same list is
   used wherever payments turn up, so where tells one place from another. */
export function payments(c, l, { where = "", small = (t) => t.c, day = (t) => (gap(t.on) > -2 ? cap(when(t.on)) : brief(t.on)) } = {}) {
  const key = (t) => where + t.id;
  const ul = el`<ul class="pays">${l.map((t) => html`<li><button type="button" aria-expanded="${openPay === key(t)}" data-k="pay-${key(t)}"><time>${day(t)}</time><span>${t.n}${small(t) ? html`<small>${small(t)}</small>` : ""}</span><b class="${t.v > 0 ? "in" : ""}">${t.v > 0 ? "+" + usd(t.v) : price(-t.v)}</b></button><div class="more"><div></div></div></li>`)}</ul>`;
  const b = all(ul, "button[aria-expanded]");
  b.forEach((q, i) => {
    const inside = q.nextElementSibling.firstElementChild, fill = () => inside.firstChild || inside.append(mend(c, l[i], key(l[i])));
    if (openPay === key(l[i])) fill();
    q.addEventListener("click", () => {
      const o = q.getAttribute("aria-expanded") !== "true";
      openPay = o ? key(l[i]) : null;
      moved = "";
      if (o) fill();
      b.forEach((e) => e.setAttribute("aria-expanded", e === q && o));
    });
  });
  return ul;
}
function mend(c, t, id) {
  const out = t.v <= 0, cats = c.v().money.spending.cats;
  const p = el`<div class="mend">${t.was ? html`<p>${t.was}</p>` : ""}${out && cats.length ? html`<div class="field"><label for="in-${id}">Category</label><select id="in-${id}" data-k="in-${id}"><option value="">None</option>${cats.map((k) => html`<option value="${k.id}" ${k.id === t.k ? html`selected` : ""}>${k.n}</option>`)}</select></div>${t.like ? html`<label class="flip"><input type="checkbox" id="all-${id}" data-k="all-${id}"><span>${t.like === 1 ? "The other one" : `The other ${num(t.like)}`} from ${t.n} too</span></label>` : ""}` : ""}<div class="two"><button type="button" class="quiet own">This was a transfer</button>${t.hand ? html`<button type="button" class="quiet drop">Remove</button>` : ""}</div></div>`;
  const s = p.querySelector("select"), rest = p.querySelector("[type=checkbox]");
  s?.addEventListener("change", () => { moved = t.id; c.do({ type: "pay", id: t.id, cat: s.value, all: !!rest?.checked }, { kept: () => rest && (rest.checked = false) }); });
  /* "the others too" can be an afterthought, but only right after this one moved:
     before that it is a wish for the move still to come */
  rest?.addEventListener("change", () => rest.checked && moved === t.id && s.value === t.k && c.do({ type: "pay", id: t.id, cat: s.value, all: true }, { kept: () => (rest.checked = false) }));
  p.querySelector(".own").addEventListener("click", async () => {
    if (await c.do({ type: "pay", id: t.id, kind: "xfer" })) c.toast(`Marked as a transfer. Tap to undo`, () => c.do({ type: "pay", id: t.id, kind: out ? "out" : "in", ...(out && t.k ? { cat: t.k } : {}) }), 8000);
  });
  p.querySelector(".drop")?.addEventListener("click", () => c.do({ type: "dropPay", id: t.id }));
  return p;
}

/* ---------- the last few ---------- */
export function latest(c) {
  const L = c.v().money.latest, cats = c.v().money.spending.cats;
  if (!L.length && !c.v().money.month.any) return null;
  const week = c.v().money.month.past.slice(-7).reduce((s, d) => s + d.spent, 0);
  const p = el`<div>${top("Transactions", "", week ? `${usd(week)} spent in the last 7 days. Tap one to edit.` : L.length ? "Tap one to edit." : "No transactions yet.")}<div class="tools"></div></div>`, ul = payments(c, L), tools = p.querySelector(".tools"), b = el`<button type="button" class="quiet">Search all</button>`;
  tools.before(ul);
  b.addEventListener("click", () => c.seek());
  tools.append(fold(ul, "pays", 6, () => "Show more"), ...(L.length ? [b] : []),
    adder(c, { id: "pay", say: "Add a transaction", fields: [{ k: "n", say: "Name", hint: "Haircut", need: 1, max: 80 }, { k: "v", say: "Amount", hint: "$25", mode: "decimal", need: 1 }, { k: "cat", say: "Category", options: [["", "None"], ...cats.map((x) => [x.id, x.n])] }, { k: "on", say: "When", type: "date", v: today() }, { k: "in", say: "This was income", type: "check" }], make: (v) => ({ type: "addPay", ...v }) }));
  return p;
}
