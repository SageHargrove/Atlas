/* Odds: how likely you are to get this job. Kept apart from how much you would like
   it, and on purpose not flattering. What stops an application is a gate, not a slope,
   so these multiply instead of taking points off. Pure. */

export const LEVEL_ORDER = ["intern", "entry", "mid", "senior", "lead", "principal", "executive"];

/* How hard the front door is, independent of you. Quant shops take a few
   people in a hundred; big steady employers hire many at a time. */
export const SELECTIVITY = {
  quant: 0.22, bigtech: 0.45, financial: 0.72,
  enterprise: 0.85, consulting: 0.92,
};

/* Words that mean something, in any field. Counting every shared word would only
   show that both texts say "the" and "team". */
const SKILLS = [
  "python", "java", "javascript", "typescript", "c++", "c#", "go", "rust", "sql", "html", "css", "react", "node", "git", "linux", "windows", "bash", "powershell", "docker", "kubernetes", "terraform", "ansible", "aws", "azure", "gcp", "ci/cd", "rest", "api", "machine learning", "statistics", "tableau", "power bi", "excel", "spark", "etl", "a/b testing",
  "networking", "tcp/ip", "active directory", "vmware", "help desk", "ticketing", "servicenow", "troubleshooting", "firewall", "vpn", "iam", "sso", "okta", "siem", "splunk", "incident response", "vulnerability", "penetration testing", "encryption", "nist", "iso 27001", "soc 2", "hipaa", "gdpr", "audit", "compliance", "risk",
  "figma", "sketch", "photoshop", "illustrator", "indesign", "prototyping", "wireframes", "user research", "typography", "animation", "video editing", "seo", "copywriting", "social media", "google analytics", "email marketing", "branding", "salesforce", "hubspot", "crm", "cold calling", "negotiation", "forecasting",
  "gaap", "accounts payable", "accounts receivable", "reconciliation", "bookkeeping", "quickbooks", "payroll", "budgeting", "financial modeling", "tax", "agile", "scrum", "jira", "roadmap", "stakeholders", "project management", "inventory", "logistics", "scheduling", "data entry", "recruiting", "onboarding", "contracts", "litigation",
  "patient care", "emr", "epic", "vital signs", "medication", "triage", "icu", "cpr", "bls", "acls", "phlebotomy", "lesson plans", "curriculum", "classroom", "tutoring", "special education", "pcr", "hplc", "gmp", "microscopy", "lab safety", "animal care", "husbandry", "enrichment", "veterinary", "habitat", "field work", "conservation",
  "autocad", "solidworks", "cad", "matlab", "plc", "cnc", "welding", "hvac", "electrical", "plumbing", "osha", "forklift", "cdl", "blueprints", "preventive maintenance", "food safety", "servsafe", "cash handling", "customer service", "merchandising",
  "pmp", "cpa", "cfa", "cissp", "ccna", "security+", "network+", "a+",
];
/* Remembered, because one resume is read against every opening. */
const _tokCache = new Map();
export const tokensOf = (text) => {
  const key = String(text || "");
  const hit = _tokCache.get(key);
  if (hit) return hit;
  const lc = " " + key.toLowerCase().replace(/[^a-z0-9+\-./ ]/g, " ").replace(/\s+/g, " ") + " ";
  const out = new Set(SKILLS.filter((s) => lc.includes(" " + s + " ") || lc.includes(" " + s + ",") || lc.includes(" " + s + ".")));
  if (_tokCache.size > 2000) _tokCache.clear();
  _tokCache.set(key, out);
  return out;
};

/* Sharing the words isn't sharing the work: a job that builds software needs a resume
   that shows some. */
const BUILD_TITLE = /\b(software|backend|back-end|frontend|front-end|full ?stack|platform|systems?|infrastructure|distributed)\s+(engineer|developer)\b|\b(engineer|developer)\b.*\b(golang|rust|scala|kotlin|c\+\+)\b/i;
const BUILD_DEMANDS = /\b(distributed systems|microservices|scalab|latency|throughput|concurren|data structures|algorithms|design patterns|api design|production services|on-call rotation|observability)\b/i;
/* Evidence of actually shipping software, not of having listed a language */
const BUILD_EVIDENCE = /\b(software (engineer|developer)|developer|swe\b|built|shipped|implemented|deployed|refactor|codebase|pull request|unit test|ci\/cd|open source|microservice)\b/i;

