/* Finding employers without anybody typing them in.

   Most companies rent their careers page from a handful of vendors, so every one
   of them sits at a predictable address: boards.greenhouse.io/<company>. Common
   Crawl, a public nonprofit copy of the web, keeps an index of the addresses it
   has seen. Asking it for everything under those vendors gives thousands of
   employers, and it is asked again every month, so new ones turn up by themselves.

   Being listed isn't being useful. Each sweep looks through a few hundred nobody
   has looked at yet and remembers what kinds of work each one has. The ones with a
   kind somebody here is looking for join the regular poll. The rest get another look now and then, since a
   company with nothing open today may have something in the spring. */
import fs from "fs";
import path from "path";

const CC = "https://index.commoncrawl.org/", UA = "atlas-job-finder/1.0 (personal job search; self-hosted)";
/* where each vendor keeps its boards */
export const PLACES = ["boards.greenhouse.io/*", "job-boards.greenhouse.io/*", "jobs.lever.co/*", "jobs.ashbyhq.com/*", "jobs.smartrecruiters.com/*", "apply.workable.com/*", "*.recruitee.com", "*.applytojob.com", "*.myworkdayjobs.com"];
const MONTH = 30, AGAIN = 45, LOOKS = 500, LIVE = 1500, PAGES = 60, LINES = 4e6;
/* addresses under a vendor that are the vendor's own */
const NOT = new Set(["embed", "www", "api", "app", "jobs", "job", "careers", "static", "assets", "cdn", "robots", "favicon", "sitemap", "j", "help", "support", "blog", "go", "info", "status", "docs", "login", "search", "users", "oneclick-ui", "demo", "test", "sandbox", "example", "leverdemo", "undefined", "null"]);

