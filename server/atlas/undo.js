/* Taking a change back. Every change is compared with what was there before, and
   what is kept is only the difference, so undoing one thing leaves whatever
   happened since alone: a bank sync in between, or another screen. If the very
   thing you want back has been changed again, it says so and touches nothing.
   Pure: two versions of the file in, a short list of steps out. */
import { no } from "./act/tools.js";

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const thing = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
/* a list where everything has its own id can be mended one entry at a time */
const named = (l) => Array.isArray(l) && l.every((x) => thing(x) && x.id != null) && new Set(l.map((x) => String(x.id))).size === l.length;
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export function back(was, now, at = [], out = []) {
  if (same(was, now)) return out;
  if (named(was) && named(now) && (was.length || now.length)) {
    const A = new Map(was.map((x, i) => [String(x.id), i])), B = new Map(now.map((x) => [String(x.id), x]));
    for (const id of B.keys()) if (!A.has(id)) out.push({ at, id, k: "out" });
    was.forEach((x, i) => { const y = B.get(String(x.id)); if (!y) out.push({ at, id: String(x.id), k: "in", i, was: copy(x) }); else back(x, y, [...at, { id: String(x.id) }], out); });
    return out;
  }
  if (thing(was) && thing(now)) { for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) if (at.length || k !== "_rev") back(was[k], now[k], [...at, k], out); return out; }
  out.push({ at, k: "set", was: copy(was), now: copy(now) });
  return out;
}

const step = (o, k) => (o == null ? undefined : typeof k === "object" ? (Array.isArray(o) ? o.find((x) => String(x?.id) === k.id) : undefined) : Object.hasOwn(o, k) ? o[k] : undefined);
/* doing it again is the same walk the other way, over the difference the undo made */
export function undo(d, ops, word = "undone") {
  const gone = () => no(`That changed since, so it can't be ${word}.`, 409), go = [];
  /* look at all of it first: half an undo is worse than none */
  for (const o of ops) {
    const list = o.k !== "set", path = list ? o.at : o.at.slice(0, -1), last = o.at.at(-1), on = path.reduce(step, d);
    if (list) {
      if (!Array.isArray(on)) { if (o.k === "in" && on === undefined) { const up = path.slice(0, -1).reduce(step, d); if (up) { up[path.at(-1)] = []; go.push([o, up[path.at(-1)]]); continue; } } gone(); }
      if (o.k === "in" && on.some((x) => String(x?.id) === o.id)) gone();
      go.push([o, on]);
    } else { if (on == null || typeof last === "object" || !same(step(on, last), o.now)) gone(); go.push([o, on, last]); }
  }
  for (const [o, on, last] of go) {
    if (o.k === "in") on.splice(Math.min(o.i, on.length), 0, copy(o.was));
    else if (o.k === "out") { const i = on.findIndex((x) => String(x?.id) === o.id); if (i >= 0) on.splice(i, 1); }
    else if (o.was === undefined) delete on[last];
    else on[last] = copy(o.was);
  }
}
/* what is worth offering to take back on the spot: something went away */
export const removes = (a) => /^drop|^hideJob$/.test(a?.type || "") || !!a?.over || (a?.type === "queue" && a.state === "gone");
