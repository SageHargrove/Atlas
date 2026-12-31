/* What is out there growing: every holding as its own small hill, six months wide. */
import { el, html, all, adder, change, editor, editingIs, pen, press, slide, some, tidy, tidyButton, top, usd, price } from "../parts.js";
import { prices, today } from "../store.js";

const share = (n) => (Number.isInteger(n) ? String(n) : String(+n.toFixed(3)));
/* "Vanguard Total Stock Market ETF" is a mouthful, and everyone knows it's a fund */
const short = (s) => String(s || "").replace(/^(The |Vanguard |Fidelity |Schwab |iShares |SPDR )/i, "").replace(/\s+(ETF|Index Fund|Fund|Trust|Inc\.?|Corp(oration)?\.?|Company|Co\.?|Class [A-Z]|Common Stock|Shares?)(\s|,|$).*$/i, "").slice(0, 34);
const hill = (l) => {
  const lo = Math.min(...l), hi = Math.max(...l), W = 120, H = 34, y = (v) => (H - 3 - ((v - lo) / (hi - lo || 1)) * (H - 8)).toFixed(1), x = (i) => ((i / (l.length - 1)) * W).toFixed(1), d = l.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");
  return html`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L${W} ${H}L0 ${H}Z" class="under"/><path d="${d}" class="ln"/></svg>`;
};
const moved = (q) => (q?.price && q?.prevClose ? ((q.price - q.prevClose) / q.prevClose) * 100 : null);
const pct = (v) => (v == null ? "" : `${v >= 0 ? "up" : "down"} ${Math.abs(v).toFixed(Math.abs(v) < 0.1 ? 2 : 1)}%`);

export function growing(c) {
  const V = c.v().money, I = V.invest, w = V.worth.by, there = w.invested + w.later, T = tidy("folio");
  const flows = V.flow.some((x) => x.in);
  if (!I.rows.length && !I.watch.length && !there && !flows) return null;
  const p = el`<div>${top("Investments", usd(there), I.rows.length ? "" : "Connect your brokerage or add holdings to see them here.")}
    <ul class="folio">${I.rows.map((h) => html`<li data-s="${h.s}"><span><b>${h.s}</b><small>${share(h.n)} shares</small></span><i class="hill"></i><b class="worth">${h.cost ? html`<small>paid ${usd(h.cost)}</small>` : ""}</b>${h.bank ? "" : html`<button type="button" class="penned" data-id="${h.id}" data-k="e-hold-${h.id}" aria-expanded="${editingIs("hold-" + h.id)}" aria-label="Edit ${h.s}">${pen}</button>`}</li>`)}</ul>
    ${I.watch.length ? html`<h3>Watchlist</h3><ul class="folio eye">${I.watch.map((s) => html`<li data-s="${s}"><span><b>${s}</b></span><i class="hill"></i><b class="worth"></b>${T ? html`<button type="button" class="quiet off" data-s="${s}" aria-label="Stop watching ${s}">Remove</button>` : ""}</li>`)}</ul>` : ""}<div class="tools"></div></div>`;
  const lede = p.querySelector(".lede") || p.querySelector(".top").parentNode.insertBefore(el`<p class="lede"></p>`, p.querySelector(".folio")), syms = [...I.rows.map((h) => h.s), ...I.watch];
  if (syms.length) prices(syms).then((P) => {
    if (I.rows.length) {
      const known = I.rows.filter((h) => P[h.s]?.q?.price), now = known.reduce((s, h) => s + P[h.s].q.price * h.n, 0), day = known.reduce((s, h) => s + (P[h.s].q.prevClose ? (P[h.s].q.price - P[h.s].q.prevClose) * h.n : 0), 0), paid = known.filter((h) => h.cost), made = paid.reduce((s, h) => s + P[h.s].q.price * h.n - h.cost, 0);
      lede.textContent = known.length ? [Math.abs(day) >= 1 ? `${day > 0 ? "Up" : "Down"} ${usd(Math.abs(day))} today.` : "No change today.", paid.length ? `${paid.length === known.length ? "Your holdings are" : "Holdings with a cost are"} ${made >= 0 ? "up" : "down"} ${usd(Math.abs(made))} overall.` : ""].join(" ") : "Couldn't load prices.";
      if (known.length === I.rows.length && !there) p.querySelector(".top b").textContent = usd(now);
    }
    for (const e of all(p, ".folio li")) {
      const x = P[e.dataset.s], h = I.rows.find((r) => r.s === e.dataset.s && !e.closest(".eye")), d = moved(x?.q);
      if (!x?.q) continue;
      const n = short(x.q.name);
      e.querySelector("span").replaceChildren(...el`<span>${n && n.toUpperCase() !== e.dataset.s ? html`${n}<small>${e.dataset.s}${h ? `, ${share(h.n)} shares` : ""}</small>` : html`${e.dataset.s}${h ? html`<small>${share(h.n)} shares</small>` : ""}`}</span>`.childNodes);
      e.querySelector(".worth").replaceChildren(...el`<b>${h ? usd(x.q.price * h.n) : price(x.q.price)}<small class="${d < 0 ? "bad" : ""}">${pct(d)}</small></b>`.childNodes);
      if (x.h?.closes?.length > 2) { const i = e.querySelector(".hill"); i.className = "hill" + (x.h.pct6m < 0 ? " fell" : ""); i.replaceChildren(...el`<i>${hill(x.h.closes)}</i>`.childNodes); i.title = `Six months: ${x.h.pct6m >= 0 ? "up" : "down"} ${Math.abs(x.h.pct6m)}%`; }
    }
  }, (e) => (lede.textContent = e.message));
  all(p, ".penned").forEach((q) => {
    const h = I.rows.find((r) => r.id === q.dataset.id), id = "hold-" + h.id;
    q.addEventListener("click", () => change(c, id, "shares"));
    if (editingIs(id)) q.after(editor(c, { id, name: h.s, fields: [{ k: "shares", say: "Shares", v: String(h.n), mode: "decimal", need: 1 }, { k: "cost", say: "Total cost", hint: "$3,000", v: h.cost ? String(h.cost) : "", mode: "decimal" }], make: (v) => ({ type: "addHolding", s: h.s, ...v }), drop: { type: "dropHolding", id: h.id } }));
  });
  all(p, ".off").forEach((q) => q.addEventListener("click", () => c.do({ type: "watch", s: q.dataset.s, off: true })));
  p.querySelector(".tools").append(
    adder(c, { id: "holding", say: "Add a holding", fields: [{ k: "s", say: "Symbol", hint: "VTI", need: 1, max: 10 }, { k: "shares", say: "Shares", hint: "12.5", mode: "decimal", need: 1 }, { k: "cost", say: "Total cost", hint: "$3,000", mode: "decimal" }], make: (v) => ({ type: "addHolding", ...v }) }),
    adder(c, { id: "eye", say: "Add to watchlist", go: "Add", fields: [{ k: "s", say: "Symbol", hint: "NVDA", need: 1, max: 10 }], make: (v) => ({ type: "watch", ...v }) }),
    tidyButton(c, "folio", I.watch.length > 0));
  if (flows) p.append(more(c));
  return p;
}