export const keyOf = (b) => (b.kind === "workday" ? [b.kind, b.tenant, b.wd, b.site] : [b.kind, b.token]).join(":");
export function boardOf(key) {
  const [kind, a, wd, site] = String(key).split(":");
  return kind === "workday" ? { kind, tenant: a, wd, site } : { kind, token: a };
}
/* every board named in a page of addresses, once */
export function boardsIn(text, { parse, clean }) {
  const out = new Set();
  for (const m of String(text).matchAll(/https?:\/\/[^\s"\\]+/g)) {
    const u = m[0], f = /greenhouse\.io\/embed\/[^?]*\?(?:.*&)?for=([\w-]+)/i.exec(u), b = f ? { kind: "greenhouse", token: f[1].toLowerCase() } : parse(u);
    const name = b && String(b.token || b.tenant).toLowerCase();
    if (!b || NOT.has(name) || name.length < 2 || /\.(txt|xml|ico|js|css|png)$/.test(name) || (b.site && /^(wday|robots|login|en-?us)$/i.test(b.site))) continue;
    if (clean({ ...b, company: name })) out.add(keyOf(b));
  }
  return out;
}
/* "acme-health" and "acmehealthinc" are somebody's name, near enough, until the board says better */
export const nameFrom = (t) => String(t).replace(/([a-z])(inc|llc|careers)$/i, "$1").replace(/[-_.]+/g, " ").trim().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/* ---------- what is remembered ---------- */
let FILE = "", mem = null;
export function initBoards(dir) { FILE = path.join(dir, "boards.json"); mem = null; }
const read = () => { if (mem) return mem; try { mem = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { mem = null; } if (!mem || typeof mem.b !== "object") mem = { at: "", b: {} };
  /* boards last looked at before kinds were counted get looked at again */
  for (const v of Object.values(mem.b)) if ((v.n || v.z) && !v.k) { delete v.day; delete v.n; delete v.z; }
  return mem; };
const save = () => { if (!FILE) return; fs.writeFileSync(FILE + ".tmp", JSON.stringify(mem), { mode: 0o600 }); fs.renameSync(FILE + ".tmp", FILE); };
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/* How many openings a board has of the kinds asked for. */
const has = (v, want) => Object.entries(v.k || {}).reduce((s, [k, n]) => s + (want.has(k) ? n : 0), 0);
/* the ones worth reading, most of it first */
export function liveBoards(want) {
  const out = [];
  for (const [k, v] of Object.entries(read().b)) { const n = has(v, want); if (n > 0) out.push([n, { ...boardOf(k), company: v.name || nameFrom(k.split(":")[1]), cat: "enterprise", found: true }]); }
  return out.sort((a, b) => b[0] - a[0]).slice(0, LIVE).map((x) => x[1]);
}
export function boardStats(want = new Set()) {
  const all = Object.values(read().b), left = all.filter((v) => !v.day).length;
  return { known: all.length, live: all.filter((v) => has(v, want) > 0).length, left, at: read().at || null, trouble: read().trouble || "" };
}

/* ---------- asking the index ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function text(url, get) {
  /* it is a free service that says "slow down" often, so it is asked slowly */
  for (let i = 0; ; i++) {
    const r = await get(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(90000) }).catch((e) => ({ ok: false, status: 0, why: e.message }));
    if (r.ok) return r.text();
    if (r.status === 404) return "";
    if (i >= 3) throw new Error("the web index said " + (r.status || r.why));
    await sleep(gap * (i + 1) * 8);
  }
}
let gap = 1500;
export async function refresh(today, tools, { get = fetch, pause } = {}) {
  if (pause !== undefined) gap = pause;
  const m = read(); if (m.at && days(m.at, today) < MONTH) return { skipped: true };
  const l = JSON.parse(await text(CC + "collinfo.json", get)), api = l[0]?.["cdx-api"];
  if (!/^https:\/\/index\.commoncrawl\.org\/[\w-]+$/.test(api || "")) throw new Error("the web index has moved");
  let added = 0, bad = "", good = 0;
  for (const place of PLACES) {
    const q = `${api}?url=${encodeURIComponent(place)}&output=json&fl=url`;
    try {
      const pages = Math.min(PAGES, Number(/"pages"\s*:\s*(\d+)/.exec(await text(q + "&showNumPages=true", get))?.[1]) || 1);
      for (let p = 0; p < pages; p++) {
        for (const k of boardsIn((await text(`${q}&page=${p}`, get)).slice(0, LINES), tools)) if (!m.b[k]) { m.b[k] = {}; added++; }
        good++;
        await sleep(gap);
      }
    } catch (e) { bad = e.message; }
    save();
  }
  /* a month off only if it mostly worked; otherwise the next sweep tries again */
  if (good) m.at = today;
  m.trouble = good ? "" : bad;
  save();
  return { added, known: Object.keys(m.b).length, ...(bad ? { trouble: bad } : {}) };
}

/* ---------- looking through them ---------- */
/* titles is what one board has open: [{ title, location }], with the name it goes by;
   kind says what sort of work one of them is, or nothing */
export async function explore(today, { titles, kind, skip = new Set() }, { looks = LOOKS, at_once = 4, pause = 250, until = Infinity } = {}) {
  const m = read(), todo = [], again = [];
  for (const [k, v] of Object.entries(m.b)) if (!skip.has(k)) { if (!v.day) todo.push(k); else if (days(v.day, today) >= (v.k ? 14 : AGAIN)) again.push(k); }
  /* a different corner of the list every time, not everything starting with A */
  todo.sort((a, b) => spread(a) - spread(b));
  const l = [...todo.slice(0, looks), ...again.slice(0, Math.max(60, looks - todo.length))]; let i = 0, hits = 0;
  await Promise.all(Array.from({ length: at_once }, async () => {
    while (i < l.length && Date.now() < until) {
      const k = l[i++], v = m.b[k];
      try {
        const r = await titles(boardOf(k)), by = {}; for (const j of r.jobs) { const x = kind(j); if (x) by[x] = (by[x] || 0) + 1; }
        const any = Object.keys(by).length > 0;
        m.b[k] = { day: today, ...(any ? { k: by } : {}), ...(any && r.name ? { name: String(r.name).slice(0, 80) } : {}) };
        if (any) hits++;
      } catch (e) {
        /* gone twice is gone; anything else might be a bad evening */
        if (/-> 404/.test(e.message)) { if (v.miss) delete m.b[k]; else m.b[k] = { day: today, miss: 1 }; }
        else m.b[k] = { ...v, day: today };
      }
      await sleep(pause);
    }
  }));
  save();
  return { looked: i, hits, left: Math.max(0, todo.length - i) };
}
const spread = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return h; };
