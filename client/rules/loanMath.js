/* Loan arithmetic, kept apart from the screens so that both of them can use it
   and it can be tested.

   A loan is a closed form: principal, rate, term and start date give the
   payment and the exact balance on any day, whatever the ledger happens to
   know. */

/* The level payment that retires `principal` over `months` at `aprPct`. */
export function scheduledPayment(principal, aprPct, months) {
  const r = Number(aprPct) / 100 / 12;
  const p = Number(principal), n = Number(months);
  if (!(p > 0) || !(n > 0)) return 0;
  if (Math.abs(r) < 1e-9) return p / n;
  return (p * r) / (1 - Math.pow(1 + r, -n));
}

/* Whole months between two YYYY-MM-DD days: how many payments should have landed. */
export function monthsBetween(start, day) {
  const a = String(start || "").split("-").map(Number), b = String(day || "").split("-").map(Number);
  if (a.length !== 3 || b.length !== 3 || [...a, ...b].some((x) => !Number.isFinite(x))) return 0;
  return Math.max(0, (b[0] - a[0]) * 12 + (b[1] - a[1]) - (b[2] < a[2] ? 1 : 0));
}

/* Where a loan stands on a day, from its own terms. The payment on the statement
   is a fact, so when there is one it is used instead of one worked out from the
   term, and the term is whatever that payment implies. */
export function standing({ principal, rate, months, start, pay: stated }, day) {
  const p = Number(principal), r = Number(rate) / 100 / 12, term = Number(months), said = Number(stated) || 0;
  if (!(p > 0) || !(term > 0) || !start || !(r >= 0)) return null;
  const pay = said > 0 ? said : scheduledPayment(p, rate, term);
  const implied = said > 0 ? -Math.log(1 - (p * r) / said) / Math.log(1 + r) : term;
  const eff = Number.isFinite(implied) && implied > 0 ? implied : term, k = Math.min(eff, monthsBetween(start, day));
  let bal = p;
  for (let i = 0; i < k; i++) bal = Math.max(0, bal + bal * r - pay);
  return { pay, eff, k, bal, stated: said > 0 };
}

/* Pay it down with an extra amount and/or a lump sum; returns months and interest. */
export function payoff(balance, aprPct, payment, { extra = 0, lump = 0, cap = 720 } = {}) {
  const r = Number(aprPct) / 100 / 12;
  let bal = Number(balance) - Number(lump || 0);
  const pay = Number(payment) + Number(extra || 0);
  if (bal <= 0) return { months: 0, interest: 0 };
  if (pay <= bal * r) return { months: Infinity, interest: Infinity, impossible: true };
  let interest = 0, months = 0;
  while (bal > 0 && months < cap) {
    const i = bal * r;
    interest += i;
    bal = bal + i - pay;
    months++;
    if (bal < 0) bal = 0;
  }
  return { months, interest };
}

/* Several at once. Each gets its own payment. With something extra every month,
   that goes at the dearest one first, and the payment of a loan that is gone
   moves on to the next. Returns what is owed month by month, loan by loan. */
export function clearAll(debts, extra = 0, cap = 600) {
  const l = debts.map((x) => ({ bal: Number(x.bal) || 0, rate: Number(x.rate) || 0, pay: Number(x.pay) || 0 })), dear = [...l].sort((a, b) => b.rate - a.rate);
  const rows = [l.map((x) => x.bal)], gone = l.map(() => 0), all = l.reduce((s, x) => s + x.pay, 0) + extra;
  let interest = 0, m = 0;
  while (l.some((x) => x.bal > 0) && m < cap) {
    m++;
    let left = all;
    for (const x of l) {
      const i = (x.bal * x.rate) / 1200, p = Math.min(x.pay, x.bal + i);
      interest += i;
      x.bal += i - p;
      left -= p;
    }
    if (extra > 0) for (const x of dear) { const p = Math.min(left, x.bal); x.bal -= p; left -= p; }
    l.forEach((x, i) => { if (x.bal < 0.005) { x.bal = 0; gone[i] = gone[i] || m; } });
    rows.push(l.map((x) => x.bal));
  }
  return { months: m, interest, rows, gone, ends: l.every((x) => x.bal === 0) };
}
