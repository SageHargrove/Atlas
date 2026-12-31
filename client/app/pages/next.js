/* Where the next dollar goes: five stones across, and the one you are standing
   on. The order is the one most people are taught; the numbers are yours. */
import { el, html, all, cap, monthName, some, usd } from "../parts.js";
import { today } from "../store.js";

let open = null;
export function next(c) {
  const O = c.v().money.order, kept = c.v().money.saving.kept, months = some(O.months, "month"), left = Math.max(0, O.want - O.cash);
  const soon = () => { const n = kept > 0 ? Math.ceil(left / kept) : 0, d = new Date(today().slice(0, 7) + "-15T12:00:00"); if (!n || n > 240) return ""; d.setMonth(d.getMonth() + n); const m = today(d).slice(0, 7); return ` At your current rate, you'd reach it in ${monthName(m)}${m.slice(0, 4) === today().slice(0, 4) ? "" : " " + m.slice(0, 4)}.`; };
  /* what each one is called, what it says when it is done, and what it says when it is your turn */
  const S = {
    match: ["401k match", "You're getting the full match.", O.match === "some" ? "You're missing part of the match. Raise your contribution." : "Does your employer match 401k contributions?"],
    dear: ["High-interest debt", O.clears && !O.dear.length ? "None. You pay the card off every month." : "None.", `${O.dear.map((x) => `${usd(x.bal)} on ${x.n}${x.rate ? ` at ${x.rate}%` : ""}`).join(", ")}. ${O.dear.some((x) => x.card && !x.rate) ? "Cards usually charge over 20%. " : ""}Pay this off before investing.`],
    cushion: [`Emergency fund (${months})`, `You have ${usd(O.cash)}. ${cap(months)} of essentials is ${usd(O.want)}.`, O.want ? `${usd(left)} to go. You have ${usd(O.cash)} of ${usd(O.want)}.${soon()}` : "Needs a full month of spending to calculate."],
    later: ["Retirement", "", "Add to your 401k or an IRA, up to the yearly limit."],
    rest: ["Everything else", "", "A regular brokerage account, or another savings goal."],
  };
  const here = O.steps[O.at]?.k, p = el`<div class="next"><h3>Savings order</h3><p class="lede">General guidance, not advice.</p><ol class="stones">${O.steps.map((x, i) => html`<li class="${x.done ? "done" : i === O.at ? "here" : ""}"><button type="button" aria-expanded="${(open ?? here) === x.k}" data-k="next-${x.k}" ${i === O.at ? html`aria-current="step"` : ""}><i></i><span>${S[x.k][0]}</span></button><div class="more"><div><p>${x.done ? S[x.k][1] : S[x.k][2]}</p><div class="two" data-s="${x.k}"></div></div></div></li>`)}</ol></div>`;
  const b = all(p, "button[aria-expanded]");
  b.forEach((q, i) => q.addEventListener("click", () => {
    const o = q.getAttribute("aria-expanded") !== "true";
    open = o ? O.steps[i].k : "";
    b.forEach((e) => e.setAttribute("aria-expanded", e === q && o));
  }));
  const set = (a) => () => { open = null; c.do({ type: "setting", ...a }); }, at = (k) => p.querySelector(`[data-s="${k}"]`);
  const answers = [["all", "Yes, I get all of it"], ["some", "Yes, but not all of it"], ["none", "No match"]].filter(([k]) => k !== O.match).map(([k, t]) => { const q = el`<button type="button" class="quiet">${t}</button>`; q.addEventListener("click", set({ match: k })); return q; });
  at("match")?.append(...answers);
  if (O.clears || O.dear.some((x) => x.card)) {
    const q = el`<button type="button" class="quiet">${O.clears ? "I carry a card balance" : "I pay the card off every month"}</button>`;
    q.addEventListener("click", set({ clears: !O.clears }));
    at("dear").append(q);
  }
  const m = el`<label class="days">Save <select data-k="put-by" aria-label="Months to save">${[...new Set([1, 2, 3, 6, 9, 12, O.months])].sort((x, y) => x - y).map((n) => html`<option value="${n}" ${n === O.months ? html`selected` : ""}>${some(n, "month")}</option>`)}</select></label>`;
  m.querySelector("select").addEventListener("change", (e) => c.do({ type: "setting", months: e.target.value }));
  at("cushion").append(m);
  /* somebody whose job doesn't match can say it does later on */
  if (O.match === "none") {
    const q = el`<p class="note">Your employer doesn't match 401k contributions. <button type="button" class="quiet">It does now</button></p>`;
    q.lastElementChild.addEventListener("click", set({ match: "" }));
    p.append(q);
  }
  return p;
}
