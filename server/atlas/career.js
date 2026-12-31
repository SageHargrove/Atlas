/* What the four tabs of Career show. Pure: the data file, the shared cache of
   job postings and a day in; plain rows out. */
import { scoringContext, scoreJob, wanted } from "../../client/rules/jobScore.js";
import { KIND_LABELS } from "../../client/rules/kinds.js";
import { buildCities, stillOpen } from "../../client/rules/bothMap.js";
import { missingProfile, MAX_BATCH } from "../../client/rules/applyQueue.js";
import { certAgenda, expiryOf, sortCerts } from "../../client/rules/certs.js";
import { daysBetween, isDay, num } from "./days.js";
import { offerView } from "./offer.js";
import { youView } from "./you.js";
import { shape } from "./shape.js";
import { kindsOf, partnerOf } from "./mine.js";
import { metroOf } from "../places.js";

/* ---------- the road ---------- */
/* Five stones. The tracker has no word for "they wrote back but nothing is
   booked", so that one is a flag on an application that is still Applied, and
   the old screen goes on reading it as Applied. */
export const STAGES = ["Target", "Applied", "Talking", "Interviewing", "Offer"];
export const stageOf = (a) => (a.status === "Applied" && a.talking ? 2 : STAGES.indexOf(a.status));
/* A company saved with nothing else about it is a name on a list, not a job. */
const untouched = (a) => a.status === "Target" && !a.link && !isDay(a.nextDate) && !a.notes && /target/i.test(a.role || "target");

export function roadView(d, today) {
  const all = d.career?.apps || [], rows = [];
  for (const a of all) {
    const s = stageOf(a);
    if (s < 0 || untouched(a)) continue;
    const sent = isDay(a.dateApplied) ? a.dateApplied : null, next = isDay(a.nextDate) ? a.nextDate : null;
    rows.push({ id: a.id, role: /target/i.test(a.role || "") ? "Any role" : a.role || "Role not noted", co: a.company, city: a.locationType === "Remote" ? "Remote" : a.city || "",
      stage: s, sent, next, say: a.nextNote || "", window: a.window || "", url: /^https?:\/\//i.test(a.link || "") ? a.link : "", notes: String(a.notes || "").slice(0, 400), quiet: s === 1 && sent ? daysBetween(sent, today) : null,
      /* only what somebody said it pays, never a guess */
      pay: a.compEst ? 0 : Math.round(num(a.comp)), bonus: a.compEst ? 0 : num(a.extrasPct) });
  }
  /* what happens soonest is on top; things with no date go by how long they have been out there */
  const key = (r) => (r.next && r.next >= today ? "0" + r.next : "1" + (r.sent || "9"));
  rows.sort((a, b) => key(a).localeCompare(key(b)));
  return { rows, count: STAGES.map((_, i) => rows.filter((r) => r.stage === i).length), aims: all.filter(untouched).length,
    said: all.filter((a) => a.status === "Rejected").length };
}

/* ---------- openings ---------- */
/* One letter for how good a job is for you: mostly how well it fits, and partly
   how likely you are to get it. The list is in the same order. */
export const letter = (v) => (v >= 68 ? "S" : v >= 58 ? "A" : v >= 46 ? "B" : "C");
/* the scorer works in lower case; people don't */
const PROPER = Object.fromEntries(["Active Directory", "Azure", "Okta", "PowerShell", "Python", "Java", "JavaScript", "ServiceNow", "Salesforce", "Excel", "Figma", "Photoshop", "QuickBooks", "AutoCAD", "Terraform", "Splunk", "Linux", "Windows", "IAM", "SSO", "SQL", "AWS", "GCP", "API", "SOC", "SIEM", "NIST", "SOX", "HIPAA", "GRC", "CISSP", "GAAP", "CPR", "BLS", "PMP", "CPA", "SEO", "Security+"].map((w) => [w.toLowerCase(), w]));
const PROPER_RE = new RegExp("(?<![\\w-])(" + Object.keys(PROPER).map((w) => w.replace("+", "\\+")).join("|") + ")(?![\\w-])", "gi");
const say = (why) => String(why || "").replace(/\s+—\s+/g, ", ").replace("a slow ladder, good pay now, less movement later", "limited room to grow").replace("pitched right at your level", "right for your level").replace(PROPER_RE, (w) => PROPER[w.toLowerCase()]);
const jobKey = (j) => (String(j.company || "") + "|" + String(j.title || j.role || "").slice(0, 90)).toLowerCase().replace(/\s+/g, " ").trim();
/* Scoring a thousand postings takes a moment and changes only when the boards
   or the settings do, so the caller keeps the result. */