export function buildGap(job, resume) {
  const isBuild = BUILD_TITLE.test(job.title || "")
    || (["software", "security"].includes(job.family) && BUILD_DEMANDS.test(job.desc || ""));
  if (!isBuild) return 1;
  const t = String(resume || "");
  const hits = (t.match(new RegExp(BUILD_EVIDENCE.source, "gi")) || []).length;
  const devRole = /\b(software|backend|full ?stack|application)\s+(engineer|developer)\b/i.test(t);
  if (devRole && hits >= 6) return 0.95;   // clearly a builder
  if (devRole || hits >= 6) return 0.62;   // some real evidence, not a specialist
  return 0.4;                              // nothing on it yet
}

/* 1 to 100, or null without a resume: no number beats one built on nothing. */
export function scoreOdds(job, me) {
  const { myLevel = "entry", myYears = 0, resume = "", hasResume = false, hasClearance = false } = me || {};
  if (!hasResume) return null;

  const rawGap = LEVEL_ORDER.indexOf(job.level) - LEVEL_ORDER.indexOf(myLevel || "entry");
  /* a level nobody stated is a guess, so it only counts against you by one */
  const gap = job.levelSure === false && !job.levelBasis ? Math.min(rawGap, 1) : rawGap;
  const levelPts = gap <= -2 ? 38 : gap === -1 ? 46 : gap === 0 ? 50 : gap === 1 ? 26 : gap === 2 ? 9 : 2;

  const jt = tokensOf(job.title + " " + (job.desc || ""));
  const mine = tokensOf(resume);
  const shared = [...jt].filter((t) => mine.has(t));
  const overlapPts = jt.size ? Math.round(Math.min(1, shared.length / Math.min(8, Math.max(3, jt.size))) * 35) : 12;

  const clearPts = !job.clearance ? 10 : hasClearance ? 10
    : job.clearanceNeed === "sponsor" ? 2      // they pay for the investigation; a wait, not a wall
    : -22;
  const raw = levelPts + overlapPts + clearPts;

  /* a year short is a year short: these get filtered on */
  const shortfall = job.yearsReq == null ? 0 : Math.max(0, job.yearsReq - myYears);
  const yearsMult = [1, 0.82, 0.55, 0.36, 0.24][Math.min(Math.ceil(shortfall), 4)] ?? 0.18;
  const sel = SELECTIVITY[job.cat] ?? 0.85;
  const gapMult = gap >= 3 ? 0.1 : gap === 2 ? 0.3 : 1;
  /* an ACTIVE clearance you do not hold cannot be fixed by applying harder —
     the employer needs someone cleared today and will not wait 6-18 months */
  const clearMult = job.clearance && !hasClearance && job.clearanceNeed === "active" ? 0.2 : 1;

  return Math.max(1, Math.min(100, Math.round(raw * sel * yearsMult * gapMult * clearMult * buildGap(job, resume))));
}

/* The same inputs the score used, for the UI to explain itself with. */
export function oddsParts(job, me) {
  const { myYears = 0, resume = "" } = me || {};
  const jt = tokensOf(job.title + " " + (job.desc || ""));
  const mine = tokensOf(resume);
  return {
    shared: [...jt].filter((t) => mine.has(t)),
    shortfall: job.yearsReq == null ? 0 : Math.max(0, job.yearsReq - myYears),
    build: buildGap(job, resume),
  };
}

/* Why, in one line, from the same parts the score used: what makes it worth wanting,
   then the biggest thing in the way. */
