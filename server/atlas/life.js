/* The parts of a week no other list has: trips, birthdays, habits, chores, a
   backlog. They are shown in Calendar, and homes and the car in Finances. All of
   it lives in d.life, which the old screen carries along without looking inside. */
import { birthdaysView } from "./birthdays.js";
import { carView } from "./car.js";
import { addDays, daysBetween, isDay, num } from "./days.js";
import { homesView } from "./homes.js";
import { pastView } from "./past.js";

export const SHELVES = ["Read", "Play", "Watch"];

/* How many days in a row. Today does not break it until today is over. */
export function streak(days, today) {
  let on = days[today] ? today : addDays(today, -1), k = 0;
  while (days[on]) { k++; on = addDays(on, -1); }
  return k;
}
export function lifeView(d, today) {
  const L = d.life || {};
  const trips = (L.trips || []).filter((t) => isDay(t.on) && t.on >= addDays(today, -1)).sort((a, b) => a.on.localeCompare(b.on));
  return {
    trips: trips.map((t) => ({ id: t.id, n: t.n, on: t.on, in: daysBetween(today, t.on), todo: (t.todo || []).map((x) => ({ id: x.id, t: x.t, done: !!x.done })) })),
    nights: (L.nights || []).map((x) => ({ id: x.id, t: x.t })),
    habits: (L.habits || []).map((h) => ({ id: h.id, n: h.n, run: streak(h.days || {}, today), days: Array.from({ length: 28 }, (_, i) => ((h.days || {})[addDays(today, i - 27)] ? 1 : 0)) })),
    shelf: Object.fromEntries(SHELVES.map((k) => [k, (L.shelf || []).filter((x) => x.k === k && !x.done).map((x) => ({ id: x.id, t: x.t }))])),
    finished: (L.shelf || []).filter((x) => x.done).length,
    upkeep: (L.upkeep || []).map((u) => { const every = Math.max(1, Math.min(3650, num(u.every) || 90)), next = addDays(isDay(u.last) ? u.last : today, every); return { id: u.id, n: u.n, every, last: u.last || null, next, in: daysBetween(today, next) }; }).sort((a, b) => a.in - b.in),
    birthdays: birthdaysView(d, today), homes: homesView(d), car: carView(d), past: pastView(d, today),
  };
}
