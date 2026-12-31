/* Things that happen more than once: a class on Mondays and Wednesdays, a club
   meeting every other week, a birthday. Kept as one event with a rule, never as
   forty copies, so changing it changes all of it. Pure, and every day in here is
   a plain "2027-01-05": there are no hours to get wrong. */
const DAY = 86400000, isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !Number.isNaN(Date.parse(s));
const day = (t) => new Date(t).toISOString().slice(0, 10), dow = (s) => new Date(s).getUTCDay(), week = (s) => Math.floor((Date.parse(s) / DAY + 4) / 7);
const inMonth = (y, m, d) => day(Date.UTC(y, m, Math.min(d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())));

/* the rule as it is kept, or null for something that happens once */
export function rule({ unit, n = 1, days = [], until = "" } = {}, start) {
  if (!["week", "month", "year"].includes(unit)) return null;
  const on = [...new Set((Array.isArray(days) ? days : []).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort();
  return { unit, n: Math.max(1, Math.min(12, Math.round(Number(n)) || 1)), ...(unit === "week" ? { days: on.length ? on : [dow(start)] } : {}), ...(isDay(until) ? { until } : {}) };
}

/* the days it falls on between two days, both counted */
export function dates(e, from, to) {
  const r = e.repeat, start = String(e.date || "").slice(0, 10);
  if (!isDay(start)) return [];
  if (!r?.unit) return start >= from && start <= to ? [start] : [];
  const end = isDay(r.until) && r.until < to ? r.until : to, skip = new Set(r.skip || []), n = Math.max(1, Number(r.n) || 1), out = [];
  if (r.unit === "week") {
    const days = r.days?.length ? r.days : [dow(start)], w0 = week(start);
    for (let t = Date.parse(start > from ? start : from); t <= Date.parse(end); t += DAY) { const s = day(t); if (days.includes(dow(s)) && (week(s) - w0) % n === 0) out.push(s); }
  } else {
    /* the 31st of a short month is its last day */
    const [y, m, d] = start.split("-").map(Number), step = r.unit === "year" ? 12 * n : n, first = Math.max(0, Math.floor(((+from.slice(0, 4) - y) * 12 + +from.slice(5, 7) - m) / step) - 1);
    for (let i = first; i < first + 1300; i++) { const s = inMonth(y, m - 1 + i * step, d); if (s > end) break; if (s >= from && s >= start) out.push(s); }
  }
  return out.filter((s) => !skip.has(s));
}

/* ---------- the way calendars write it to each other ---------- */
const CODE = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"], UNIT = { WEEKLY: "week", MONTHLY: "month", YEARLY: "year" };
export function toRule(r) {
  return ["FREQ=" + Object.keys(UNIT).find((k) => UNIT[k] === r.unit), r.n > 1 ? "INTERVAL=" + r.n : "", r.days?.length ? "BYDAY=" + r.days.map((x) => CODE[x]).join(",") : "", r.until ? "UNTIL=" + r.until.replace(/-/g, "") + "T235959" : ""].filter(Boolean).join(";");
}
/* null when it is a kind this doesn't do, like the second Tuesday */
export function fromRule(text, start, toDay = (s) => s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8)) {
  const p = Object.fromEntries(String(text).split(";").map((x) => x.split("=")));
  const daily = p.FREQ === "DAILY" && (p.INTERVAL || "1") === "1", unit = daily ? "week" : UNIT[p.FREQ], by = p.BYDAY ? p.BYDAY.split(",") : daily ? CODE : [];
  if (!unit || by.some((x) => !CODE.includes(x)) || (unit !== "week" && by.length) || p.BYSETPOS || (p.BYMONTHDAY && +p.BYMONTHDAY !== +start.slice(8))) return null;
  const r = rule({ unit, n: p.INTERVAL, days: by.map((x) => CODE.indexOf(x)), until: p.UNTIL ? toDay(p.UNTIL) : "" }, start);
  if (+p.COUNT > 0) { const l = dates({ date: start, repeat: r }, start, day(Date.parse(start) + 3700 * DAY)); r.until = l[Math.min(+p.COUNT, l.length) - 1]; }
  return r;
}
