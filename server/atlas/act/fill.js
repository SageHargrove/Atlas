/* Many things at once, one to a line, the way Claude can write them after reading
   your notes or your mail. Nothing here ever deletes, and pasting the same lines
   twice changes nothing the second time: a line about something that is already
   there only fills in what the line knows and moves a job forward, never back. */
import { DEFAULT_CITIES } from "../../../client/rules/careerData.js";
import { kindFrom } from "../../../client/rules/kinds.js";
import { parseBoardUrl, sanitizeBoard } from "../../boardLink.js";
import { STAGES } from "../career.js";
import { isDay, num } from "../days.js";
import career from "./career.js";
import life from "./life.js";
import money from "./money.js";
import projects from "./projects.js";
import { list, no, obj, optional } from "./tools.js";

const low = (s) => String(s ?? "").toLowerCase().replace(/&/g, "and").replace(/\b(inc|llc|corp|co|ltd|the)\b\.?/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const by = (l, k, v) => l.find((x) => x && low(x[k]) === low(v));
const SAY = { saved: 0, target: 0, applied: 1, sent: 1, talking: 2, screen: 2, assessment: 2, interview: 3, interviewing: 3, offer: 4 };
const OVER = /^(over|rejected|closed|withdrawn|declined)$/i;

const kindsIn = (said) => { const l = String(said || "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => kindFrom(x) || no(`"${x.slice(0, 30)}" isn't one of the job types`)); return l.length ? [...new Set(l)] : no("which job types?"); };
/* each returns "new", "same", or "changed" */
const LINE = {
  project(d, [n, next, steps, repo, state], t) {
    const l = list(obj(d, "work"), "projects"); let p = by(l, "name", n), was = JSON.stringify(p || null);
    if (!p) { projects.addProject(d, { n, next }); p = l.at(-1); was = null; }
    if (next && !p.next) p.next = optional(next, 200);
    const had = list(p, "tracks").flatMap((x) => x.items || []);
    for (const s of String(steps || "").split(";").map((x) => x.trim()).filter(Boolean)) if (!had.some((x) => low(x.t) === low(s.replace(/^\[x\]/i, "")))) {
      /* done, but not today: it would turn up in this week as if it had just happened */
      projects.addStep(d, { id: p.id, t: s.replace(/^\[x\]\s*/i, "") });
      if (/^\[x\]/i.test(s)) { const x = p.tracks.flatMap((q) => q.items).find((q) => low(q.t) === low(s.replace(/^\[x\]/i, ""))); x.done = true; }
    }
    if (repo && !p.repo) projects.project(d, { id: p.id, repo });
    if (state && !was) projects.project(d, { id: p.id, status: { paused: "back", resting: "back", someday: "dream" }[low(state)] || low(state) });
    return !was ? "new" : JSON.stringify(p) === was ? "same" : "changed";
  },
  event(d, [when, n], t, due) {
    const [on, at = ""] = String(when || "").trim().split(/\s+/), l = list(d, "events"), x = l.find((e) => e && e.date === on && low(e.title) === low(n));
    if (x) { if (at && !x.time && /^\d{2}:\d{2}$/.test(at)) { x.time = at; return "changed"; } return "same"; }
    life.addEvent(d, { on, at, t: n, due }); return "new";
  },
  deadline(d, f, t) { return LINE.event(d, f, t, true); },
  job(d, [co, role, state, next, say, city, url], t) {
    const c = obj(d, "career"), l = list(c, "apps"), over = OVER.test(state || ""), s = SAY[low(state)];
    if (state && !over && s === undefined) no("a job is saved, applied, talking, interview, offer or over");
    /* mail often leaves the title out, and there is usually only one with them anyway */
    const with_ = l.filter((x) => x && low(x.company) === low(co)), x = (role && with_.find((y) => low(y.role) === low(role))) || (!role && with_.length === 1 ? with_[0] : null);
    if (!x) {
      if (over) return "same";
      if (!role) no(with_.length ? "there is more than one job with them, so say which" : "a new job needs its title");
      career.addApp(d, { co, role, sent: s >= 1, url }, t);
      const y = l.at(-1); if (s > 1) career.app(d, { id: y.id, stage: s }, t);
      if (next || say || city) career.app(d, { id: y.id, ...(city ? { city } : {}), ...(isDay(next) ? { next } : {}), ...(say ? { say } : {}) }, t);
      /* it was sent some day, and nobody said which */
      y.dateApplied = "";
      return "new";
    }
    const was = JSON.stringify(x), at = x.status === "Applied" && x.talking ? 2 : STAGES.indexOf(x.status);
    if (at < 0) return "same";
    if (over) career.app(d, { id: x.id, over: true }, t);
    else {
      if (s > at) career.app(d, { id: x.id, stage: s }, t);
      if (isDay(next) && next >= t) career.app(d, { id: x.id, next }, t);
      if (say) career.app(d, { id: x.id, say }, t);
      if (url && !x.link) career.app(d, { id: x.id, url }, t);
    }
    return JSON.stringify(x) === was ? "same" : "changed";
  },
  trip(d, [on, n]) { if (by(list(obj(d, "life"), "trips"), "n", n)) return "same"; life.addTrip(d, { on, n }); return "new"; },
  habit(d, [n]) { if (by(list(obj(d, "life"), "habits"), "n", n)) return "same"; life.addHabit(d, { n }); return "new"; },
  night(d, [n]) { if (by(list(obj(d, "life"), "nights"), "t", n)) return "same"; life.addNight(d, { t: n }); return "new"; },
  upkeep(d, [n, every], t) { if (by(list(obj(d, "life"), "upkeep"), "n", n)) return "same"; life.addUpkeep(d, { n, every }, t); return "new"; },
  birthday(d, [n, on, gift, v]) {
    const l = list(obj(d, "life"), "birthdays"), x = by(l, "n", n); if (!x) { life.addBirthday(d, { n, on, gift, v }); return "new"; }
    if (gift && !x.gift) { x.gift = optional(gift, 120); if (num(v)) x.v = num(v); return "changed"; } return "same";
  },
  idea(d, [n, p], t) {
    const l = list(obj(d, "work"), "ideas"), x = by(l, "t", n), of = p ? by(list(d.work, "projects"), "name", p) || no("there is no project called " + p) : null;
    if (!x) { projects.addIdea(d, { t: n, project: of?.id }, t); return "new"; }
    if (of && !x.projectId) { x.projectId = of.id; return "changed"; } return "same";
  },
  past(d, [on, n], t) { if (by(list(obj(d, "settings"), "lifeEvents"), "text", n)) return "same"; life.addPast(d, { on, t: n }, t); return "new"; },
  save(d, [n, v, monthly, on]) { if (by(list(d, "goals"), "name", n)) return "same"; money.addSave(d, { n, v, monthly, by: on || "" }); return "new"; },
  cert(d, [n, state, on]) {
    const s = obj(obj(d, "career"), "settings"), had = by(list(s, "certs"), "name", n); if (had) return "same";
    career.addCert(d, { n }); const c = s.certs.at(-1), k = low(state);
    if (/^(passed|have|done)$/.test(k)) { c.status = "passed"; c.passedDate = isDay(on) ? on : ""; }
    else if (isDay(on)) { c.status = "scheduled"; c.examDate = on; } else if (k === "planned") c.status = "planned";
    return "new";
  },
  /* kinds of work are added to what is there; taking one away is done on the screen */
  work(d, [kinds]) {
    const s = obj(obj(d, "career"), "settings"), l = kindsIn(kinds), was = list(s, "jobFamilies"), more = l.filter((k) => !was.includes(k));
    was.push(...more); obj(d, "settings").chosen = true; return !more.length ? "same" : was.length > more.length ? "changed" : "new";
  },
  partner(d, [n, kinds]) {
    const s = obj(obj(d, "career"), "settings"), was = JSON.stringify(s.partner || null), l = kindsIn(kinds);
    s.partner = { on: true, name: optional(n, 24) || "your partner", kinds: [...new Set([...(s.partner?.kinds || []), ...l])] };
    return was === "null" ? "new" : JSON.stringify(s.partner) === was ? "same" : "changed";
  },
  employer(d, [co, url]) {
    const s = obj(obj(d, "career"), "settings"), l = list(s, "boards"), b = sanitizeBoard({ company: optional(co, 80), cat: "enterprise", ...(parseBoardUrl(url) || no("that isn't a job board Atlas can read")) }) || no("which company?");
    if (l.some((x) => low(x.company) === low(b.company))) return "same";
    if (l.length >= 300) no("that's as many employers as fit"); l.push(b); return "new";
  },
  city(d, [n, note]) {
    const s = obj(obj(d, "career"), "settings"); if (!list(s, "cities").length) s.cities = DEFAULT_CITIES.map((c) => ({ ...c }));
    const x = by(s.cities, "name", n), t = optional(note, 200);
    if (!x) { if (s.cities.length > 200) no("that's as many cities as fit"); s.cities.push({ name: optional(n, 40) || no("which city?"), col: 100, note: t }); return "new"; }
    if ((x.note || "") === t) return "same"; x.note = t; return "changed";
  },
  car(d, [year, make, model, miles]) {
    const c = obj(obj(d, "cars"), "current"); if (c.make) return "same";
    life.car(d, { year, make, model, ...(num(miles) ? { miles } : {}) }); return "new";
  },
};
for (const k of ["read", "play", "watch"]) LINE[k] = (d, [n], t) => { if (by(list(obj(d, "life"), "shelf"), "t", n)) return "same"; life.addShelf(d, { k: k[0].toUpperCase() + k.slice(1), t: n }, t); return "new"; };

export default {
  fill(d, a, today) {
    const L = String(a.text || "").slice(0, 60000).split("\n").map((s) => s.replace(/^[\s>*•-]+/, "").trim()).filter((s) => s.includes("|") && !/^[|\s:-]+$/.test(s)), n = { new: 0, changed: 0, same: 0 }, bad = [];
    if (!L.length) no("Nothing to import. Lines look like: event | 2027-03-09 13:00 | Dentist");
    for (const s of L.slice(0, 400)) {
      const [k, ...f] = s.replace(/^\||\|$/g, "").split("|").map((x) => x.trim()), kind = low(k), go = Object.hasOwn(LINE, kind) ? LINE[kind] : null;
      if (!go) { bad.push(`"${k.slice(0, 20)}" isn't a recognized type`); continue; }
      /* a line that can't be used leaves nothing half done: each is tried on a copy of what it touches */
      const before = JSON.stringify(d);
      try { n[go(d, f, today)]++; }
      catch (e) { if (!e.mine) throw e; const b = JSON.parse(before); for (const q of Object.keys(d)) delete d[q]; Object.assign(d, b); bad.push(`"${s.slice(0, 40)}": ${e.message[0].toLowerCase() + e.message.slice(1)}`); }
    }
    if (!n.new && !n.changed && !n.same) no("Couldn't import any of it. " + bad[0]);
    return [n.new && `${n.new} added`, n.changed && `${n.changed} updated`, n.same && `${n.same} already here`, bad.length && `${bad.length} skipped, starting with ${bad[0]}`].filter(Boolean).join(", ") + ".";
  },
};
