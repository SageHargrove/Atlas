/* What a job offer is held up against: what you spend now, what it costs to
   live where you are, the offer you already have, and what you are saving for.
   The browser does the last step, so the answer moves while you type. */
import { cityMatch, offerValue } from "../../client/rules/careerData.js";
import { median } from "../../client/rules/offerMath.js";
import { month, num } from "./days.js";
import { savingView } from "./saving.js";

export function offerView(d, S, today) {
  const by = {};
  for (const t of d.txns || []) if (t.kind === "out" && t.date && month(t.date) < month(today)) by[month(t.date)] = (by[month(t.date)] || 0) + Math.abs(num(t.amount));
  const f = S.floorOffer, col = f ? (f.remote ? S.remoteCol || 90 : cityMatch(f.city, S.cities)?.col || 100) : 100, v = f ? offerValue({ ...f, col }) : null;
  return { spend: Math.round(median(Object.values(by))), lands: num(d.settings?.incomeMonthly), home: S.homeCol || 100, remote: S.remoteCol || 90, cities: (S.cities || []).map((c) => ({ n: c.name, col: c.col || 100 })).sort((a, b) => a.n.localeCompare(b.n)),
    floor: v ? { co: f.company || "What you have", base: v.base, bonus: num(f.bonusPct), city: f.city || "", remote: !!f.remote, col, worth: v.adjusted } : null,
    goals: savingView(d, today).rows.filter((g) => g.left > 0).map((g) => ({ n: g.n, left: g.left, monthly: g.monthly })) };
}