export function explainRow(j, me = {}) {
  const { myYears = 0, floorAdj = 0, growth = 0, myLevel = 'entry' } = me;
  const good = [], bad = [];

  if (floorAdj && j.adj) {
    const d = j.adj - floorAdj;
    if (d >= 25000) good.push('pays ' + money(d) + ' over your floor');
    else if (d >= 8000) good.push(money(d) + ' over your floor');
    else if (d <= -8000) bad.push(money(Math.abs(d)) + ' under your floor');
    else good.push('about level with your floor');
  }
  if (j.shared?.length >= 3) good.push('matches you on ' + j.shared.slice(0, 3).join(', '));
  else if (j.shared?.length) good.push('matches on ' + j.shared[0]);
  if (j.compLow) good.push('pay is published, not guessed');

  const gap = j.gap ?? 0;
  if (gap === 1) good.push('a rung up from where you read');
  else if (gap === 0 && j.levelSure) good.push('pitched right at your level');
  if ((j.moveUp ?? 0) >= 80) good.push('fast ladder');
  else if ((j.moveUp ?? 0) <= 45) bad.push('a slow ladder — good pay now, less movement later');


  /* blockers, worst first — only the top one is shown */
  if (j.shortfall >= 2) bad.unshift('wants ' + j.yearsReq + ' years and you have ' + myYears);
  else if (j.shortfall > 0) bad.unshift('asks for ' + j.yearsReq + ' years, just past you');
  if (j.build < 0.7) bad.unshift("it's a software engineering job");
  if (j.clearance) bad.unshift("needs a clearance you don't have");
  if ((j.sel ?? 1) <= 0.45) bad.unshift('this tier hires almost entirely from its own interns');
  if (j.ageDays > 120) bad.push('open four months, so it may be filled or evergreen');

  const lead = good.slice(0, 2).join(', ');
  const block = bad[0];
  if (!lead && !block) return '';
  if (!block) return cap(lead) + '.';
  if (!lead) return cap(block) + '.';
  return cap(lead) + ' — but ' + block + '.';
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const money = (n) => "$" + Math.round(Number(n) / 1000) + "k";

/* ---------------- how much you would like it ----------------
   Measured against the person, not against constants: pay next to the offer they
   already have, and what the job shares with their resume. */

const BRAND = { quant: 1, bigtech: 1, consulting: .8, financial: .6, enterprise: .5 };
const LADDER = { consulting: 5, quant: 5, bigtech: 4, financial: 3, enterprise: 3 };

/* How much it would move a career, which is not the same as how good it is today. */
export function scoreGrowth(job, me = {}) {
  const ladder = (LADDER[job.cat] ?? 3) / 5;
  const gap = me.myLevel ? LEVEL_ORDER.indexOf(job.level) - LEVEL_ORDER.indexOf(me.myLevel) : 0;
  /* one rung up is the sweet spot: real stretch, still reachable. Sideways is
     fine but teaches less; three rungs up you will not be hired into. */
  const stretch = gap <= -1 ? 0.2 : gap === 0 ? 0.5 : gap === 1 ? 1 : gap === 2 ? 0.7 : 0.35;
  const brand = BRAND[job.cat] ?? 0.5;
  return Math.max(1, Math.min(100, Math.round(ladder * 55 + stretch * 25 + brand * 20)));
}

export function scoreFit(job, me = {}) {
  const { floorAdj = 0, goodPay = 65000 } = me;
  const adj = job.adj;

  let pay = 12;
  if (adj > 0) {
    if (floorAdj > 0) {
      const rel = (adj - floorAdj) / floorAdj;
      pay = Math.round(Math.max(0, Math.min(1, (rel + 0.2) / 0.8)) * 40);
    } else {
      pay = Math.round(Math.max(0, Math.min(1, (adj - goodPay * 0.6) / (goodPay * 0.4))) * 40);
    }
  }

  /* a city with work for both people in the search beats one with work for you */
  const place = job.remote ? 20 : job.city ? 14 : 6, both = job.both ? 6 : 0, match = Math.min(15, 3 + (job.shared?.length || 0) * 3);
  const growthPart = Math.round((scoreGrowth(job, me) / 100) * 18);

  return Math.max(1, Math.min(100, pay + place + both + match + growthPart));
}
