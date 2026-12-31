/* The car you drive, how much of it is left, and the ones you are looking at. */
import { SELLERS, TIER_LABEL, maxPrice, rank, replacement } from "../../client/rules/carMath.js";
import { num } from "./days.js";

export const BUDGET = { mode: "monthly", maxPrice: 0, monthly: 0, aprPct: 0, months: 60, down: 0 };
const PREFS = { brands: [], models: [] };
const SOLD = Object.fromEntries(SELLERS.map(([k, n]) => [k, n]));

export function carView(d) {
  const C = d.cars || {}, b = Object.fromEntries(Object.entries({ ...BUDGET, ...(C.budget || {}) }).map(([k, v]) => [k, k === "mode" ? v : num(v)])), cap = b.mode === "monthly" ? maxPrice({ monthly: b.monthly, aprPct: b.aprPct, months: b.months, down: b.down }) : num(b.maxPrice);
  /* a car somebody listed among the things they own is a car they drive */
  const own = (d.accounts || []).find((a) => a.type === "Other asset" && /^(19|20)\d{2}\b/.test(a.name || "")), c = C.current || {};
  const year = c.year || own?.name.match(/^\d{4}/)[0] || "", model = c.model || (own ? own.name.replace(/^\d{4}\s*/, "") : ""), miles = num(c.mileage);
  const r = year && miles ? replacement({ year, mileage: miles, milesPerYear: num(c.milesPerYear) || 12000, make: c.make }) : null;
  const rows = rank(C.options || [], { ...PREFS, ...(C.prefs || {}) }, { maxPrice: cap }).map((x) => ({ id: x.id, n: [x.year, x.make, x.model, x.trim].filter(Boolean).join(" ").slice(0, 80), v: num(x.price), miles: num(x.mileage), score: x._s.total, parts: x._s.parts, solid: TIER_LABEL[x._s.tier], from: SOLD[x.seller] || SOLD.independent,
    liked: x._s.brandHit || x._s.modelHit, over: cap > 0 && num(x.price) > cap ? Math.round(num(x.price) - cap) : 0, where: x.location || "", url: /^https?:\/\//i.test(x.link || "") ? x.link : "", notes: String(x.notes || "").slice(0, 400) }));
  return { mine: { n: [year, c.make, model].filter(Boolean).join(" ").slice(0, 80), year: String(year), make: c.make || "", model: String(model).slice(0, 40), miles, perYear: num(c.milesPerYear) || 12000, life: r?.life || 0, used: r ? r.pctUsed : null, years: r ? r.yearsLeft : null, until: r ? r.targetYear : null, say: r ? r.read : "" },
    rows, cap, budget: b, sellers: SELLERS.map(([k, n, , why]) => [k, n, why]) };
}
