/* What is owed, as a hill you walk down. Every loan is a layer of it, and the
   dearest one goes first. */
import { all, change, editingIs, el, html, pen, svgs, adder, plus, slide, some, usd } from "../parts.js";
import { clearAll } from "../../rules/loanMath.js";
import { today } from "../store.js";

/* "June 2030", some months from now */
const by = (n) => new Date(plus(today(), Math.round(n * 30.44)) + "T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
const time = (n) => (n < 12 ? some(n, "month") : n % 12 === 0 ? some(n / 12, "year") : `${some(Math.floor(n / 12), "year")} and ${some(n % 12, "month")}`);

export function owing(c) {
  const V = c.v().money, L = V.loans.filter((x) => x.ends), ask = V.loans.filter((x) => x.ask), stuck = V.loans.filter((x) => x.pay > 0 && !x.ends);
  if (!L.length && !ask.length && !stuck.length) return "";
  /* what the sums below stand on, and a way to put it right */
  const p = el`<div class="owing"><h3>Loan payoff</h3><ul class="held terms">${[...L, ...stuck].filter((x) => x.t !== "Credit card").map((x) => html`<li><button type="button" class="line" data-id="${x.id}"><span>${x.n}<small>${usd(x.pay)} a month at ${x.rate}%</small></span><b>${usd(x.bal)}</b>${pen}</button></li>`)}</ul></div>`;
  all(p, ".line").forEach((b) => b.addEventListener("click", () => { const id = "acc-" + b.dataset.id; if (!editingIs(id)) change(c, id, L.concat(stuck).find((x) => x.id === b.dataset.id).hand ? "v" : "pay"); else document.getElementById(`f-${id}-pay`)?.focus(); }));
  if (L.length) {
    const D = L.map((x) => ({ bal: x.bal, rate: x.rate, pay: x.pay })), plain = clearAll(D), n = plain.months, W = 720, H = 120, most = plain.rows[0].reduce((s, x) => s + x, 0), X = (m) => (m / n) * W, Y = (v) => H - (v / most) * H;
    /* enough points to be smooth, not one for every month of a mortgage */
    const step = Math.max(1, Math.ceil(n / 120)), at = (R) => { const l = []; for (let m = 0; m < R.rows.length; m += step) l.push(m); if (l[l.length - 1] !== R.rows.length - 1) l.push(R.rows.length - 1); return l; };
    const top = (R, k) => (m) => R.rows[m].slice(k).reduce((s, x) => s + x, 0);
    const path = (R, f) => at(R).map((m, i) => `${i ? "L" : "M"}${X(m).toFixed(1)} ${Y(f(m)).toFixed(1)}`).join("");
    const fig = el`<figure><div class="plot slope" role="img" aria-label="What you owe, month by month, until it is gone"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"></svg><i class="end"></i></div><div class="axis"><span>today</span><span class="until"></span></div></figure>`, svg = fig.querySelector("svg"), end = fig.querySelector(".end"), until = fig.querySelector(".until"), say = el`<p class="lede" role="status"></p>`;
    const room = Math.max(200, Math.min(1000, Math.round((V.saving.kept * 0.6) / 50) * 50));
    const draw = (x) => {
      const R = x ? clearAll(D, x) : plain;
      svg.replaceChildren(...svgs`${L.map((_, k) => html`<path d="${path(R, top(R, k))}L${X(R.months)} ${H}L0 ${H}Z" class="s${k % 3}"/>`)}${x ? html`<path d="${path(plain, top(plain, 0))}" class="ln before"/>` : ""}<path d="${path(R, top(R, 0))}" class="ln"/>`);
      end.style.left = until.style.left = `${(R.months / n) * 100}%`;
      until.textContent = by(R.months);
      until.classList.toggle("last", R.months > n * 0.86);
      const sooner = n - R.months, less = plain.interest - R.interest;
      say.replaceChildren(...el`<span>${x ? html`Paid off <b>${by(R.months)}</b>, ${time(sooner)} sooner. Saves ${usd(less)} in interest.` : html`Paid off <b>${by(n)}</b> with ${usd(plain.interest)} in interest.`}${x && L.length > 1 ? ` Extra goes to ${L[0].n} first (highest rate).` : ""}</span>`.childNodes);
      return x ? `${usd(x)} extra a month` : "$0 extra";
    };
    p.append(fig, slide({ key: "faster", max: room, step: 25 }, draw), say);
    /* the hill has more than one color when there is more than one loan in it */
    if (L.length > 1) p.append(el`<ul class="key">${L.map((x, k) => html`<li class="s${k % 3}">${x.n}${x.rate ? `, ${x.rate}%` : ""}</li>`)}</ul>`);
  }
  for (const x of stuck) p.append(el`<p class="lede bad">${usd(x.pay)} a month doesn't cover the interest on ${x.n}.</p>`);
  for (const x of ask) p.append(adder(c, { id: "loan-" + x.id, say: `Add payment info for ${x.n}`, go: "Save", fields: [{ k: "pay", say: "Monthly payment", hint: "$250", v: x.hint || "", mode: "decimal", need: 1 }, { k: "rate", say: "Interest, % a year", hint: "4.9", mode: "decimal", need: 1 }], make: (v) => ({ type: "account", id: x.id, ...v }) }));
  return p;
}
