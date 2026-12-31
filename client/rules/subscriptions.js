/* Finding money that leaves on autopilot. Pure, and shared by the old screen
   and the server's bills view. */

/* normalize a bank description to a merchant key: "NETFLIX.COM 0231 CA" and
   "Netflix.com 0198" should land in the same bucket */
export const normMerchant = (note) =>
  (note || "").toLowerCase().replace(/\(recurring\)/g, "").replace(/[#*\d]+/g, " ").replace(/[^a-z& ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 28);

/* find charges that repeat ~monthly with a stable amount (à la Rocket Money) */
export function detectSubscriptions(d) {
  const ignored = d.settings?.subIgnore || [];
  const tracked = new Set((d.recurring || []).map((r) => normMerchant(r.name || (d.cats || []).find((c) => c.id === r.catId)?.name || "")));
  const groups = {};
  (d.txns || []).filter((t) => t.kind === "out" && !t.recId && t.note).forEach((t) => {
    const k = normMerchant(t.note);
    if (k.length >= 3) (groups[k] = groups[k] || []).push(t);
  });
  const med = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  return Object.entries(groups).map(([key, txs]) => {
    if (txs.length < 3 || ignored.includes(key) || tracked.has(key)) return null;
    const dates = txs.map((t) => new Date(t.date).getTime()).sort((a, b) => a - b);
    const gap = med(dates.slice(1).map((v, i) => (v - dates[i]) / 864e5));
    if (gap < 25 || gap > 35) return null;                                   // monthly cadence only
    const amts = txs.map((t) => Number(t.amount) || 0);
    const amount = med(amts);
    if (Math.max(...amts) - Math.min(...amts) > Math.max(2, amount * 0.25)) return null; // stable amount only
    const byCat = {};
    txs.forEach((t) => { if (t.catId) byCat[t.catId] = (byCat[t.catId] || 0) + 1; });
    return {
      key, name: (txs[txs.length - 1].note || key).replace(/\(recurring\)/g, "").trim().slice(0, 30),
      amount: Math.round(amount * 100) / 100,
      day: Math.min(med(txs.map((t) => Number((t.date || "").slice(8, 10)) || 1)), 28),
      catId: Object.entries(byCat).sort((a, b) => b[1] - a[1])[0]?.[0] || "",
      count: txs.length,
    };
  }).filter(Boolean).sort((a, b) => b.amount - a.amount);
}
