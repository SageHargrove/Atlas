/* The one copy of what the server said. A tap goes out as a small action and
   comes back as the whole picture again, so no screen has to guess what its own
   tap did, and no two screens can disagree. */
const p2 = (n) => String(n).padStart(2, "0");
/* the day where you are, which is not always the day where the server is */
export const today = (d = new Date()) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());

export const store = { view: null, at: 0 };
export class SignedOut extends Error {}

async function ask(method, path, body) {
  let r;
  try {
    r = await fetch("/api/" + path, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Can't reach Atlas right now." + (body ? " Nothing was changed." : ""));
  }
  const j = await r.json().catch(() => ({}));
  /* a wrong password is also a 401, and has its own words */
  if (r.status === 401 && !/^(login|webauthn\/auth|password|account)/.test(path)) throw new SignedOut("You're signed out.");
  if (!r.ok) throw new Error(j.error || "Something went wrong." + (body ? " Nothing was changed." : ""));
  return j;
}
const here = (path) => "atlas" + path + "?day=" + today() + "&tz=" + new Date().getTimezoneOffset();
const keep = (v) => {
  store.view = v;
  store.at = Date.now();
  return v;
};

export const load = async () => keep(await ask("GET", here("")));
/* one at a time and in order: two quick taps must not arrive the wrong way round */
let line = Promise.resolve();
export const send = (action) => (line = line.catch(() => {}).then(async () => keep(await ask("POST", here("/do"), action))));
/* take back one change, or the last one */
const turn = (path) => (id) => (line = line.catch(() => {}).then(async () => keep(await ask("POST", here(path), id ? { id } : {}))));
export const undo = turn("/undo"), redo = turn("/redo");
/* a key for something that can't sign in: your mail script, or your phone's calendar. It is shown once */
export const newKey = async (door, off) => { const r = await ask("POST", here("/key"), { for: door, ...(off ? { off: true } : {}) }); keep(r.view); return r.key; };
export const find = (q) => ask("GET", "atlas/find?day=" + today() + "&q=" + encodeURIComponent(q));
/* a month that is over, by what it went on */
export const monthOf = (m) => ask("GET", "atlas/month?day=" + today() + "&m=" + m);
/* any month of the calendar */
export const daysOf = (m) => ask("GET", "atlas/days?day=" + today() + "&m=" + m);
export const look = async () => keep(await ask("POST", here("/look")));
/* days: how far back to ask the bank, when it is more than what is new */
export const sync = async (days) => {
  const r = await ask("POST", "simplefin/sync", days ? { days } : undefined);
  await load();
  return r;
};
export const call = ask;
/* a question in plain words. past is what was just said, so "and in October?" works */
export const question = (q, past) => ask("POST", "atlas/ask?day=" + today(), { q, past });

/* Prices, and the last six months of them. Asked for once in a while, not every
   time a page is drawn. */
const priced = new Map();
export async function prices(list) {
  const l = [...new Set(list)].slice(0, 12), old = l.filter((x) => !(priced.get(x)?.at > Date.now() - 5 * 60e3));
  if (old.length) {
    const s = encodeURIComponent(old.join(",")), [a, b] = await Promise.all([ask("GET", "quotes?symbols=" + s), ask("GET", "history?symbols=" + s).catch(() => ({}))]);
    for (const x of old) priced.set(x, { at: Date.now(), q: a.quotes?.[x] || null, h: b.history?.[x] || null });
  }
  return Object.fromEntries(l.map((x) => [x, priced.get(x)]));
}
/* where an address is, and how far one place is from another by road */
export async function locate(where) {
  const r = await ask("GET", "geo/geocode?q=" + encodeURIComponent(where));
  if (!r.found) throw new Error("Couldn't find that address. Add the city and state.");
  return r;
}
export const route = (a, b) => ask("GET", "geo/route?" + new URLSearchParams({ flat: a[0], flon: a[1], tlat: b[0], tlon: b[1] }));
/* what went wrong and where, never what was on the page */
export const report = (where, e) => fetch("/api/clientlog", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ where: "new:" + where, message: String(e?.message || e).slice(0, 300), stack: String(e?.stack || "").slice(0, 1200) }) }).catch(() => {});
