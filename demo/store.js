/* The same store the app has, with nobody behind it: the server's own rules run
   in the page, on a person who doesn't exist. Reload and everything is as it was. */
import { view } from "../server/atlas/view.js";
import { act } from "../server/atlas/act.js";
import { take } from "../server/atlas/mail.js";
import { back, removes, undo as undo_ } from "../server/atlas/undo.js";
import { rank } from "../server/atlas/career.js";
import { find as look_ } from "../server/atlas/find.js";
import { gridView } from "../server/atlas/calendar.js";
import { spendingView } from "../server/atlas/money.js";
import { shape } from "../server/atlas/shape.js";
import { board, furnished, market, trend } from "../test/fixtures/person.mjs";
const p2 = (n) => String(n).padStart(2, "0");
export const today = (d = new Date()) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
export const store = { view: null, at: 0, demo: true };
export class SignedOut extends Error {}
/* ?new opens it the way somebody with a new account sees it: the same file the server makes for them */
const NEW = !!window.DEMO_NEW || new URLSearchParams(location.search).has("new");
let d = NEW ? { settings: { fresh: true } } : structuredClone(furnished(today()));
const jobs = board(today());
/* a check two hours ago, whatever time it is now */
if (!NEW) d.lastSync = new Date(Date.now() - 2 * 36e5).toISOString();
/* two emails that came in this morning */
const early = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return today(x); };
if (!NEW) {
d.mail = { key: "x", last: new Date(Date.now() - 25 * 6e4).toISOString() };
take(d, [{ id: "mail-demo-1", on: early(1), from: "Cedar Point Bank Careers <jobs@cedarpoint.example>", subject: "Application received", text: "We received your application for the UX Designer position at Cedar Point Bank." }, { id: "mail-demo-2", on: today(), from: "Skylark Air Careers <jobs@skylarkair.example>", subject: "Your application to Skylark Air", text: "Unfortunately, we will not be moving forward with your application." }], today());
}
const past = [], ahead = [];
const show = (say, more = {}) => {
  const ranked = rank(d, jobs), v = view(d, { today: today(), tz: new Date().getTimezoneOffset(), ranked });
  store.view = structuredClone({ ...v, you: { name: "sam", bank: !NEW, banks: NEW ? [] : [{ id: "c1", n: "First Example Bank", on: d.simplefin[0].added }], synced: d.lastSync || "", jobsAt: jobs.lastRun || new Date(Date.now() - 36e5).toISOString(), asks: false, feed: false, claude: { on: false, last: "", money: false }, employers: { known: 9120, live: 640, left: 3870, reading: 712, at: today() } }, build: "", say, ...more });
  store.at = Date.now();
  return store.view;
};
const soon = (ms = 40) => new Promise((r) => setTimeout(r, ms));
export const load = async () => show();
export const send = async (action) => {
  await soon();
  const next = structuredClone(d), say = act(next, action, today(), { jobs: action.type === "apply" ? rank(next, jobs).mine : undefined });
  next._rev = (next._rev || 0) + 1;
  const ops = back(d, next), id = String(Math.random());
  past.push({ id, ops }); ahead.length = 0;
  d = next;
  return show(say, { undo: id, gone: removes(action) });
};
const turn = (from, to, word, name) => async (id) => {
  await soon();
  const i = id ? from.findIndex((x) => x.id === id) : from.length - 1;
  if (i < 0) throw new Error(`Nothing to ${name}.`);
  const next = structuredClone(d); undo_(next, from[i].ops, word.toLowerCase()); from.splice(i, 1);
  const k = String(Math.random()); to.push({ id: k, ops: back(d, next) }); d = next;
  return show(word, { [to === past ? "undo" : "redo"]: k });
};
export const undo = turn(past, ahead, "Undone", "undo"), redo = turn(ahead, past, "Redone", "redo");
export const newKey = async () => real();
export const look = load;
export const sync = async () => { await soon(700); d.lastSync = new Date().toISOString(); show(); return { newTx: 0 }; };
const real = () => { throw new Error("That part only works in the real app."); };
export const call = async (m, path) => (path === "atlas/resume" ? { text: String(d.career?.settings?.resume || "") } : real());
export const question = call;
export const monthOf = async (m) => { await soon(); return structuredClone(spendingView(shape(d), today(), m)); };
export const daysOf = async (m) => { await soon(); return structuredClone(gridView(shape(d), today(), m)); };
export const find = async (q) => look_(d, q, today());
export const report = () => {};
export const prices = async (l) => { await soon(300); return Object.fromEntries(l.map((s) => [s, market[s] ? { q: { name: market[s][0], price: market[s][1], prevClose: market[s][2] }, h: { closes: trend(s), pct6m: market[s][3] } } : { q: null, h: null }])); };
/* any address will do, and it is somewhere near the others */
export const locate = async (where) => { await soon(500); let h = 0; for (const x of where) h = (h * 31 + x.charCodeAt(0)) % 9973; return { found: true, lat: 45.4 + (h % 97) / 400, lon: -122.8 + (h % 89) / 300, label: where }; };
export const route = async (a, b) => { const km = Math.round(Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 94) * 13) / 10; return { km, minutes: Math.round(4 + km * 1.1), driving: true }; };
/* a link out of this page has nowhere to go here */
addEventListener("click", (e) => { const a = e.target.closest?.('a[href^="/"]'); if (a) { e.preventDefault(); e.stopPropagation(); window.dispatchEvent(new CustomEvent("atlas-say", { detail: "That opens in the real app" })); } }, true);
