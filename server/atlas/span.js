/* The time in what somebody typed: "coffee last month", "kroger november",
   "2026 gas". Gives the days it covers and what is left of the words. */
import { addDays, lastDay, month, nextMonth, weekday } from "./days.js";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NAMES = MONTHS.map((m) => (m === "may" ? m : m === "september" ? "sept?(?:ember)?" : m.slice(0, 3) + "(?:" + m.slice(3) + ")?"));
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function span(text, today) {
  let t = " " + String(text || "").toLowerCase().replace(/\s+/g, " ").trim() + " ", out = null;
  const y = +today.slice(0, 4), m0 = month(today), whole = (m) => ({ from: m + "-01", to: lastDay(m) });
  const take = (re, f) => {
    const x = out ? null : t.match(re);
    if (!x) return;
    out = f(x);
    if (out) t = t.replace(x[0], " ");
  };
  take(/ (?:in |from |during )?(today|yesterday)(?= )/, (x) => { const on = x[1] === "today" ? today : addDays(today, -1); return { from: on, to: on, say: x[1] }; });
  take(/ (?:in |from |during )?(this|last|past) week(?= )/, (x) => { const mon = addDays(today, -((weekday(today) + 6) % 7)); return x[1] === "this" ? { from: mon, to: today, say: "this week" } : { from: addDays(mon, -7), to: addDays(mon, -1), say: "last week" }; });
  take(/ (?:in |from |during )?(this|last|past) month(?= )/, (x) => ({ ...whole(x[1] === "this" ? m0 : nextMonth(m0, -1)), say: x[1] === "this" ? "this month" : "last month" }));
  take(/ (?:in |from |during )?(this|last|past) year(?= )/, (x) => { const k = x[1] === "this" ? y : y - 1; return { from: k + "-01-01", to: k + "-12-31", say: x[1] === "this" ? "this year" : "in " + k }; });
  take(new RegExp(" (?:in |from |during )?(" + NAMES.join("|") + ")(?: (20\\d\\d))?(?= )"), (x) => {
    /* "may i" is not a month; "in may" and "may 2026" are */
    if (x[1] === "may" && !x[2] && !/ (?:in|from|during) may/.test(x[0]) && t.trim() !== "may") return null;
    const i = NAMES.findIndex((n) => new RegExp("^(?:" + n + ")$").test(x[1])), at = (k) => k + "-" + String(i + 1).padStart(2, "0"), m = x[2] ? at(x[2]) : at(y) <= m0 ? at(y) : at(y - 1);
    return { ...whole(m), say: "in " + cap(MONTHS[i]) + (m.slice(0, 4) === String(y) ? "" : " " + m.slice(0, 4)) };
  });
  take(/ (?:in |from |during )?(20\d\d)(?= )/, (x) => (+x[1] <= y ? { from: x[1] + "-01-01", to: x[1] + "-12-31", say: "in " + x[1] } : null));
  return out && { ...out, rest: t.replace(/\s+/g, " ").trim().replace(/^(?:on|at|for|in)\s+|\s+(?:on|at|for|in)$/g, "") };
}
