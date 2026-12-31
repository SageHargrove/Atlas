/* Offers you have, and what a month would look like at any of them next to a month
   now. Type a salary and it moves. */
import { el, html, adder, some, top, usd } from "../parts.js";
import { aMonth } from "../../rules/offerMath.js";
import { priced } from "../afford.js";
import { jobs } from "./career.js";

/* what was typed last, so it is still there when you come back */
const typed = { base: "", city: "", bonus: "" };
const slab = (lands, there, left, most) => html`<ul class="slab" style="width:${Math.max(56, (lands / most) * 100)}%">${[["yours", "Left over", left], ["bill", "Living costs", there]].filter(([, , v]) => v > 0).map(([k, t, v]) => html`<li class="${k}" style="flex-grow:${Math.max(1, Math.round(v))}"><b>${usd(v)}</b><span>${t}</span></li>`)}</ul>`;

export function offer(c) {
  const V = c.v().career, O = V.offer, real = V.road.rows.find((r) => r.stage === 4 && r.pay) || V.road.rows.find((r) => r.stage === 3 && r.pay);
  if (!typed.base && real) Object.assign(typed, { base: "$" + real.pay.toLocaleString("en-US"), city: real.city === "Remote" ? "Remote" : O.cities.find((x) => real.city && real.city.toLowerCase().includes(x.n.toLowerCase()))?.n || "", bonus: real.bonus ? String(real.bonus) : "" });
  const who = real && typed.base === "$" + real.pay.toLocaleString("en-US") ? real.co : "", here = O.lands ? { lands: O.lands, there: O.spend, left: O.lands - O.spend } : null;
  const got = V.road.rows.filter((r) => r.stage === 4), p = el`<div>${top("Offers", got.length || "")}<div class="got"></div><h3>Compare</h3><p class="lede">${who ? `Using ${who}. Change the numbers to try another.` : "Enter a salary."}</p>
    <div class="form tryon"><div class="field"><label for="of-base">Salary</label><input id="of-base" data-live data-k="of-base" inputmode="decimal" placeholder="$60,000" value="${typed.base}" maxlength="12"></div><div class="field"><label for="of-city">Where</label><select id="of-city" data-k="of-city"><option value="">Anywhere</option><option value="Remote" ${typed.city === "Remote" ? html`selected` : ""}>Remote</option>${O.cities.map((x) => html`<option ${typed.city === x.n ? html`selected` : ""}>${x.n}</option>`)}</select></div><div class="field"><label for="of-bonus">Bonus, %</label><input id="of-bonus" data-live data-k="of-bonus" inputmode="decimal" placeholder="0" value="${typed.bonus}" maxlength="5"></div></div><div class="then" role="status"></div><div class="tools"></div></div>`;
  p.querySelector(".got").append(got.length ? jobs(c, got, () => ["!", "full", "Offer"]) : el`<p class="none">No offers yet</p>`);
  const [b, w, k] = ["base", "city", "bonus"].map((x) => p.querySelector("#of-" + x)), out = p.querySelector(".then");
  const col = () => (w.value === "Remote" ? O.remote : O.cities.find((x) => x.n === w.value)?.col || 100);
  const base = () => { const v = priced(b.value).v; return v && v < 1000 ? v * 1000 : v; };
  const draw = () => {
    Object.assign(typed, { base: b.value, city: w.value, bonus: k.value });
    const v = base();
    if (!v) return out.replaceChildren();
    const m = aMonth({ base: v, bonusPct: parseFloat(k.value) || 0, col: col() }, { spend: O.spend, homeCol: O.home }), more = here ? m.left - here.left : 0;
    /* what it is worth after the cost of living, against the offer you already have */
    const F = O.floor, worth = (v * (1 + (parseFloat(k.value) || 0) / 100)) / (col() / 100), held = F ? (F.base * (1 + F.bonus / 100)) / (F.col / 100) : 0, goals = m.left > 0 ? O.goals.map((g) => ({ n: g.n, now: g.monthly > 0 ? Math.ceil(g.left / g.monthly) : null, then: Math.max(1, Math.ceil(g.left / m.left)) })).filter((g) => !g.now || g.then < g.now).slice(0, 3) : [];
    const most = Math.max(m.lands, here?.lands || 0);
    out.replaceChildren(...el`<div><h4>New job: ${usd(m.lands)} a month after tax</h4>${slab(m.lands, m.there, m.left, most)}${here && O.spend ? html`<h4>Now: ${usd(here.lands)} a month after tax</h4>${slab(here.lands, here.there, here.left, most)}` : ""}
      <p class="lede">${m.left < 0 ? html`At your current spending you'd be <b>${usd(-m.left)}</b> short every month.` : here && O.spend ? html`<b>${usd(Math.abs(more))} ${more >= 0 ? "more" : "less"}</b> left over each month.` : html`<b>${usd(m.left)}</b> left over each month.`}${F ? ` Adjusted for cost of living, it's ${usd(Math.abs(worth - held))} a year ${worth >= held ? "more" : "less"} than ${F.co}.` : ""}</p>
      ${goals.length ? html`<ul class="rows">${goals.map((g) => html`<li><span>${g.n}</span><b>${some(g.then, "month")}${g.now ? html`<small>instead of ${some(g.now, "month")}</small>` : ""}</b></li>`)}</ul><p class="note">If everything left over went to one goal.</p>` : ""}<p class="note">Tax is a rough estimate. ${O.spend ? `Your ${usd(O.spend)} monthly spending is adjusted for cost of living.` : "Living costs show up once you have a few months of spending."}</p></div>`.childNodes);
  };
  for (const e of [b, k]) e.addEventListener("input", draw);
  w.addEventListener("change", draw);
  draw();
  const tools = p.querySelector(".tools");
  if (O.floor) {
    const q = el`<button type="button" class="quiet">Stop comparing with ${O.floor.co}</button>`;
    q.addEventListener("click", () => c.do({ type: "floor", off: true }));
    tools.append(q);
  }
  tools.append(adder(c, { id: "floor", say: O.floor ? "Compare with a different offer" : "Use this as the offer to beat", go: "Compare", fields: [{ k: "co", say: "Company", v: who, need: 1, max: 40, wide: 1 }], make: (v) => { if (!base()) throw new Error("Enter a salary first."); return { type: "floor", co: v.co, base: String(base()), bonus: k.value || 0, city: w.value, remote: w.value === "Remote" }; } }));
  return p;
}
