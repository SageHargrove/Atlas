/* What every change is checked with. A person sees the words in here, so they
   say what to do about it. */
import crypto from "crypto";
import { cents, isDay } from "../days.js";

export const no = (msg, status = 400) => { throw Object.assign(new Error(msg), { status, mine: true }); };
export const id = () => crypto.randomUUID().slice(0, 13);
export const text = (v, max, what) => { const s = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max); return s || no("Write " + what + " first."); };
export const optional = (v, max) => String(v ?? "").trim().slice(0, max);
export const day = (v) => (isDay(v) ? v : no("Pick a date."));
/* "$1,050" and "1050.00" are the same number to whoever typed it */
export const plain = (v) => cents(String(v ?? "").replace(/[$,%\s]/g, ""));
export const money = (v, max = 1e6) => { const n = plain(v); return n > 0 && n <= max ? n : no("Enter an amount."); };
export const between = (v, lo, hi) => Math.max(lo, Math.min(hi, plain(v)));
export const list = (o, k) => (!Array.isArray(o[k]) ? (o[k] = []) : o[k].includes(null) ? (o[k] = o[k].filter(Boolean)) : o[k]);
export const obj = (o, k) => (o[k] && typeof o[k] === "object" && !Array.isArray(o[k]) ? o[k] : (o[k] = {}));
/* ids have been numbers in some imports, and come back from a page as words */
const same = (y, x) => x != null && y?.id != null && String(y.id) === String(x);
export const find = (l, x) => l.find((y) => same(y, x)) || no("That item no longer exists. Refresh the page.", 404);
export const drop = (o, k, x) => { find(list(o, k), x); o[k] = o[k].filter((y) => !same(y, x)); };
/* lists people add to by hand stay within reason, because the whole file is
   rewritten on every save */
export const room = (l, max) => (l.length < max ? l : no("That list is full. Remove something first."));
export const link = (v) => { const u = optional(v, 500); return /^https?:\/\//i.test(u) ? u : ""; };
