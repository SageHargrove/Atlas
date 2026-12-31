/* Cities, pay and what an offer is worth. Pure, and shared by the screens and the
   server. */

/* Bigger US cities and what living there costs, where 100 is the average. Only a
   start: a list saved with an account is used instead of this one. */
export const DEFAULT_CITIES = [
  { name: "Albuquerque", col: 92 }, { name: "Arlington VA", col: 145 }, { name: "Atlanta", col: 99 }, { name: "Austin", col: 103 },
  { name: "Baltimore", col: 106 }, { name: "Bay Area", col: 180 }, { name: "Birmingham", col: 85 }, { name: "Boise", col: 103 },
  { name: "Boston", col: 148 }, { name: "Buffalo", col: 91 }, { name: "Charlotte", col: 98 }, { name: "Chicago", col: 107 },
  { name: "Cincinnati", col: 91 }, { name: "Cleveland", col: 89 }, { name: "Colorado Springs", col: 102 }, { name: "Columbia SC", col: 89 },
  { name: "Columbus", col: 92 }, { name: "DFW", col: 98 }, { name: "Dallas", col: 99 }, { name: "Denver", col: 111 },
  { name: "Des Moines", col: 88 }, { name: "Detroit", col: 91 }, { name: "El Paso", col: 87 }, { name: "Fort Wayne", col: 84 },
  { name: "Fort Worth", col: 96 }, { name: "Fresno", col: 100 }, { name: "Greensboro", col: 90 }, { name: "Houston", col: 94 },
  { name: "Indianapolis", col: 92 }, { name: "Jacksonville", col: 93 }, { name: "Kansas City", col: 92 }, { name: "Knoxville", col: 89 },
  { name: "Las Vegas", col: 102 }, { name: "Little Rock", col: 86 }, { name: "Los Angeles", col: 148 }, { name: "Louisville", col: 91 },
  { name: "Memphis", col: 85 }, { name: "Miami", col: 117 }, { name: "Milwaukee", col: 95 }, { name: "Minneapolis", col: 100 },
  { name: "Nashville", col: 100 }, { name: "New Orleans", col: 93 }, { name: "New York", col: 168 }, { name: "Oklahoma City", col: 86 },
  { name: "Omaha", col: 90 }, { name: "Orlando", col: 99 }, { name: "Philadelphia", col: 104 }, { name: "Phoenix", col: 104 },
  { name: "Pittsburgh", col: 93 }, { name: "Portland", col: 116 }, { name: "Providence", col: 112 }, { name: "Raleigh", col: 99 },
  { name: "Richmond", col: 97 }, { name: "Rochester", col: 92 }, { name: "Sacramento", col: 118 }, { name: "Salt Lake City", col: 108 },
  { name: "San Antonio", col: 91 }, { name: "San Diego", col: 144 }, { name: "Seattle", col: 150 }, { name: "Spokane", col: 99 },
  { name: "St. Louis", col: 88 }, { name: "Tampa", col: 97 }, { name: "Toledo", col: 84 }, { name: "Tucson", col: 93 },
  { name: "Tulsa", col: 85 }, { name: "Washington DC", col: 140 }, { name: "Wichita", col: 84 },
];

/* What a job search starts from when nothing has been set. */
export const CAREER_DEFAULTS = { goodPay: 65000, remoteCol: 95, resume: "", cities: DEFAULT_CITIES };

/* The city a line of text means: the name exactly, or the name as whole words in it.
   "York" is not New York, and "LA" is not somewhere inside Dallas. */
export function cityMatch(city, cities) {
  if (!city) return null;
  const c = city.trim().toLowerCase();
  if (c.length < 3) return null;
  const exact = cities.find((x) => x.name.toLowerCase() === c);
  if (exact) return exact;
  const word = (hay, needle) => new RegExp("(^|[^a-z])" + needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z]|$)").test(hay);
  return cities.find((x) => x.name.length >= 4 && word(c, x.name.toLowerCase())) || null;
}

/* Professional years, counted from the resume's own date ranges. Internships
   count — they are real experience — but three summers is not three years, so
   overlapping and part-year stints are summed by month, not by row. */
