/* Birthdays: whose, which day, what to get them and for how much. Kept as a month
   and a day, with the year only if you know it. "got" is the year the gift was
   last sorted out, so next year it is waiting again without anybody resetting it. */
import { addDays, cents, daysBetween, num } from "./days.js";

const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/* the 29th of February is on the 28th when there isn't one */
const inYear = (md, y) => y + "-" + (md === "02-29" && !leap(y) ? "02-28" : md);
export const MD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const good = (d) => (d.life?.birthdays || []).filter((b) => MD.test(b.md) && b.n);

/* every one between two days, for the calendar */
export function birthdays(d, from, to) {
  const out = [];
  for (const b of good(d)) for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) { const on = inYear(b.md, y); if (on >= from && on <= to) out.push({ id: b.id, n: b.n, on }); }
  return out;
}
export function birthdaysView(d, today) {
  const y = Number(today.slice(0, 4));
  const rows = good(d).map((b) => {
    const on = [inYear(b.md, y), inYear(b.md, y + 1)].find((x) => x >= today), at = Number(on.slice(0, 4)), born = num(b.year);
    return { id: b.id, n: b.n, on, md: b.md, year: born || "", in: daysBetween(today, on), turns: born && at > born ? at - born : 0, gift: b.gift || "", v: cents(b.v), got: num(b.got) >= at };
  }).sort((a, b) => a.on.localeCompare(b.on) || a.n.localeCompare(b.n));
  /* what the next couple of months of gifts still come to */
  return { rows, soon: cents(rows.filter((r) => !r.got && r.on <= addDays(today, 60)).reduce((s, r) => s + r.v, 0)) };
}