/* ---------- if you put away more ---------- */
let years = 2;
function more(c) {
  /* how far you look decides whose money it is in: two years from now a dollar is
     still about a dollar, in thirty it isn't, so the long looks count in today's */
  const V = c.v().money, w = V.worth, full = V.flow.filter((x) => x.in && x.m !== today().slice(0, 7)), box = el`<div class="ahead-of"></div>`, far = el`<div class="sort" role="group" aria-label="Years ahead">${[2, 10, 30].map((y) => html`<button type="button" data-y="${y}" data-k="y-${y}">${y} years</button>`)}${V.order.need ? html`<button type="button" data-y="0" data-k="y-0">Retire</button>` : ""}</div>`, say = el`<p class="lede" role="status"></p>`, small = el`<p class="note"></p>`;
  const ahead = (x) => { const r = (years > 5 ? Math.max(0, w.rate - 3) : w.rate) / 1200; let a = w.total; for (let i = 0; i < years * 12; i++) a = a * (1 + r) + w.gain + x; return a; }, round = (v) => { const k = Math.pow(10, Math.max(2, Math.floor(Math.log10(Math.abs(v) || 1)) - 2)); return Math.round(v / k) * k; };
  /* enough that four cents on the dollar a year covers what a year costs now */
  const year = 12 * full.reduce((s, x) => s + x.out, 0) / (full.length || 1), enough = year * 25, till = (x) => { const r = Math.max(0, w.rate - 3) / 1200; let a = w.total, n = 0; while (a < enough && n < 1200) { a = a * (1 + r) + w.gain + x; n++; } return n < 1200 ? n : 0; };
  const draw = (x) => {
    all(far, "button").forEach((b) => press(b, +b.dataset.y === years));
    if (!years) {
      const n = till(x), was = till(0), sooner = was && n ? Math.round((was - n) / 12) : 0, d = +today().slice(0, 4) + Math.ceil(n / 12);
      say.replaceChildren(...(w.total >= enough ? el`<span>You have enough to retire at your current spending.</span>` : n ? el`<span>You could retire around <b>${d}</b> at your current spending.${sooner > 0 ? ` That's ${some(sooner, "year")} sooner.` : ""}</span>` : el`<span>Not at this rate. Try a higher amount.</span>`).childNodes);
      small.textContent = `Needs about ${usd(round(enough))}, 25 times your ${usd(round(year))} yearly spending. In today's dollars, assuming ${w.rate}% returns and 3% inflation. Not guaranteed.`;
      return x ? `${usd(x)} extra a month` : "$0 extra";
    }
    const v = ahead(x), extra = v - ahead(0);
    say.replaceChildren(...el`<span>In ${some(years, "year")}: about <b>${usd(round(v))}</b>${x ? `, ${usd(round(extra))} more than at your current rate` : ""}.${years === 30 ? ` That could pay out about ${usd(round(v * 0.04 / 12))} a month.` : ""}</span>`.childNodes);
    small.textContent = `Assumes ${w.known ? "the last year repeats" : "your usual months repeat"} and ${w.rate}% returns${years > 5 ? ", in today's dollars with 3% inflation" : ""}. Not guaranteed.`;
    return x ? `${usd(x)} extra a month` : "$0 extra";
  };
  const s = slide({ key: "more", max: 600, step: 25, v: 150 }, draw);
  all(far, "button").forEach((b) => b.addEventListener("click", () => { years = +b.dataset.y; s.querySelector("input").dispatchEvent(new Event("input")); }));
  box.append(el`<h3>What if you saved more?</h3>`, far, s, say, small);
  return box;
}