export function yearsFromResume(text) {
  const t = String(text || "");
  const MON = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
  const re = new RegExp(
    "(" + MON + ")?\\.?\\s*(20\\d{2})\\s*(?:[–—−-]|\\bto\\b)\\s*(?:(" + MON + ")?\\.?\\s*(20\\d{2})|present|current|now)", "gi");
  const mi = (s) => ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(String(s || "").slice(0, 3).toLowerCase());
  const now = new Date();
  const spans = [];
  let m;
  while ((m = re.exec(t))) {
    /* A degree's four years is not work experience, and a length cap can't tell
       them apart — a 44-month degree looks exactly like a 44-month job. The
       line it sits on can. */
    const lineStart = t.lastIndexOf("\n", m.index) + 1;
    let lineEnd = t.indexOf("\n", m.index);
    if (lineEnd === -1) lineEnd = t.length;
    const line = t.slice(lineStart, lineEnd);
    if (/\b(universit|college|b\.?s\.?\b|b\.?a\.?\b|m\.?s\.?\b|bachelor|master|ph\.?d|degree|gpa|coursework|graduat|school|academy|minor in|honors)\b/i.test(line)) continue;

    const y1 = Number(m[2]), m1 = Math.max(0, mi(m[1]));
    const ongoing = !m[4];
    const y2 = ongoing ? now.getFullYear() : Number(m[4]);
    const m2 = ongoing ? now.getMonth() : Math.max(0, mi(m[3]));
    const a = y1 * 12 + m1, b = y2 * 12 + m2;
    if (b > a && b - a <= 60) spans.push([a, b]);
  }
  if (!spans.length) return 0;
  spans.sort((x, y) => x[0] - y[0]);
  let months = 0, cur = spans[0].slice();
  for (const s of spans.slice(1)) {
    if (s[0] <= cur[1]) cur[1] = Math.max(cur[1], s[1]);   // overlapping stints aren't additive
    else { months += cur[1] - cur[0]; cur = s.slice(); }
  }
  months += cur[1] - cur[0];
  return Math.round((months / 12) * 10) / 10;
}


/* ---------------- what an offer is actually worth ----------------
   A base salary is not an offer: a pension, a match and cheap insurance can be worth
   more than a bigger number without them. And a pension that never vests is worth
   nothing. Everything is a year's worth, in today's dollars. */

/* Employee-only medical is roughly this per year at market; a plan that costs
   you less than that is worth the difference. */
export const MARKET_PREMIUM = 6600;

export function offerValue(o = {}) {
  const base = Number(o.base ?? o.comp) || 0;
  if (!base) return null;
  const legacyExtras = o.base == null && o.extrasPct ? base * (Number(o.extrasPct) / 100) : 0;
  const bonus = base * ((Number(o.bonusPct) || 0) / 100) + legacyExtras;
  /* a match is real money, and it costs you the part you have to put in to get it */
  const match = base * ((Number(o.matchPct) || 0) / 100);
  const matchNeeds = Number(o.matchNeedsPct) || 0;
  /* a pension only counts if you will still be there when it vests */
  const vests = o.pensionPct > 0 && (Number(o.stayYears) || 0) >= (Number(o.vestYears) || 0);
  const pension = vests ? base * ((Number(o.pensionPct) || 0) / 100) : 0;
  const pensionForfeited = !vests && o.pensionPct > 0 ? base * (Number(o.pensionPct) / 100) : 0;
  /* a legacy lump already covered benefits; don't credit insurance twice */
  const insurance = legacyExtras ? 0
    : Math.max(0, (Number(o.marketPremium) || MARKET_PREMIUM) - (Number(o.premiumPaid) || 0));
  /* PTO above the two-week norm is real compensation: days you are paid for
     and not working. Below it, real cost. */
  const ptoDelta = ((Number(o.ptoDays) || 10) - 10) * (base / 260);
  const other = Number(o.otherValue) || 0;

  const total = base + bonus + match + pension + insurance + ptoDelta + other;
  const col = Number(o.col) || 100;
  return {
    base, bonus, match, matchNeeds, pension, pensionForfeited, insurance, ptoDelta, other,
    matchCost: base * (matchNeeds / 100),
    total: Math.round(total),
    adjusted: Math.round(total / (col / 100)),
    vests,
    /* what a competing offer needs to beat this, in ITS own market */
    parts: [
      ["Base", base], ["Bonus target", bonus], ["401k match", match],
      ["Pension", pension], ["Insurance vs market", insurance],
      ["PTO vs 10 days", ptoDelta], ["Other", other],
    ].filter(([, v]) => Math.abs(v) >= 1),
  };
}
