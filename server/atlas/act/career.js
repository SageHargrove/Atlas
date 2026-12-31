/* Career: applications, the queue, certifications, and what you bring. */
import { enqueue, readResults, applyResults, PROFILE_FIELDS } from "../../../client/rules/applyQueue.js";
import { DEFAULT_CITIES } from "../../../client/rules/careerData.js";
import { KIND_LABELS } from "../../../client/rules/kinds.js";
import { fromPaste } from "../../listing.js";
import { STAGES } from "../career.js";
import { isDay, num } from "../days.js";
import { lookMore, partnerOf } from "../mine.js";
import { resumes } from "../you.js";
import { between, day, drop, find, id, link, list, money, no, obj, optional, room, text } from "./tools.js";

const career = (d) => { const c = obj(d, "career"); list(c, "apps"); obj(c, "settings"); return c; };
/* the scorer and the old screens read the first resume from its old place */
const keep = (s, l) => { s.resumes = l; s.resume = l[0]?.text || ""; s.resumeMeta = l[0]?.meta || null; };

export default {
  app(d, a, today) {
    const x = find(career(d).apps, a.id);
    if (a.over) { x.status = "Rejected"; x.talking = false; x.nextDate = ""; return; }
    if (a.stage !== undefined) {
      const s = Math.round(num(a.stage)); if (!STAGES[s]) no("Unknown stage.");
      x.status = s === 2 ? "Applied" : STAGES[s]; x.talking = s === 2;
      if (s >= 1 && !isDay(x.dateApplied)) x.dateApplied = today;
      if (isDay(x.nextDate) && x.nextDate < today) { x.nextDate = ""; x.nextNote = ""; }
    }
    if (a.next !== undefined) { x.nextDate = a.next === "" ? "" : day(a.next); if (!x.nextDate) x.nextNote = ""; }
    if (a.say !== undefined) x.nextNote = optional(a.say, 120);
    if (a.role !== undefined) x.role = text(a.role, 90, "the job title");
    if (a.co !== undefined) x.company = text(a.co, 80, "the company");
    if (a.city !== undefined) { const far = /^remote$/i.test(String(a.city).trim()); x.city = far ? "" : optional(a.city, 40); x.locationType = far ? "Remote" : x.locationType === "Remote" ? "Onsite" : x.locationType; }
    if (a.url !== undefined) x.link = link(a.url);
    if (a.notes !== undefined) x.notes = optional(a.notes, 4000);
    if (a.pay !== undefined) { const v = between(a.pay, 0, 5e6); x.comp = v > 0 ? v : null; x.compEst = false; }
    if (a.bonus !== undefined) x.extrasPct = between(a.bonus, 0, 200);
  },
  addApp(d, a, today) {
    room(career(d).apps, 600).push({ id: id(), company: text(a.co, 80, "the company"), role: text(a.role, 90, "the job title"), status: a.sent ? "Applied" : "Target", dateApplied: a.sent ? today : "", city: optional(a.city, 40), link: link(a.url),
      comp: null, compEst: false, extrasPct: 0, locationType: "Onsite", clearance: "Not required", cat: "enterprise", nextDate: "", window: "", notes: "", created: Date.parse(today) });
  },
  apply(d, a, today, { jobs = [] } = {}) {                  // you read the reason and ticked it: that is the approval
    const c = career(d), want = new Set((Array.isArray(a.ids) ? a.ids : []).slice(0, 60).map(String)), pick = jobs.filter((j) => want.has(String(j.id)));
    if (!pick.length) no("Those openings are no longer listed. Refresh the page.", 404);
    const r = enqueue(pick, c.settings.applyQueue, c.apps);
    c.settings.applyQueue = r.queue.map((q) => (want.has(String(q.jobId)) && q.state === "new" ? { ...q, state: "approved", approved: today } : q));
    return r.skipped.length ? r.skipped[0].job.company + " was left out: " + r.skipped[0].why + "." : null;
  },
  queue(d, a, today) {
    const c = career(d), q = find(list(c.settings, "applyQueue"), a.id);
    if (a.state === "gone") { c.settings.applyQueue = c.settings.applyQueue.filter((x) => x !== q); return; }
    if (a.state === "applied") { d.career = applyResults([{ id: q.id, state: "applied", note: "" }], c, today, id); return; }
    if (a.state === "approved") { q.state = "approved"; q.note2 = ""; }
    if (a.letter !== undefined) q.letter = String(a.letter).slice(0, 4000);
    if (a.note !== undefined) q.note = optional(a.note, 300);
  },
  results(d, a, today) {
    const c = career(d), r = readResults(a.text, c.settings.applyQueue);
    if (!r.length) no("No results found. Lines look like: q1a2b3 | applied | note");
    d.career = applyResults(r, c, today, id);
    const k = r.filter((x) => x.state === "applied").length, b = r.length - k;
    return k + " sent" + (b ? ", " + b + (b === 1 ? " needs you." : " need you.") : ".");
  },
  answers(d, a) { const p = obj(career(d).settings, "applyProfile"); for (const [k] of PROFILE_FIELDS) if (a[k] !== undefined) p[k] = optional(a[k], 400); },
  lookFor(d, a) {                                           // the kinds of work, and words that rule a title out
    const s = career(d).settings, on = KIND_LABELS.map(([k]) => k).filter((k) => (Array.isArray(a.on) ? a.on : []).includes(k));
    if (!on.length) no("Pick at least one job type.");
    s.jobFamilies = on;
    s.excludeWords = [...new Set(String(a.never || "").split(",").map((w) => optional(w, 30)).filter((w) => w.length > 1))].slice(0, 30);
    lookMore(s, a, (s.cities?.length ? s.cities : DEFAULT_CITIES).map((c) => c.name));
    obj(d, "settings").chosen = true;
    return "Saved";
  },
  hideJob(d, a) { const s = career(d).settings; s.dismissed = [...new Set([...(s.dismissed || []), String(a.id).slice(0, 200)])].slice(-400); },
  pasted(d, a, today) {                                      // a job board's list, copied out of the browser
    const s = career(d).settings, P = partnerOf(d), r = fromPaste(String(a.text || "").slice(0, 200000), P.kinds, today);
    if (!P.on) no("Turn on the second search first.");
    if (!r.kept.length) no(r.skipped ? "Read " + r.skipped + " listings, but none were the job types you picked for them." : "Couldn't find any listings in that. Copy the whole table, with the dates.");
    const had = new Set((s.pasted || []).map((j) => j.id)), ids = new Set(r.kept.map((j) => j.id));
    s.pasted = [...r.kept, ...(s.pasted || []).filter((j) => !ids.has(j.id))].slice(0, 400);
    return r.kept.filter((j) => !had.has(j.id)).length + " new";
  },
  cert(d, a, today) {
    const c = find(list(career(d).settings, "certs"), a.id);
    if (a.done !== undefined) { c.of = Math.min(20, Math.round(num(c.of)) || 10); c.done = Math.max(0, Math.min(c.of, Math.round(num(a.done)))); if (c.done > 0 && (!c.status || c.status === "planned")) c.status = "studying"; }
    if (a.exam !== undefined) { c.examDate = a.exam === "" ? "" : day(a.exam); c.status = c.examDate ? "scheduled" : "studying"; }
    if (a.passed) { c.status = "passed"; c.passedDate = today; }
  },
  addCert(d, a) { room(list(career(d).settings, "certs"), 40).push({ id: id(), code: optional(a.code, 20), name: text(a.n, 80, "which one"), status: "studying", examDate: "", passedDate: "", cost: "", done: 0, of: 10 }); },
  dropCert(d, a) { drop(career(d).settings, "certs", a.id); },

  /* ---------- what you bring ---------- */
  addWin(d, a, today) { room(list(career(d).settings, "wins"), 500).unshift({ id: id(), date: isDay(a.on) && a.on <= today ? a.on : today, text: text(a.t, 400, "what you did") }); },
  dropWin(d, a) { drop(career(d).settings, "wins", a.id); },
  resume(d, a, today) {                                     // the PDF itself was stored on its own just before this
    const s = career(d).settings, l = resumes(s).map((r) => ({ ...r })), slot = Math.round(num(a.slot));
    if (!(slot >= 1 && slot <= 5)) no("Five resumes is the limit.");
    let r = l.find((x) => x.slot === slot);
    if (!r) l.push((r = { slot, label: "Resume " + slot, text: "", meta: null }));
    if (a.n !== undefined) r.label = text(a.n, 24, "a name");
    if (a.text !== undefined) r.text = String(a.text).slice(0, 40000);
    if (a.file !== undefined) r.meta = { name: optional(a.file, 120), pages: Math.round(between(a.pages, 0, 60)), bytes: Math.round(between(a.bytes, 0, 1e8)), uploaded: today };
    keep(s, l);
  },
  dropResume(d, a) { const s = career(d).settings, l = resumes(s); if (!l.some((x) => x.slot === a.slot)) no("Already removed.", 404); keep(s, l.filter((x) => x.slot !== a.slot)); },
  /* the offer everything else is held up against */
  floor(d, a) {
    const s = career(d).settings;
    if (a.off) { delete s.floorOffer; return; }
    s.floorOffer = { ...(s.floorOffer || {}), company: text(a.co, 40, "the company"), base: money(a.base, 5e6), bonusPct: between(a.bonus, 0, 200), city: a.remote ? "" : optional(a.city, 40), remote: !!a.remote };
  },
};
