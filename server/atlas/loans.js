/* What is owed, what it costs, and when it is gone. */
import { payoff, scheduledPayment, standing } from "../../client/rules/loanMath.js";
import { cents, isDay, month, nextMonth, num } from "./days.js";

export const DEBT = ["Credit card", "Auto loan", "Student loan", "Mortgage", "Personal loan", "Other debt"];

/* A loan typed in by hand runs on its own terms, so nobody has to come back and
   correct the balance every month. What a bank reports always wins, and so does a
   balance somebody read off their statement: the loan runs on from that one. */
export function terms(a, today) {
  if (a.tellerId || !DEBT.includes(a.type) || a.type === "Credit card" || !isDay(a.startDate)) return null;
  if (isDay(a.balanceOn) && a.balanceOn >= a.startDate) {
    const pay = num(a.minPay) || scheduledPayment(num(a.principal), num(a.rate), num(a.termMonths));
    return pay > 0 ? standing({ principal: num(a.balance), rate: num(a.rate), months: 600, start: a.balanceOn, pay }, today) : null;
  }
  return standing({ principal: a.principal, rate: num(a.rate), months: a.termMonths, start: a.startDate, pay: a.minPay }, today);
}
export function owing(a, today) {
  const t = today ? terms(a, today) : null;
  return cents(t ? t.bal : Math.abs(num(a.balance)));
}

export function loansView(d, today) {
  const rows = (d.accounts || []).filter((a) => DEBT.includes(a.type)).map((a) => {
    const t = terms(a, today), bal = owing(a, today), rate = num(a.rate), pay = cents(t ? t.pay : num(a.minPay));
    const p = pay > 0 && bal > 0 ? payoff(bal, rate, pay) : null, ends = !!p && !p.impossible;
    return { id: a.id, n: String(a.name || a.type).slice(0, 60), t: a.type, bal, rate, pay, hand: !a.tellerId, from: num(a.principal) || 0, start: a.startDate || "", term: num(a.termMonths) || 0,
      /* a card with no rate on it is a card that gets paid off, not a loan somebody forgot to fill in */
      ask: a.type !== "Credit card" && !(pay > 0), ends, months: ends ? p.months : null, interest: ends ? cents(p.interest) : null, last: ends ? nextMonth(month(today), p.months) : null };
  }).filter((r) => r.bal > 0);
  return rows.sort((a, b) => b.rate - a.rate || b.bal - a.bal);
}
