/* What you hold. Prices move by the minute and come from outside, so they are
   the browser's to ask for; this only says what there is. */
import { cents, num } from "./days.js";

export function investView(d) {
  const I = d.invest || {}, rows = (I.holdings || []).filter((h) => h.symbol && num(h.shares) > 0);
  return { rows: rows.map((h) => ({ id: h.id, s: String(h.symbol).toUpperCase().slice(0, 12), n: num(h.shares), cost: cents(h.cost), bank: h.src === "simplefin" })), watch: (I.watch || []).map((s) => String(s).toUpperCase().slice(0, 12)) };
}
