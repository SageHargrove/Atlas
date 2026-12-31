/* The data file has been written by every version of Atlas there has been, by
   imports, and by hand once or twice. This hands the screens the same file with
   lists that are lists and words that are words, so an odd entry costs you that
   entry and not the whole place. What is already fine is passed along as it is,
   and nothing in here is ever saved. */
const T = "words", D = "a day";
/* steps of a plan are ticked off by their position, so an odd one keeps its seat */
const seated = (s) => ({ seated: s });
/* a payment without a day cannot be put anywhere, so it is left out */
const dated = (s) => ({ dated: s });
const SHAPE = {
  accounts: [{ name: T, type: T }],
  cats: [{ name: T }],
  txns: dated({ date: D, kind: T, note: T }),
  recurring: [{ name: T }],
  goals: [{ name: T }],
  purchases: [{ name: T }],
  history: dated({ date: D, by: {} }),
  events: dated({ date: D, time: T, title: T, course: T }),
  simplefin: [{ institution: T }],
  claude: { key: T, last: T },
  mail: { seen: [T], log: [{ id: T, on: D, co: T, k: T }] },
  settings: { lifeEvents: dated({ date: D, text: T }), places: { money: { n: T }, career: { n: T }, projects: { n: T }, calendar: { n: T } } }, paid: {}, cuts: {},
  tax: { sources: [{ label: T, type: T }] },
  invest: { holdings: [{ symbol: T }], watch: [T] },
  career: {
    apps: [{ company: T, role: T, status: T, city: T, dateApplied: T, nextDate: T, nextNote: T }],
    settings: {
      resume: T, resumes: [{ label: T, text: T }], wins: [{ text: T, date: T }], certs: [{ name: T, code: T, status: T, examDate: T, passedDate: T }], cities: [{ name: T }], floorOffer: { company: T, city: T },
      applyQueue: [{ company: T, title: T, location: T, url: T, state: T, note2: T }], applyProfile: {}, pasted: [{ title: T, company: T, location: T }], jobFamilies: [T], onlyCities: [T], partner: { name: T, kinds: [T] }, excludeWords: [T], dismissed: [T],
    },
  },
  work: {
    projects: [{ name: T, status: T, repo: T, next: T, tracks: seated({ name: T, items: seated({}) }) }],
    goals: [{ t: T, date: T }], ideas: [{ t: T, projectId: T }], launchpad: [{ text: T }], asks: [{ q: T, why: T }], repos: [T], later: {},
    sessions: { repos: [{ repo: T, branches: [{ branch: T, lastCommit: T }], commits: [{ sha: T, t: T }], specs: [{ n: T, sha: T, left: [T] }] }] },
  },
  life: { trips: [{ n: T, todo: [{ t: T }] }], nights: [{ t: T }], birthdays: [{ n: T, md: T, gift: T }], habits: [{ n: T, days: {} }], shelf: [{ t: T, k: T }], upkeep: [{ n: T }] },
  housing: { works: [{ name: T, address: T, label: T }], options: [{ name: T, address: T, label: T, notes: T, legs: [{}] }] },
  cars: { current: { year: T, make: T, model: T }, budget: {}, prefs: { brands: [T], models: [T] }, options: [{ year: T, make: T, model: T, trim: T, location: T, notes: T }] },
};
const DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?=$|T)/;
const thing = (v) => v !== null && typeof v === "object" && !Array.isArray(v), word = (v) => typeof v === "string" || typeof v === "number", placed = (v) => thing(v) && DAY.test(v.date);

/* the same list if every entry was fine, so thousands of payments cost nothing */
function each(l, s) {
  let out = l;
  for (let i = 0; i < l.length; i++) { const x = fit(l[i], s); if (x !== l[i]) { if (out === l) out = l.slice(); out[i] = x; } }
  return out;
}
function fit(v, s) {
  if (s === T) return typeof v === "string" ? v : word(v) ? String(v) : "";
  if (s === D) return DAY.test(v) ? v.slice(0, 10) : "";
  if (s.dated) return Array.isArray(v) ? each(v.every(placed) ? v : v.filter(placed), s.dated) : [];
  if (s.seated) return Array.isArray(v) ? each(v, s.seated) : [];
  if (Array.isArray(s)) { const ok = s[0] === T ? word : thing; return Array.isArray(v) ? each(v.every(ok) ? v : v.filter(ok), s[0]) : []; }
  if (!thing(v)) return {};
  let out = v;
  for (const k in s) {
    /* what nobody has used yet stays missing: some screens tell "none" from "never" */
    const x = v[k] == null && s[k] !== T ? undefined : fit(v[k], s[k]);
    if (x !== v[k]) { if (out === v) out = { ...v }; out[k] = x; }
  }
  return out;
}
const done = new WeakSet();
export function shape(d) {
  if (thing(d) && done.has(d)) return d;
  /* always a new top: what came in can still change after it was looked over */
  const out = { ...fit(d, SHAPE) };
  done.add(out);
  return out;
}
