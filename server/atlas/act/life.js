/* Life and the calendar: days, trips, habits, the pile, the house and the car. */
import { SELLERS } from "../../../client/rules/carMath.js";
import { MD } from "../birthdays.js";
import { BUDGET } from "../car.js";
import { rule } from "../../../client/rules/repeat.js";
import { addDays, daysBetween, isDay, num } from "../days.js";
import { SHELVES } from "../life.js";
import { between, day, drop, find, id, link, list, money, no, obj, optional, room, text } from "./tools.js";

const life = (d) => obj(d, "life");
const housing = (d) => { const h = obj(d, "housing"); list(h, "works"); list(h, "options"); return h; };
const cars = (d) => { const c = obj(d, "cars"); list(c, "options"); obj(c, "current"); return c; };
/* Where something is, and how far that is from somewhere else, was looked up on
   the way in. Anything that isn't a real place on earth is left out. */
const place = (a) => { const lat = Number(a.lat), lon = Number(a.lon); return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? { lat, lon } : {}; };
const leg = (l) => ({ workId: String(l?.workId ?? "").slice(0, 40), km: Number.isFinite(l?.km) ? between(l.km, 0, 2e4) : null, minutes: Number.isFinite(l?.minutes) ? Math.round(between(l.minutes, 0, 1e4)) : null, driving: !!l?.driving });
const year = (v) => { const y = Math.round(num(v)); return y >= 1950 && y <= 2100 ? String(y) : no("Enter a valid year."); };

/* 1990-03-14, or 03-14 when nobody remembers the year */
const born = (a) => { const s = String(a.on || "").trim(); if (MD.test(s)) return { md: s }; const on = day(s), y = Number(on.slice(0, 4)); return { md: on.slice(5), ...(a.noYear || y < 1900 ? {} : { year: y }) }; };

const event = (a) => { const on = day(a.on), r = rule(a, on); return { date: on, time: /^\d{2}:\d{2}$/.test(a.at || "") ? a.at : "", title: text(a.t, 140, "what it is"), ...(a.due ? { due: true } : {}), ...(r ? { repeat: r } : {}) }; };

