/* Somewhere to live, by what it really costs. Every place is a bar of three
   pieces: the rent, the bills, and the drive. The longest rent isn't always the
   longest bar. */
import { el, html, all, top, adder, and, cap, link, some, tidy, tidyButton, usd } from "../parts.js";
import { locate, route } from "../store.js";

let openHome = null, lost = "";
export function homes(c) {
  const V = c.v().life.homes, R = V.rows, T = tidy("homes"), most = Math.max(1, V.now, ...R.map((r) => r.total)), a = R[0], cheap = R.length > 1 && [...R].sort((x, y) => x.rent - y.rent)[0];
  const say = !R.length ? "Compare places with bills and commute included." : R.length === 1 ? `${a.n}, with bills and commute.` : cheap.id !== a.id ? `${a.n} is cheapest overall. ${cheap.n} has lower rent but costs more with bills and commute.` : `${a.n} is cheapest overall.`;
  const p = el`<div>${top("Places to live", R.length ? html`${usd(a.total)}` : "", say)}${R.length ? html`<ul class="key"><li class="k0">Rent</li><li class="k1">Bills</li>${V.works.length ? html`<li class="k2">Commute</li>` : ""}</ul>` : ""}
    <ul class="bars homes">${R.map((r) => {
      const min = r.legs.filter((l) => l.min != null), near = r.legs.filter((l) => l.mi != null), w = (v) => (v / most) * 100;
      return html`<li><button type="button" aria-expanded="${openHome === r.id}" data-id="${r.id}" data-k="home-${r.id}"><span>${r.n}<small>${[r.pct ? `${r.pct}% of your pay` : "", min.length ? `${min.length === 1 ? min[0].min : Math.round(min.reduce((s, l) => s + l.min, 0) / min.length)} min to work` : ""].filter(Boolean).join(", ")}</small></span><b>${usd(r.total)}<small>a month</small></b><i class="track pieces"><u style="--w:${w(r.rent)}%"></u><u class="k1" style="--w:${w(r.util)}%"></u><u class="k2" style="--w:${w(r.drive)}%"></u></i></button>
      <div class="more"><div><p>${[`${usd(r.rent)} rent`, r.util ? `${usd(r.util)} in bills` : "", r.drive ? `${usd(r.drive)} of driving` : ""].filter(Boolean).join(" + ")}${V.now ? `. Your rent now is ${usd(V.now)}` : ""}.</p>${near.length ? html`<p>${cap(and(near.map((l) => `${l.mi} miles to ${l.n}`)))}${r.hours ? `, about ${some(r.hours, "hour")} in the car a month` : ""}.</p>` : V.works.length ? html`<p>Couldn't calculate the commute.</p>` : ""}${r.notes ? html`<p>${r.notes}</p>` : ""}${r.hard ? html`<p>High demand</p>` : ""}<p class="two">${link(r.url, "See the listing")}${link("https://www.openstreetmap.org/search?query=" + encodeURIComponent(r.where), "Map")}</p></div></div>${T ? html`<button type="button" class="quiet drop" data-id="${r.id}" aria-label="Remove ${r.n}">Remove</button>` : ""}</li>`;
    })}</ul>${V.works.length ? html`<p class="lede drives">You drive to ${and(V.works.map((w) => w.n))}, <select data-k="days" aria-label="Days a week">${[0, 1, 2, 3, 4, 5, 6, 7].map((n) => html`<option value="${n}" ${n === V.days ? html`selected` : ""}>${some(n, "day")} a week</option>`)}</select></p>` : ""}${T && V.works.length ? html`<ul class="kept">${V.works.map((w) => html`<li><span>${w.n}<small>${w.where}</small></span><button type="button" class="quiet undrive" data-id="${w.id}">Remove</button></li>`)}</ul>` : ""}<div class="tools"></div>${R.length && V.works.length ? html`<p class="note">Commute is estimated at 70 cents a mile.</p>` : ""}</div>`;
  const b = all(p, "button[aria-expanded]");
  b.forEach((q) => q.addEventListener("click", () => { const o = q.getAttribute("aria-expanded") !== "true"; openHome = o ? q.dataset.id : null; b.forEach((e) => e.setAttribute("aria-expanded", e === q && o)); }));
  all(p, ".drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropPlace", id: q.dataset.id })));
  all(p, ".undrive").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropWork", id: q.dataset.id })));
  p.querySelector("select[data-k=days]")?.addEventListener("change", (e) => c.do({ type: "workDays", days: e.target.value }));
  /* the map lookup happens here, on the way in, because what is kept has to be complete */
  const go = async (from, to) => { try { return await route(from, to); } catch { return { km: null, minutes: null, driving: false }; } };
  p.querySelector(".tools").append(
    adder(c, { id: "home", say: R.length ? "Add another place" : "Add a place", fields: [{ k: "where", say: "Address", hint: "12 Elm St, Denver, CO", need: 1, max: 200, wide: 1 }, { k: "rent", say: "Rent", hint: "$950", mode: "decimal", need: 1 }, { k: "util", say: "Monthly bills", hint: "$140", mode: "decimal" }, { k: "n", say: "Name", hint: "Elm St house", max: 60 }, { k: "url", say: "Link to the listing", hint: "https://", max: 500 }, { k: "notes", say: "Notes", hint: "Pets okay, parking behind", max: 400, wide: 1 }, { k: "hard", say: "High demand", type: "check" }],
      async make(v, say) {
        if (!V.works.length) return { type: "addPlace", ...v };
        say("Looking up the address");
        let at = null;
        /* a brand new building may not be on the map at all, so asking twice keeps it anyway */
        try { at = await locate(v.where); } catch (e) {
          if (/address/.test(e.message) && lost !== v.where) { lost = v.where; throw new Error("Couldn't find that address. Add the city and state, or press again to save without a commute."); }
        }
        const legs = at ? await Promise.all(V.works.filter((w) => w.at).map(async (w) => ({ workId: w.id, ...(await go([at.lat, at.lon], w.at)) }))) : [];
        return { type: "addPlace", ...v, ...(at ? { lat: at.lat, lon: at.lon, label: at.label } : {}), legs };
      } }),
    adder(c, { id: "work", say: V.works.length ? "Add another commute" : "Add your work address", go: "Add", fields: [{ k: "n", say: "Name", hint: "Office", need: 1, max: 60 }, { k: "where", say: "Address", hint: "1 Main St, Kansas City, MO", need: 1, max: 200, wide: 1 }],
      async make(v, say) {
        say("Looking up the address");
        const at = await locate(v.where), legs = {};
        for (const r of R) if (r.at) legs[r.id] = await go(r.at, [at.lat, at.lon]);
        return { type: "addWork", ...v, lat: at.lat, lon: at.lon, label: at.label, legs };
      } }),
    tidyButton(c, "homes", R.length + V.works.length > 0));
  return p;
}
