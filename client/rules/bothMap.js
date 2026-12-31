/* Joining the two searches: which cities have real openings for both of you.
   Pure, so the map, the list and the tests all read one answer. */
import { metroOf } from "../../server/places.js";

const DAY = 86400000;
/* A pasted posting never says it closed, so it ages out instead of holding a city up. */
export const MAX_AGE = 60;
export const stillOpen = (jobs, today = new Date()) => (jobs || []).filter((j) => {
  const t = Date.parse(j.posted || j.seen || "");
  return !Number.isFinite(t) || (today - t) / DAY <= MAX_AGE;
});

/* mine and theirs: postings that already passed each search. Remote work counts
   everywhere, so it is said beside the cities instead of filling every one. */
export function buildCities({ cities, mine, theirs, tracked = [] }) {
  const names = cities.map((c) => c.name), known = new Map();
  /* a thousand postings come from a hundred places */
  const metro = (loc) => { if (!known.has(loc)) known.set(loc, metroOf(loc, names)); return known.get(loc); };
  const row = Object.fromEntries(cities.map((c) => [c.name, { ...c, mine: [], theirs: [], tracked: [] }]));
  let remote = 0; const elsewhere = [];
  for (const j of mine) {
    if (j.remote) { remote++; continue; }
    const m = metro(j.location);
    if (m) row[m].mine.push(j);
  }
  for (const j of theirs) {
    const m = metro(j.location);
    if (m) row[m].theirs.push(j); else elsewhere.push(j);
  }
  for (const a of tracked) { const m = metro(a.city); if (m) row[m].tracked.push(a); }
  const out = Object.values(row).map((c) => {
    const best = c.mine.reduce((b, j) => ((j.adj || 0) > (b?.adj || 0) ? j : b), null);
    const kind = c.mine.length && c.theirs.length ? "both" : c.theirs.length ? "theirs" : c.mine.length ? "mine" : "none";
    return { ...c, best, kind, permanent: c.theirs.filter((j) => !j.seasonal).length };
  });
  const rank = { both: 0, theirs: 1, mine: 2, none: 3 };
  out.sort((a, b) => rank[a.kind] - rank[b.kind] || (b.permanent - a.permanent) || (b.best?.adj || 0) - (a.best?.adj || 0) || a.col - b.col);
  return { cities: out, remote, elsewhere };
}
