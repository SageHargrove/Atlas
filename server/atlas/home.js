/* The one sentence on the way in: the next thing you have on, and what is
   yours to spend. The hour of the day is the browser's to know. */
import { addDays } from "./days.js";
import { plans } from "./calendar.js";
import { monthView } from "./money.js";

export function homeView(d, today, m = monthView(d, today)) {
  const next = plans(d, today, addDays(today, 30), today).find((e) => e.k !== "money" && !e.done) || null;
  return { next, safe: m.any ? m.safe : null };
}
