/* What Atlas has on the calendar, written the way phones and calendars read it.
   Titles, days and hours only: no money, no notes. Pure. */
import { toRule } from "../../client/rules/repeat.js";
import { plans } from "./calendar.js";
import { addDays } from "./days.js";
import { shape } from "./shape.js";

const word = (s) => String(s).replace(/([\\,;])/g, "\\$1").replace(/\s+/g, " ").trim();
/* a line is at most 75 bytes; the rest goes under it with a space in front */
const fold = (l) => { const out = []; let s = ""; for (const c of l) { if (Buffer.byteLength(s + c) > (out.length ? 74 : 75)) { out.push(s); s = ""; } s += c; } return [...out, s].join("\r\n "); };
const later = (t) => { const [h, m] = t.split(":").map(Number); return h >= 23 ? "2359" : String(h + 1).padStart(2, "0") + String(m).padStart(2, "0"); };

export function feed(raw, today, stamp = new Date()) {
  const d = shape(raw), now = stamp.toISOString().replace(/[-:]|\.\d+/g, ""), out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Atlas//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Atlas", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  const put = (id, on, at, t, more = []) => {
    const day = on.replace(/-/g, "");
    out.push("BEGIN:VEVENT", "UID:" + String(id).replace(/[^\w:.-]/g, "") + "@atlas", "DTSTAMP:" + now, ...(at ? [`DTSTART:${day}T${at.replace(":", "")}00`, `DTEND:${day}T${later(at)}00`] : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${addDays(on, 1).replace(/-/g, "")}`]), "SUMMARY:" + word(t), ...more, "END:VEVENT");
  };
  const from = addDays(today, -30);
  for (const e of d.events || []) {
    const r = e.repeat;
    if ((r ? r.until || "9" : e.date) < from) continue;
    /* skipped days have to be written the same way the event itself is */
    put(e.id, e.date, e.time, e.title, r ? ["RRULE:" + (e.time ? toRule(r) : toRule(r).replace(/T235959/, "")), ...(r.skip || []).map((s) => (e.time ? `EXDATE:${s.replace(/-/g, "")}T${e.time.replace(":", "")}00` : `EXDATE;VALUE=DATE:${s.replace(/-/g, "")}`))] : []);
  }
  for (const e of plans(d, from, addDays(today, 365), today)) if (e.k !== "money" && !e.own && !e.done) put(e.id, e.on, e.at, e.t);
  return [...out, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
