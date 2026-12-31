/* Places to live, priced by what they really cost a month: rent, utilities, and
   the drive to where you work. Rent alone is how people save $150 a month and
   spend $220 of it on gas. */
import { affordability, rank } from "../../client/rules/housingMath.js";
import { median } from "../../client/rules/offerMath.js";
import { num, sum } from "./days.js";

const url = (s) => (/^https?:\/\//i.test(s || "") ? s : "");
/* what a month of rent has been, to compare against */
function rentNow(d) {
  const c = (d.cats || []).find((x) => /rent|mortgage/i.test(x.name));
  if (!c) return 0;
  const by = {};
  for (const t of d.txns || []) if (t.kind === "out" && t.catId === c.id) (by[String(t.date).slice(0, 7)] ||= []).push(t);
  return Math.round(median(Object.values(by).map((l) => sum(l, (t) => t.amount))));
}
export function homesView(d) {
  const H = d.housing || {}, works = H.works || [], lands = num(d.settings?.incomeMonthly), days = H.daysPerWeek == null ? 5 : num(H.daysPerWeek);
  const rows = rank(H.options || [], works, lands, { daysPerWeek: days }).map((o) => {
    const t = o._t, m = t.commuteDetail.minutes;
    return { id: o.id, n: String(o.name || "Somewhere").slice(0, 80), where: String(o.label || o.address || "").slice(0, 160), type: o.type || "", beds: o.beds || "", baths: o.baths || "", sqft: o.sqft || "", rent: Math.round(t.rent), util: Math.round(t.utilities), drive: t.commute, total: Math.round(t.total), pct: affordability(t.total, lands).pct,
      hard: o.difficulty === "hard", from: o.available || "", url: url(o.link), notes: String(o.notes || "").slice(0, 400), deposit: num(o.deposit), hours: !Number.isFinite(m) ? null : Math.round(m / 60),
      legs: works.map((w) => { const l = t.commuteDetail.legs.find((x) => x.workId === w.id); return { n: w.name, mi: l?.miles ?? null, min: l?.minutes ?? null }; }), at: Number.isFinite(o.lat) ? [o.lat, o.lon] : null };
  });
  return { rows, works: works.map((w) => ({ id: w.id, n: String(w.name || "Work").slice(0, 60), where: String(w.label || w.address || "").slice(0, 160), at: Number.isFinite(w.lat) ? [w.lat, w.lon] : null })), days, now: rentNow(d), lands };
}
