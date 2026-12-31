/* What you bring: the resumes, and the things you did that belong on them. */
import { isDay } from "./days.js";

/* one resume used to be all there was, and it is still kept where it was */
export function resumes(S) {
  if (Array.isArray(S.resumes) && S.resumes.length) return S.resumes;
  return (S.resume || "").trim() || S.resumeMeta ? [{ slot: 1, label: "General", text: S.resume || "", meta: S.resumeMeta || null }] : [];
}
export function youView(d) {
  const S = d.career?.settings || {};
  return { resumes: resumes(S).map((r) => ({ slot: r.slot, n: r.label || "Resume " + r.slot, file: r.meta?.name || "", pages: r.meta?.pages || 0, on: r.meta?.uploaded || "", words: String(r.text || "").trim() ? String(r.text).trim().split(/\s+/).length : 0 })),
    wins: (S.wins || []).map((w) => ({ id: w.id, t: String(w.text || "").slice(0, 400), on: isDay(w.date) ? w.date : "" })).sort((a, b) => b.on.localeCompare(a.on)) };
}
