/* Project-deck logic, brought over from Forge with its rules intact.

   How far along a thing is: an empty track is 0% and not 100%, a done item
   counts only its own weight, and the headline is the FIRST unfinished track,
   because "72% to MVP" is a plan and "100% of v2" is a memory. */
export const EMPTY_WORK = { projects: [], goals: [], notes: [], usage: [], launchpad: [], repos: [], resetDow: 0, sessions: null };

export function trackPct(track) {
  let total = 0, done = 0;
  for (const it of track?.items || []) { const w = Number(it.w) > 0 ? Number(it.w) : 1; total += w; if (it.done) done += w; }
  return total ? Math.round((done / total) * 100) : 0;
}
export function headline(p) {
  const tr = p?.tracks || [];
  for (const t of tr) { const pct = trackPct(t); if (pct < 100) return { track: t.name, pct }; }
  return tr.length ? { track: tr[tr.length - 1].name, pct: 100 } : { track: null, pct: 0 };
}
export function shares(projects) {
  const act = projects.filter((p) => p.status === "active"), sum = act.reduce((s, p) => s + (Number(p.alloc) || 0), 0);
  return Object.fromEntries(act.map((p) => [p.id, sum > 0 ? Math.round(((Number(p.alloc) || 0) / sum) * 100) : Math.round(100 / act.length)]));
}
/* Is this week's limit going to last. Readings before the latest drop belong
   to an earlier week; mixing them in makes the burn rate negative. */
export function pace(usage, resetDow, now = new Date()) {
  let pts = (usage || []).map((c) => ({ t: Date.parse(c.at || c.date), pct: Number(c.pct) })).filter((c) => Number.isFinite(c.t) && Number.isFinite(c.pct)).sort((a, b) => a.t - b.t);
  if (!pts.length) return { state: "unknown", note: "Type what your usage page says to start tracking." };
  for (let i = pts.length - 1; i > 0; i--) if (pts[i].pct < pts[i - 1].pct) { pts = pts.slice(i); break; }
  const last = pts[pts.length - 1], left = ((Number(resetDow) - now.getDay()) + 7) % 7 || 7;
  if (pts.length < 2) return { state: last.pct >= 90 ? "hot" : "ok", pct: last.pct, note: last.pct + "% used, about " + left + "d to reset. One more reading shows the pace." };
  const perDay = (last.pct - pts[0].pct) / Math.max((last.t - pts[0].t) / 86400000, 0.25);
  if (perDay <= 0) return { state: "ok", pct: last.pct, note: last.pct + "% used, not moving." };
  const lasts = (100 - last.pct) / perDay, spare = Math.round(100 - last.pct - perDay * left);
  return lasts < left ? { state: "hot", pct: last.pct, note: "At " + Math.round(perDay) + "% a day it runs out in about " + Math.max(1, Math.round(lasts)) + "d, " + left + "d before reset." }
    : { state: "ok", pct: last.pct, note: "On pace, with about " + Math.max(0, spare) + "% unused at reset. Room to run more." };
}

