/* Days are plain YYYY-MM-DD strings, and "today" is always handed in. The
   server keeps UTC and the person does not, so asking the clock in here would
   turn the date over at the wrong hour. */
import { addDays, daysBetween } from "../../client/rules/agenda.js";
export { addDays, daysBetween };

const p2 = (n) => String(n).padStart(2, "0");
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
export const month = (day) => day.slice(0, 7);
export const nextMonth = (m, n = 1) => { const [y, k] = m.split("-").map(Number); return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 7); };
/* The old screen logs bills no later than the 28th, so every screen has to, or
   the calendar and the ledger disagree about the same bill. */
export const dayIn = (m, d) => m + "-" + p2(Math.max(1, Math.min(Number(d) || 1, 28)));
export const lastDay = (m) => addDays(nextMonth(m) + "-01", -1);

/* The browser says what day it is where the person is. It can only be a day off
   from ours; anything further is a wrong clock, or somebody playing. */
export function todayFor(asked, now = new Date()) {
  const here = now.toISOString().slice(0, 10);
  return isDay(asked) && Math.abs(daysBetween(here, asked)) <= 1 ? asked : here;
}
export const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const sum = (list, f = (x) => x) => list.reduce((s, x) => s + num(f(x)), 0);
export const cents = (v) => Math.round(num(v) * 100) / 100;
/* "SQ *CORNER CAFE #0442 800-555-0199" is for the bank. This is for reading. */
export const readable = (s) => {
  const raw = String(s || "").replace(/\(recurring\)/gi, "").replace(/\s+/g, " ").trim();
  let t = raw.replace(/^(?:sq|tst|sp|py|paypal|pp|ic|dd|cke|fsp)\s?\*\s*/i, "").replace(/^(?:pos|ach|debit|credit|card|checkcard|purchase|recurring|electronic|web|ppd|id)\b[\s:-]*(?=\S{3,})/i, "")
    .replace(/\s*#\s?\d+\b/g, "").replace(/\s+(?:\d{3}-?\d{3}-?\d{4}|\d{3,}|[a-z]*\d[a-z\d]{5,})$/i, "").trim();
  if (t.length < 3) t = raw;
  if (!/[a-z]/.test(t)) t = t.toLowerCase().replace(/(^|[\s/&-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  return t.slice(0, 60);
};
export const weekday = (day) => new Date(Date.parse(day)).getUTCDay();
