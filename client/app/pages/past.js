/* So far: what happened, newest on top, the way rock is laid down. */
import { el, html, all, adder, brief, fold, tidy, tidyButton, top } from "../parts.js";
import { today } from "../store.js";

export function past(c) {
  const L = c.v().life.past, T = tidy("past"), mine = L.some((x) => x.mine), years = [...new Set(L.map((x) => x.on.slice(0, 4)))];
  const p = el`<div>${top("Timeline", "", L.length ? "" : "Exams, offers and trips show up here.")}<ol class="layers">${L.map((x, i) => html`<li data-app="${x.k === "mine" ? "" : x.k}" class="${!i || L[i - 1].on.slice(0, 4) !== x.on.slice(0, 4) ? "first" : ""}"><time>${!i || L[i - 1].on.slice(0, 4) !== x.on.slice(0, 4) ? html`<b>${x.on.slice(0, 4)}</b>` : ""}${brief(x.on)}</time><span>${x.t}</span>${T && x.mine ? html`<button type="button" class="quiet drop" data-id="${x.id}" aria-label="Remove: ${x.t}">Remove</button>` : ""}</li>`)}</ol><div class="tools"></div></div>`;
  all(p, ".drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropPast", id: q.dataset.id })));
  p.querySelector(".tools").append(fold(p.querySelector(".layers"), "past", 6, (n) => `Show all ${n}, back to ${years.at(-1)}`),
    adder(c, { id: "past", say: "Add a milestone", go: "Save", fields: [{ k: "t", say: "What happened", hint: "Ran a first race", need: 1, max: 200, wide: 1 }, { k: "on", say: "When", type: "date", v: today(), need: 1 }], make: (v) => ({ type: "addPast", ...v }) }), tidyButton(c, "past", mine));
  return p;
}
