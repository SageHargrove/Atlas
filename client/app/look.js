/* What the job search goes looking for. The same form on the Openings page and in
   Settings, so there is one answer to where you change it. */
import { el, html, all, press, pressed, some } from "./parts.js";

const chips = (name, l, on) => html`<div class="picks" role="group" aria-label="${name}">${l.map(([k, t]) => html`<button type="button" aria-pressed="${on.has(k)}" data-f="${k}">${t}</button>`)}</div>`;
export function lookForm(c, L, { close, saved } = {}) {
  const kinds = new Set(L.on), only = new Set(L.only), theirs = new Set(L.partner.kinds), P = L.partner;
  const where = () => (only.size ? some(only.size, "city", "cities") + " and remote" : "Anywhere");
  const f = el`<form class="form look"><div class="field wide"><label>Job types</label>${chips("Job types", L.all, kinds)}</div>
    <div class="field wide"><label for="never">Exclude titles with</label><input id="never" value="${L.never}" placeholder="sales, manager, night shift" maxlength="300"></div>
    <details class="field wide"><summary>Cities <b></b></summary><p class="note">Leave empty for everywhere.</p>${chips("Cities", [...L.cities].sort().map((x) => [x, x]), only)}</details>
    <label class="flip"><input type="checkbox" id="two" ${P.on ? html`checked` : ""}><span>Search for two people</span></label>
    <div class="field wide them"><p class="note">Shows cities with jobs for both of you.</p><label for="who-else">Name</label><input id="who-else" value="${P.name}" placeholder="your partner" maxlength="24"><label>Their job types</label>${chips("Their job types", L.all, theirs)}</div>
    <div class="two"><button class="go" type="submit">Save</button>${close ? html`<button class="quiet shut" type="button">Close</button>` : ""}</div></form>`;
  const g = all(f, ".picks"), city = f.querySelector("summary b"), two = f.querySelector("#two"), them = f.querySelector(".them");
  [kinds, only, theirs].forEach((s, i) => all(g[i], "[data-f]").forEach((q) => q.addEventListener("click", () => { const v = !pressed(q); press(q, v); v ? s.add(q.dataset.f) : s.delete(q.dataset.f); city.textContent = where(); })));
  city.textContent = where();
  const show = () => (them.hidden = !two.checked);
  two.addEventListener("change", show);
  show();
  f.querySelector(".shut")?.addEventListener("click", close);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (await c.do({ type: "lookFor", on: [...kinds], never: f.querySelector("#never").value, cities: [...only], partner: { on: two.checked, name: f.querySelector("#who-else").value, kinds: [...theirs] } })) saved?.();
  });
  return f;
}
