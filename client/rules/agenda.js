/* One calendar out of everything Atlas already knows. Events are derived, not
   copied: a bill moved in Budget moves here too, and there is no second list
   to keep in step. Only events you add yourself are stored. */
import { detectIncome } from "./forecast.js";
import { dates, fromRule } from "./repeat.js";

const DAY = 86400000;
const p2 = (n) => String(n).padStart(2, "0");
export const ymd = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const addDays = (s, n) => new Date(Date.parse(s) + n * DAY).toISOString().slice(0, 10);
export const KINDS = { bill: ["Bills", "var(--red)"], pay: ["Paydays", "var(--up)"], job: ["Jobs", "var(--acc)"], project: ["Projects", "var(--s7)"], own: ["Yours", "var(--gold)"] };

export function agenda(d, from, to, today = new Date()) {
  const out = [];
  const push = (date, title, kind, extra = {}) => { if (isDate(date) && date >= from && date <= to) out.push({ id: kind + ":" + date + ":" + (extra.ref || title), date, title, kind, ...extra }); };
  const last = to.slice(0, 7);
  for (let [y, m] = from.split("-").map(Number); y + "-" + p2(m) <= last; m === 12 ? (y++, m = 1) : m++) {
    for (const r of d.recurring || []) {
      if (r.freq === "y" && Number(r.month || 1) !== m) continue;
      /* the autologger clamps to the 28th, so this has to as well or the
         calendar and the ledger disagree about the same bill */
      push(y + "-" + p2(m) + "-" + p2(Math.min(Number(r.day) || 1, 28)), r.name || (d.cats || []).find((c) => c.id === r.catId)?.name || "Bill", "bill", { amount: Number(r.amount) || 0, ref: r.id });
    }
  }
  /* projected paydays, labelled as expected because they are a pattern and not a promise */
  for (const inc of detectIncome(d.txns || [], today)) {
    for (let t = inc.last + inc.cadence * DAY, i = 0; i < 60; t += inc.cadence * DAY, i++) {
      const s = new Date(t).toISOString().slice(0, 10);
      if (s > to) break;
      push(s, "Payday (expected)", "pay", { amount: inc.amount, ref: inc.key, soft: true });
    }
  }
  for (const a of d.career?.apps || []) if (!["Rejected", "Withdrawn"].includes(a.status)) push(a.nextDate, a.company + ": " + (a.status === "Interviewing" ? "interview step" : "next step"), "job", { ref: a.id });
  const name = Object.fromEntries((d.work?.projects || []).map((p) => [p.id, p.name]));
  for (const g of d.work?.goals || []) push(g.date, (name[g.projectId] ? name[g.projectId] + ": " : "") + g.t, "project", { ref: g.id, done: !!g.done });
  for (const e of d.events || []) for (const on of dates(e, from, to)) push(on, e.title, "own", { ref: e.id, time: e.time || "", own: true });
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time || "99").localeCompare(b.time || "99") || a.title.localeCompare(b.title));
}


/* .ics import, for a school or club calendar. Events that repeat come in with
   their rule. The few kinds of rule this doesn't do come in as their first date,
   and the count comes back so the screen can say so. */
export function parseICS(text) {
  const lines = String(text || "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events = [], moved = []; let cur = null, repeating = 0;
  const day = (v) => {
    const t = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?/.exec(v);
    if (!t) return null;
    if (t[6]) { const x = new Date(Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5])); return { date: ymd(x), time: p2(x.getHours()) + ":" + p2(x.getMinutes()) }; }
    return { date: t[1] + "-" + t[2] + "-" + t[3], time: t[4] ? t[4] + ":" + t[5] : "" };
  };
  for (const l of lines) {
    if (l === "BEGIN:VEVENT") { cur = {}; continue; }
    if (l === "END:VEVENT") {
      if (cur?.date && cur.title) { const r = cur.rr ? fromRule(cur.rr, cur.date, (s) => day(s)?.date || "") : null, off = r && cur.off ? cur.off : [];
        /* one changed day out of a series says which one it stands in for */
        const id = "ics-" + ((cur.uid || cur.title + cur.date) + (cur.of ? "-" + cur.of : "")).replace(/[^\w-]/g, "").slice(0, 80);
        events.push({ id, date: cur.date, time: cur.time || "", title: cur.title, ...(r ? { repeat: { ...r, ...(off.length ? { skip: off } : {}) } } : {}) }); if (cur.rr && !r) repeating++;
        if (cur.of) moved.push(["ics-" + String(cur.uid).replace(/[^\w-]/g, "").slice(0, 80), cur.of]);
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const m = /^([A-Z-]+)([^:]*):(.*)$/.exec(l);
    if (!m) continue;
    if (m[1] === "SUMMARY") cur.title = m[3].replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim().slice(0, 140);
    else if (m[1] === "UID") cur.uid = m[3];
    else if (m[1] === "RRULE") cur.rr = m[3];
    else if (m[1] === "EXDATE") (cur.off ||= []).push(...m[3].split(",").map((x) => day(x)?.date).filter(Boolean));
    else if (m[1] === "RECURRENCE-ID") cur.of = day(m[3])?.date;
    else if (m[1] === "DTSTART") { const t = day(m[3]); if (t) Object.assign(cur, t); }
  }
  for (const [id, on] of moved) { const e = events.find((x) => x.id === id && x.repeat); if (e) (e.repeat.skip ||= []).push(on); }
  return { events, repeating };
}