export function rank(raw, cache) {
  const d = shape(raw);
  const S0 = d.career?.settings || {}, ctx = scoringContext(S0), ok = wanted(S0, ctx.myLevel);
  /* picked cities narrow both searches; work you can do from anywhere always counts */
  const only = new Set(S0.onlyCities || []), names = ctx.S.cities.map((c) => c.name), seen = new Map();
  const metro = (l) => { if (!seen.has(l)) seen.set(l, metroOf(l, names)); return seen.get(l); }, near = (j) => !only.size || j.remote || only.has(metro(j.location));
  const all = cache?.jobs || [], P = partnerOf(d), forThem = (j) => P.kinds.includes(j.family);
  const theirs = P.on ? stillOpen([...all, ...(S0.pasted || [])].filter((j) => forThem(j) && near(j))) : [];
  /* a city with something for both is worth more than one with something for you */
  ctx.shared = new Set(theirs.map((j) => metro(j.location)).filter(Boolean));
  const mine = all.filter((j) => ok(j) && near(j)).map((j) => scoreJob(j, ctx));
  return { mine, theirs, shared: ctx.shared, partner: P, cities: only.size ? ctx.S.cities.filter((c) => only.has(c.name)) : ctx.S.cities, S: ctx.S, level: ctx.myLevel, resume: ctx.hasResume };
}
export function openingsView(d, ranked, today, max = 60) {
  const q = d.career?.settings?.applyQueue || [], taken = new Set([...q.map(jobKey), ...(d.career?.apps || []).filter((a) => a.status && a.status !== "Target").map(jobKey)]);
  const names = ranked.S.cities.map((c) => c.name), P = ranked.partner;
  /* "your floor" is what the scorer calls the offer you already have */
  const held = d.career?.settings?.floorOffer?.company || "what you have";
  const stars = new Set(d.career?.settings?.starred || []);
  const all = ranked.mine.filter((j) => /^https?:\/\//i.test(j.url || "") && !taken.has(jobKey(j)))
    .map((j) => ({ id: j.id, role: j.title, co: j.company, city: j.remote ? "Remote" : j.location || "", fit: j.fit, odds: j.odds, why: say(j.why).replace(/your floor/g, held), pay: j.comp ? { v: Math.round(j.comp / 1000), sure: !j.estimated } : null,
      url: j.url, star: stars.has(String(j.url || j.id)), age: j.ageDays ?? (isDay(j.posted) ? daysBetween(j.posted, today) : null),
      both: P.on && (j.remote || ranked.shared.has(j.city?.name)), sort: j.fit * 0.6 + (j.odds ?? 40) * 0.4 }))
    .sort((a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0) || b.sort - a.sort);
  /* the best of them, and enough of the ones near a job for them that asking
     for only those isn't asking the leftovers */
  const near = new Set(all.filter((r) => r.both).slice(0, max / 2)), rows = all.filter((r, i) => i < max || near.has(r)).map(({ sort, ...r }) => ({ ...r, rank: letter(sort) }));
  const S = d.career?.settings || {};
  return { rows, of: all.length, cities: names.length, resume: ranked.resume, level: ranked.level, seen: ranked.mine.length,
    look: { on: kindsOf(S), all: KIND_LABELS, never: (S.excludeWords || []).join(", "), cities: names, only: S.onlyCities || [], partner: P } };
}

/* ---------- on the way out ---------- */
export function queueView(d) {
  const S = d.career?.settings || {}, q = S.applyQueue || [];
  return { rows: q.filter((x) => x.state !== "applied").map((x) => ({ id: x.id, role: x.title, co: x.company, city: x.location || (x.remote ? "Remote" : ""), state: x.state, url: x.url, letter: x.letter || "", say: x.note2 || "", note: x.note || "" })),
    missing: missingProfile(S.applyProfile || {}), batch: MAX_BATCH, profile: S.applyProfile || {} };
}

/* ---------- both of you ---------- */
export function bothView(d, ranked) {
  const live = (d.career?.apps || []).filter((a) => a.status !== "Rejected" && a.status !== "Withdrawn");
  const P = ranked.partner, B = buildCities({ cities: ranked.cities, mine: ranked.mine, theirs: ranked.theirs, tracked: live });
  const top = (l) => l.slice(0, 4).map((j) => ({ t: j.title, co: j.company, url: /^https?:\/\//i.test(j.url || "") ? j.url : "" }));
  const cities = B.cities.filter((c) => c.kind !== "none").map((c) => ({ n: c.name, kind: c.kind, col: c.col, mine: c.mine.length, theirs: c.theirs.length, note: String(c.note || "").slice(0, 200),
    forMe: top([...c.mine].sort((a, b) => (b.adj || 0) - (a.adj || 0))), forThem: top(c.theirs) }));
  return { cities, both: cities.filter((c) => c.kind === "both").length, remote: B.remote, theirs: ranked.theirs.length, on: P.on, name: P.name };
}

/* ---------- prep ---------- */
export function prepView(d, today) {
  const certs = sortCerts(d.career?.settings?.certs || []);
  return { certs: certs.filter((c) => c.status !== "expired").map((c) => ({ id: c.id, n: c.name || c.code, code: c.code || "", status: c.status || "planned", exam: isDay(c.examDate) ? c.examDate : null,
    done: Math.max(0, Math.min(num(c.of) || 10, num(c.done))), of: num(c.of) || 10, until: c.status === "passed" ? expiryOf(c) : null })),
    soon: certAgenda(certs, today).slice(0, 2).map((x) => x.text) };
}

export const careerView = (d, ranked, today) => ({ road: roadView(d, today), openings: openingsView(d, ranked, today), queue: queueView(d), both: bothView(d, ranked), prep: prepView(d, today),
  offer: offerView(d, ranked.S, today), you: { ...youView(d), level: ranked.level } });