export default {
  /* ---------- calendar ---------- */
  addEvent(d, a) { room(list(d, "events"), 3000).push({ id: id(), ...event(a) }); },
  event(d, a) {
    const e = find(list(d, "events"), a.id), x = event(a), skip = e.repeat?.skip;
    delete e.due; delete e.repeat;
    /* the days you took out stay out while it is still the same kind of thing */
    if (x.repeat && skip) x.repeat.skip = skip;
    Object.assign(e, x);
  },
  /* one day of it, that day and everything after, or all of it */
  dropEvent(d, a) {
    const e = find(list(d, "events"), a.id);
    if (!e.repeat || !isDay(a.on) || (a.how === "rest" && a.on <= e.date)) return drop(d, "events", a.id);
    if (a.how === "rest") e.repeat.until = addDays(a.on, -1); else list(e.repeat, "skip").push(a.on);
  },
  /* A whole class at once, out of its syllabus: when it meets, and what is due.
     Doing it again with a newer syllabus replaces what is still ahead, so a
     changed date doesn't leave the old one behind. What went by stays. */
  course(d, a, today) {
    const n = text(a.n, 40, "the class name"), rows = (Array.isArray(a.l) ? a.l : []).slice(0, 150).map((x) => ({ id: id(), ...event({ ...x, t: String(x?.t || "").slice(0, 140) }), course: n }));
    if (!rows.length) no("Pick at least one thing to add.");
    const had = list(d, "events").filter((e) => e?.course === n && (e.repeat || e.date >= today)), skips = Array.isArray(a.skip) ? a.skip.filter(isDay).slice(0, 200) : [];
    for (const e of rows) if (e.repeat && skips.length) e.repeat.skip = skips;
    d.events = d.events.filter((e) => !had.includes(e));
    for (const e of rows) room(d.events, 3000).push(e);
    return `${had.length ? "Updated" : "Added"} ${n}`;
  },
  dropCourse(d, a) { const l = list(d, "events"); if (!l.some((e) => e?.course === a.n)) no("That class is already gone.", 404); d.events = l.filter((e) => e?.course !== a.n); },
  /* a calendar file, already read by the page. The same file twice changes nothing */
  events(d, a, today) {
    const l = list(d, "events"), had = new Set(l.map((e) => String(e?.id))), old = addDays(today, -60); let n = 0, same = 0;
    for (const x of (Array.isArray(a.l) ? a.l : []).slice(0, 2000)) {
      if (!x || !/^ics-[\w-]{1,80}$/.test(x.id || "") || !isDay(x.date) || !String(x.title || "").trim()) continue;
      if (had.has(x.id)) { same++; continue; }
      const e = { id: x.id, ...event({ on: x.date, at: x.time, t: x.title, ...(x.repeat || {}) }) };
      if (e.repeat && Array.isArray(x.repeat.skip)) e.repeat.skip = x.repeat.skip.filter(isDay).slice(0, 400);
      if ((e.repeat ? e.repeat.until || "9" : e.date) < old) continue;
      room(l, 3000).push(e); had.add(x.id); n++;
    }
    if (!n && !same) no("No upcoming events in that file.");
    return n ? `${n} added` + (same ? `, ${same} already here` : "") : "Those are all here already";
  },

  /* ---------- life ---------- */
  addTrip(d, a) { room(list(life(d), "trips"), 60).push({ id: id(), n: text(a.n, 80, "where you are going"), on: day(a.on), todo: [] }); },
  dropTrip(d, a) { drop(life(d), "trips", a.id); },
  addTodo(d, a) { room(list(find(list(life(d), "trips"), a.trip), "todo"), 60).push({ id: id(), t: text(a.t, 120, "what is left to do"), done: false }); },
  todo(d, a) { find(list(find(list(life(d), "trips"), a.trip), "todo"), a.id).done = !!a.done; },
  dropTodo(d, a) { drop(find(list(life(d), "trips"), a.trip), "todo", a.id); },
  /* the day may come with a year in it or without one */
  addBirthday(d, a) { room(list(life(d), "birthdays"), 200).push({ id: id(), ...born(a), n: text(a.n, 60, "a name"), gift: optional(a.gift, 120), v: between(a.v, 0, 1e5) }); },
  birthday(d, a, today) {
    const b = find(list(life(d), "birthdays"), a.id);
    if (a.n !== undefined) b.n = text(a.n, 60, "a name");
    if (a.on !== undefined) { delete b.year; Object.assign(b, born(a)); }
    if (a.gift !== undefined) b.gift = optional(a.gift, 120);
    if (a.v !== undefined) b.v = between(a.v, 0, 1e5);
    /* sorted out for the next one, whichever year that is in */
    if (a.got !== undefined) { const y = Number(today.slice(0, 4)); if (a.got) b.got = b.md >= today.slice(5) ? y : y + 1; else delete b.got; }
  },
  dropBirthday(d, a) { drop(life(d), "birthdays", a.id); },
  addNight(d, a) { room(list(life(d), "nights"), 200).push({ id: id(), t: text(a.t, 120, "the idea") }); },
  dropNight(d, a) { drop(life(d), "nights", a.id); },
  addHabit(d, a) { room(list(life(d), "habits"), 12).push({ id: id(), n: text(a.n, 40, "the habit"), days: {} }); },
  habit(d, a, today) {
    const h = find(list(life(d), "habits"), a.id), days = obj(h, "days"), on = isDay(a.on) ? a.on : today;
    if (on > today) no("Pick a date that isn't in the future.");
    if (a.done) days[on] = 1; else delete days[on];
    for (const k of Object.keys(days)) if (daysBetween(k, today) > 400) delete days[k];
  },
  dropHabit(d, a) { drop(life(d), "habits", a.id); },
  addShelf(d, a, today) { if (!SHELVES.includes(a.k)) no("Which pile?"); room(list(life(d), "shelf"), 500).push({ id: id(), k: a.k, t: text(a.t, 100, "a title"), on: today }); },
  shelf(d, a, today) { const x = find(list(life(d), "shelf"), a.id); x.done = a.done ? today : ""; },
  dropShelf(d, a) { drop(life(d), "shelf", a.id); },
  addUpkeep(d, a, today) { const e = Math.round(num(a.every)); if (!(e >= 1 && e <= 3650)) no("How often, in days?"); room(list(life(d), "upkeep"), 60).push({ id: id(), n: text(a.n, 60, "what needs doing"), every: e, last: isDay(a.last) && a.last <= today ? a.last : today }); },
  upkeep(d, a, today) { find(list(life(d), "upkeep"), a.id).last = isDay(a.last) && a.last <= today ? a.last : today; },
  dropUpkeep(d, a) { drop(life(d), "upkeep", a.id); },

  /* ---------- looking back ---------- */
  addPast(d, a, today) {
    const on = day(a.on); if (on > today) no("That date is in the future. Add it to the calendar instead.");
    room(list(obj(d, "settings"), "lifeEvents"), 2000).push({ id: id(), date: on, text: text(a.t, 200, "what happened") });
  },
  dropPast(d, a) { drop(obj(d, "settings"), "lifeEvents", a.id); },

  /* ---------- somewhere to live ---------- */
  addWork(d, a) {
    const h = housing(d), w = { id: id(), name: text(a.n, 60, "who it is"), address: text(a.where, 200, "the address"), ...place(a), label: optional(a.label, 200) };
    room(h.works, 6).push(w);
    /* every place you had already needs a drive to the new one */
    const legs = a.legs && typeof a.legs === "object" ? a.legs : {};
    for (const o of h.options) o.legs = [...(o.legs || []), leg({ ...legs[o.id], workId: w.id })];
  },
  dropWork(d, a) { const h = housing(d); drop(h, "works", a.id); for (const o of h.options) o.legs = (o.legs || []).filter((l) => l.workId !== a.id); },
  workDays(d, a) { housing(d).daysPerWeek = Math.round(between(a.days, 0, 7)); },
  addPlace(d, a, today) {
    const h = housing(d), where = text(a.where, 200, "the address"), known = new Set(h.works.map((w) => w.id));
    room(h.options, 60).push({ id: id(), name: optional(a.n, 60) || where.split(",")[0], address: where, type: optional(a.t, 30) || "Apartment", rent: money(a.rent, 1e5), utilities: between(a.util, 0, 1e4), beds: optional(a.beds, 4), baths: optional(a.baths, 4), sqft: "", deposit: "", difficulty: a.hard ? "hard" : "normal", available: "", link: link(a.url), notes: optional(a.notes, 400),
      ...place(a), label: optional(a.label, 200), legs: (Array.isArray(a.legs) ? a.legs : []).slice(0, 6).map(leg).filter((l) => known.has(l.workId)), added: today });
  },
  dropPlace(d, a) { drop(housing(d), "options", a.id); },

  /* ---------- the car ---------- */
  car(d, a) {
    const c = cars(d).current;
    if (a.year !== undefined) c.year = year(a.year);
    if (a.make !== undefined) c.make = optional(a.make, 30);
    if (a.model !== undefined) c.model = optional(a.model, 30);
    if (a.miles !== undefined) c.mileage = Math.round(between(a.miles, 0, 1e6));
    if (a.perYear !== undefined) c.milesPerYear = Math.round(between(a.perYear, 1000, 1e5));
  },
  carBudget(d, a) {
    const c = cars(d), b = (c.budget = { ...BUDGET, ...(c.budget || {}), mode: a.price !== undefined ? "price" : "monthly" });
    if (a.price !== undefined) b.maxPrice = money(a.price, 1e6);
    for (const [k, to, lo, hi] of [["monthly", "monthly", 0, 1e4], ["apr", "aprPct", 0, 40], ["months", "months", 6, 120], ["down", "down", 0, 1e6]]) if (a[k] !== undefined) b[to] = between(a[k], lo, hi);
  },
  addCar(d, a, today) {
    room(cars(d).options, 60).push({ id: id(), year: year(a.year), make: text(a.make, 30, "the make"), model: optional(a.model, 30), trim: "", mileage: Math.round(between(a.miles, 0, 1e6)), price: money(a.v, 1e6), seller: SELLERS.some(([k]) => k === a.seller) ? a.seller : "independent", location: optional(a.where, 60), link: link(a.url), notes: optional(a.notes, 400), added: today });
  },
  dropCar(d, a) { drop(cars(d), "options", a.id); },
};
