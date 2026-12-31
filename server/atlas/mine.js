/* What makes it somebody's own: which pages there are, and what the job search
   looks for. An account that never touched any of it has all of them. Pure. */
import { isKind, KIND_LABELS } from "../../client/rules/kinds.js";
import { no, obj, optional } from "./act/tools.js";

export const PLACES = { money: "Finances", career: "Career", projects: "Projects", calendar: "Calendar" };

/* an account made since there was a choice, and nothing chosen yet */
export const fresh = (d) => !Object.keys(d).some((k) => k !== "_rev" && d[k] !== undefined) || !!d.settings?.fresh;
export function mineView(d) {
  const P = d.settings?.places || {};
  return { fresh: fresh(d) && !d.settings?.chosen, places: Object.entries(PLACES).map(([id, n]) => ({ id, n, off: !!P[id]?.off })) };
}

/* The kinds of work somebody picked. Nobody starts with any. */
export const kindsOf = (S) => (Array.isArray(S?.jobFamilies) ? S.jobFamilies : []).filter(isKind);
/* Someone else's search beside yours, if you want one. */
export function partnerOf(d) {
  const p = d.career?.settings?.partner, kinds = (Array.isArray(p?.kinds) ? p.kinds : []).filter(isKind);
  return { on: !!p?.on && kinds.length > 0, name: String(p?.name || "your partner"), kinds };
}

export const mineActs = {
  place(d, a) {
    const id = Object.hasOwn(PLACES, String(a.id)) ? a.id : no("Which page?"), s = obj(d, "settings"), P = obj(s, "places"), p = obj(P, id);
    if (a.off !== undefined) {
      if (a.off && Object.keys(PLACES).filter((k) => k !== id && !P[k]?.off).length < 2) no("Keep at least two pages.");
      p.off = !!a.off;
    }
    s.chosen = true;
  },
  claudeMoney(d, a) { obj(d, "claude").money = !!a.on; return a.on ? "Claude can see bills and balances" : "Claude can't see money"; },
  chosen(d) { obj(d, "settings").chosen = true; },
};
/* the part of the job search that is about where, and about somebody else */
export function lookMore(s, a, names) {
  if (Array.isArray(a.cities)) s.onlyCities = names.filter((n) => a.cities.includes(n));
  if (a.partner && typeof a.partner === "object") {
    const kinds = KIND_LABELS.map(([k]) => k).filter((k) => (Array.isArray(a.partner.kinds) ? a.partner.kinds : []).includes(k));
    if (a.partner.on && !kinds.length) no("Pick at least one job type for them.");
    s.partner = { on: !!a.partner.on, name: optional(a.partner.name, 24) || "your partner", kinds };
  }
}
