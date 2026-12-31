/* Scoring one opening against the person looking at it. Pure. */
import { cityMatch, CAREER_DEFAULTS, yearsFromResume, offerValue } from "./careerData.js";
import { groupOf, isKind } from "./kinds.js";
import { scoreOdds, oddsParts, explainRow, scoreFit, scoreGrowth, LEVEL_ORDER } from "./odds.js";
import { withCerts } from "./certs.js";

/* Few postings state their pay. For technology and security work there are good
   enough national midpoints to guess from, and a guess is always shown as one. Other
   fields say nothing until enough postings in them do. */
const BASE_COMP = {
  //              intern  entry   mid     senior  lead    principal exec
  bigtech:       [45000, 130000, 165000, 205000, 250000, 275000, 330000],
  quant:         [60000, 175000, 225000, 290000, 340000, 380000, 450000],
  financial:     [40000, 95000,  125000, 155000, 185000, 205000, 260000],
  enterprise:    [38000, 90000,  120000, 150000, 180000, 200000, 250000],
  consulting:    [35000, 82000,  108000, 138000, 165000, 185000, 235000],
};
const estComp = (cat, level) => (BASE_COMP[cat] || BASE_COMP.enterprise)[Math.max(0, LEVEL_ORDER.indexOf(level))] || null;

/* Where you are on the ladder today, read off your resume. */
export function guessMyLevel(resume) {
  const t = String(resume || "").toLowerCase();
  if (!t.trim()) return null;
  const yrs = [...t.matchAll(/(\d+)\+?\s*years?/g)].map((m) => Number(m[1])).filter((n) => n < 45);
  const maxYears = yrs.length ? Math.max(...yrs) : 0;
  const senior = /\b(senior|staff|principal|lead engineer|manager|architect)\b/.test(t);
  const intern = /\bintern(ship)?\b/.test(t);
  const grad = /\b(expected|graduat\w+)\s*(may|june|dec|\d{4})|b\.?s\.?|bachelor/.test(t);
  if (maxYears >= 8 || /\bprincipal\b/.test(t)) return "principal";
  if (maxYears >= 5 || senior) return "senior";
  if (maxYears >= 3) return "mid";
  if (intern && grad) return "entry";
  return maxYears >= 1 ? "entry" : "entry";
}

export function scoreJob(j, ctx) {
  const { S, myLevel, hasClearance, hasResume, myYears } = ctx;
  const city = cityMatch(j.location, S.cities);
  const comp = j.comp || (["Security", "Technology"].includes(groupOf(j.family)) ? estComp(j.cat, j.level) : null);
  const col = j.remote ? (S.remoteCol || 90) : (city?.col || 100);
  const adj = comp ? Math.round(comp / (col / 100)) : null;

  const me = { myLevel, myYears, resume: S.resume, hasResume, hasClearance }, { shared, shortfall, build } = oddsParts(j, me);
  const scored_ = { ...j, adj, city, shared, both: !!city && !!ctx.shared?.has(city.name) }, fitMe = { myLevel, floorAdj: ctx.floorAdj, goodPay: S.goodPay };
  const fit = scoreFit(scored_, fitMe);
  const moveUp = scoreGrowth(scored_, fitMe);

  const odds = scoreOdds(j, me);
  const gap = myLevel ? LEVEL_ORDER.indexOf(j.level) - LEVEL_ORDER.indexOf(myLevel) : 0;

  const row = { ...j, city, comp, adj, estimated: !j.comp || !!j.compEst, fit, odds, moveUp, gap, shortfall, build, shared };
  row.why = explainRow(row, { myYears, floorAdj: ctx.floorAdj, myLevel });
  return row;
}

/* Everything scoreJob needs to know about the person, from what they saved. */
export function scoringContext(settings) {
  const S = { ...CAREER_DEFAULTS, ...(settings || {}) };
  if (!Array.isArray(S.cities) || !S.cities.length) S.cities = CAREER_DEFAULTS.cities;
  const resume = withCerts(S.resume, S.certs);
  const f = S.floorOffer;
  const col = f?.base ? cityMatch(f.city, S.cities)?.col || (f.remote ? S.remoteCol || 90 : 100) : 100;
  return { S: { ...S, resume }, myLevel: S.levelAI?.level || guessMyLevel(S.resume),
    hasClearance: !!S.hasClearance, hasResume: !!String(S.resume || "").trim(),
    myYears: S.myYears != null ? Number(S.myYears) : yearsFromResume(S.resume), floorAdj: f?.base ? offerValue({ ...f, col })?.adjusted || 0 : 0 };
}

/* What gets through: the kinds of work they picked, their level and the next one up,
   no words they ruled out, nothing they already hid. With nothing picked, nothing. With
   no resume there is no level to go by, so every level does. */
export function wanted(settings, myLevel) {
  const S = settings || {};
  const kinds = new Set((Array.isArray(S.jobFamilies) ? S.jobFamilies : []).filter(isKind)), gone = new Set(S.dismissed || []);
  const i = LEVEL_ORDER.indexOf(myLevel), levels = myLevel ? new Set([myLevel, LEVEL_ORDER[i + 1]].filter(Boolean)) : new Set(LEVEL_ORDER);
  const never = (S.excludeWords || []).map((w) => String(w).trim()).filter(Boolean)
    .map((w) => new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "\\b", "i"));
  return (j) => j.us && !gone.has(j.id) && kinds.has(j.family) && levels.has(j.level) && !never.some((re) => re.test(j.title || ""));
}
