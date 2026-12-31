/* The new look's own two endpoints: one that says everything the pages
   show, and one that changes something and says it all again. The screens never
   work a figure out for themselves, so they cannot disagree with each other. */
import crypto from "crypto";
import express from "express";
import rateLimit from "express-rate-limit";
import { getCache } from "../jobs.js";
import { fetchSessions } from "../sessions.js";
import { act } from "./act.js";
import { askPrompt } from "./ask.js";
import { rank } from "./career.js";
import { feed } from "./feed.js";
import { find } from "./find.js";
import { take } from "./mail.js";
import { gridView } from "./calendar.js";
import { spendingView } from "./money.js";
import { shape } from "./shape.js";
import { num, todayFor } from "./days.js";
import { back, removes, undo } from "./undo.js";
import { addLines, answer, lookAt } from "./claude.js";
import { boardStats } from "../boards.js";
import { kindsOf, partnerOf } from "./mine.js";
import { view } from "./view.js";

/* readData, mutateUser and auth belong to index.js, which owns the files. So does
   think, the one way to ask the model anything; it is missing without a key */
export function atlasRoutes({ auth, readData, mutateUser, tokenFor, version, think }) {
  const r = express.Router();
  const limit = (windowMs, n, error) => rateLimit({ windowMs, limit: n, standardHeaders: true, legacyHeaders: false, message: { error } });
  /* one person's ranked openings, kept until the boards or their settings change */
  const kept = new Map();
  const ranked = (uid, d) => {
    const c = getCache(), s = d.career?.settings || {}, { applyQueue, applyProfile, jobsSeenAt, ...rest } = s, key = (c.lastRun || "") + "|" + (c.jobs || []).length + "|" + JSON.stringify(rest);
    const had = kept.get(uid); if (had?.key === key) return had.out;
    const out = rank(d, c); kept.set(uid, { key, out }); if (kept.size > 50) kept.delete(kept.keys().next().value);
    return out;
  };
  const show = (req, d, more = {}) => ({ ...view(d, { today: todayFor(req.query.day), tz: Math.max(-900, Math.min(900, num(req.query.tz))), ranked: ranked(req.userId, d) }),
    you: { name: req.user.username, bank: (d.simplefin || []).length > 0, banks: (d.simplefin || []).map((b) => ({ id: b.id, n: b.institution || "Your bank", on: b.added || "" })), synced: d.lastSync || null, jobsAt: getCache().lastRun || null, employers: { ...boardStats(new Set([...kindsOf(d.career?.settings), ...partnerOf(d).kinds])), reading: Object.values(getCache().sources || {}).filter((s) => s.ok).length }, asks: !!think, feed: !!d.feed?.key, claude: { on: !!d.claude?.key, last: d.claude?.last || "", money: !!d.claude?.money } }, build: version(), ...more });
  const oops = (res, e, what) => { if (e.mine) return res.status(e.status).json({ error: e.message }); console.error("atlas " + what + ":", e.message); res.status(500).json({ error: "Something went wrong. Nothing was changed." }); };

  r.get("/", auth, (req, res) => { try { res.json(show(req, readData(req.userId))); } catch (e) { oops(res, e, "view"); } });

  r.get("/find", auth, limit(60e3, 300, "Too many requests. Try again in a moment."), (req, res) => { try { res.json(find(readData(req.userId), String(req.query.q || "").slice(0, 80), todayFor(req.query.day))); } catch (e) { oops(res, e, "find"); } });

  /* the words on your first resume, for the page to hand to Claude along with a job */
  r.get("/resume", auth, (req, res) => { try { res.json({ text: String(readData(req.userId).career?.settings?.resume || "").slice(0, 12000) }); } catch (e) { oops(res, e, "resume"); } });

  /* what a month that is over came to */
  r.get("/month", auth, limit(60e3, 120, "Too many requests. Try again in a moment."), (req, res) => {
    const m = String(req.query.m || "");
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m)) return res.status(400).json({ error: "Which month?" });
    try { res.json(spendingView(shape(readData(req.userId)), todayFor(req.query.day), m)); } catch (e) { oops(res, e, "month"); }
  });

  /* any month of the calendar, whole weeks of it */
  r.get("/days", auth, limit(60e3, 120, "Too many requests. Try again in a moment."), (req, res) => {
    const m = String(req.query.m || "");
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m)) return res.status(400).json({ error: "Which month?" });
    try { res.json(gridView(shape(readData(req.userId)), todayFor(req.query.day), m)); } catch (e) { oops(res, e, "days"); }
  });

  /* the one thing here that costs money, so it only happens when you press it */
  r.post("/ask", auth, limit(60e3, 10, "Too many questions. Try again in a minute."), async (req, res) => {
    const q = String(req.body?.q || "").trim();
    if (!think) return res.status(404).json({ error: "No API key is set up on this server." });
    if (!q) return res.status(400).json({ error: "Ask something first." });
    try { res.json({ text: String(await think(askPrompt(readData(req.userId), q, todayFor(req.query.day), Array.isArray(req.body.past) ? req.body.past : []), req.userId)).trim() }); }
    catch (e) { console.error("atlas ask:", e.message); res.status(e.status || 500).json({ error: e.status ? e.message : "No answer. Try again." }); }
  });

  /* one tap is one request, and ticking off a list is a burst of them */
  const taps = limit(60e3, 240, "Too many requests. Try again in a moment.");
  /* the last few changes, so any of them can be taken back, and what was taken
     back, so it can be done again. Kept in memory: this is for the slip you just
     made, not for last week */
  const past = new Map(), again = new Map();
  const keep = (m, uid, ops) => { const l = m.get(uid) || [], id = crypto.randomUUID().slice(0, 13); m.set(uid, [...l, { id, ops }].slice(-30)); if (m.size > 50) m.delete(m.keys().next().value); return id; };
  r.post("/do", auth, taps, async (req, res) => {
    try {
      let say = null, d = null, ops = []; const today = todayFor(req.query.day);
      await mutateUser(req.userId, (x) => { const was = structuredClone(x), jobs = req.body?.type === "apply" ? ranked(req.userId, x).mine : undefined; say = act(x, req.body, today, { jobs }); ops = back(was, x); d = x; });
      /* a new change is a new road: there is nothing ahead of it to redo */
      if (ops.length) again.delete(req.userId);
      res.json(show(req, d, { say, ...(ops.length ? { undo: keep(past, req.userId, ops), gone: removes(req.body) } : {}) }));
    } catch (e) { oops(res, e, "do " + String(req.body?.type).slice(0, 20)); }
  });
  /* take back one change, or the last one; and the same to do it again */
  const step = (from, to, word, name) => async (req, res) => {
    const x = req.body?.id ? (from.get(req.userId) || []).find((y) => y.id === req.body.id) : (from.get(req.userId) || []).at(-1);
    if (!x) return res.status(404).json({ error: `Nothing to ${name}.` });
    const spent = () => from.set(req.userId, (from.get(req.userId) || []).filter((y) => y !== x));
    try {
      let d = null, ops = [];
      await mutateUser(req.userId, (y) => { const was = structuredClone(y); undo(y, x.ops, word); ops = back(was, y); d = y; });
      spent(); const id = keep(to, req.userId, ops);
      res.json(show(req, d, { say: word[0].toUpperCase() + word.slice(1), [to === past ? "undo" : "redo"]: id }));
    } catch (e) { if (e.status === 409) spent(); oops(res, e, name); }
  };
  r.post("/undo", auth, taps, step(past, again, "undone", "undo"));
  r.post("/redo", auth, taps, step(again, past, "redone", "redo"));

  /* ---------- three doors for things that can't sign in ----------
     A script in your own mailbox, the calendar on your phone, and Claude. Each has
     its own long key, good for that one thing: the first can only hand over
     messages, the second can only read the calendar, the third can look and add. The file keeps a hash, so a key is shown
     once, and making a new one ends the old one. */
  const hash = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
  const knock = (text, door) => {
    const m = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([\w-]{43})$/.exec(String(text || "")); if (!m) return null;
    let d; try { d = readData(m[1]); } catch { return null; }
    const good = d[door]?.key; return typeof good === "string" && good.length === 64 && crypto.timingSafeEqual(Buffer.from(good), Buffer.from(hash(m[2]))) ? m[1] : null;
  };
  r.post("/key", auth, limit(60e3, 10, "Too many requests. Try again in a moment."), async (req, res) => {
    const door = ["mail", "feed", "claude"].includes(req.body?.for) ? req.body.for : null; if (!door) return res.status(400).json({ error: "Unknown key." });
    try {
      const secret = crypto.randomBytes(32).toString("base64url"); let d = null;
      await mutateUser(req.userId, (x) => { const o = x[door] && typeof x[door] === "object" ? x[door] : (x[door] = {}); if (req.body.off) delete o.key; else { o.key = hash(secret); if (door === "claude") o.tz = Math.max(-900, Math.min(900, num(req.query.tz))); } d = x; });
      res.json({ key: req.body.off ? null : req.userId + "." + secret, view: show(req, d) });
    } catch (e) { oops(res, e, "key"); }
  });
  r.post("/mail", limit(10 * 60e3, 60, "Too many requests. Try again later."), async (req, res) => {
    const uid = knock(/^Bearer (\S+)$/.exec(req.headers.authorization || "")?.[1], "mail"); if (!uid) return res.status(401).json({ error: "That key doesn't work." });
    try {
      let n = 0; const day = todayFor(req.body?.day);
      await mutateUser(uid, (d) => { n = take(d, req.body?.l, day); d.mail.last = new Date().toISOString(); if (n) d._rev = (d._rev || 0) + 1; }, { bumpRev: false });
      res.json({ ok: true, changed: n });
    } catch (e) { oops(res, e, "mail"); }
  });
  r.get("/calendar/:key.ics", limit(10 * 60e3, 120, "Too many requests. Try again later."), (req, res) => {
    const uid = knock(req.params.key, "feed"); if (!uid) return res.status(404).json({ error: "Not found" });
    try { res.set("Content-Type", "text/calendar; charset=utf-8").set("X-Robots-Tag", "noindex").send(feed(readData(uid), todayFor())); } catch (e) { oops(res, e, "calendar"); }
  });

  /* Claude's door. The key is in the address because that is all a connector is given */
  const lastAdd = new Map();
  r.all("/claude/:key", limit(10 * 60e3, 300, "Too many requests. Try again later."), async (req, res) => {
    const uid = knock(req.params.key, "claude"); if (!uid) return res.status(404).json({ error: "Not found" });
    res.set("cache-control", "no-store");
    if (req.method !== "POST") return res.status(405).set("allow", "POST").json({ error: "Send messages here with POST." });
    /* whoever is asking is a server somewhere else, so the day goes by where the link was made */
    const today = new Date(Date.now() - num(readData(uid).claude?.tz) * 6e4).toISOString().slice(0, 10), use = (d) => { d.claude.last = new Date().toISOString(); };
    const out = await answer(req.body, {
      look: async (s) => { let d = null; await mutateUser(uid, (x) => { use(x); d = x; }, { bumpRev: false }); return lookAt(view(d, { today, tz: 0, ranked: ranked(uid, d) }), s, !!d.claude.money); },
      add: async (lines) => { let say = "", ops = []; await mutateUser(uid, (x) => { const was = structuredClone(x); say = addLines(x, lines, today); ops = back(was, x); use(x); }); if (ops.length) { again.delete(uid); lastAdd.set(uid, keep(past, uid, ops)); } return say; },
      undo: async () => { const id = lastAdd.get(uid), l = past.get(uid) || [], x = l.find((y) => y.id === id); if (!x) return "Nothing to undo."; await mutateUser(uid, (d) => undo(d, x.ops)); past.set(uid, l.filter((y) => y !== x)); lastAdd.delete(uid); return "Undone."; },
    });
    return out ? res.json(out) : res.status(202).end();
  });

  /* Ask GitHub what was pushed. The answer is kept in the data file, so the
     screens show the last one instantly and this only freshens it. It does not
     count as an edit: a copy open elsewhere must not lose its place over it. */
  r.post("/look", auth, limit(10 * 60e3, 12, "Too many refreshes. Try again in a few minutes."), async (req, res) => {
    try {
      const w = readData(req.userId).work || {}, repos = [...new Set([...(w.repos || []), ...(w.projects || []).filter((p) => p.status !== "done").map((p) => p.repo)])].filter((x) => /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(x || "")).slice(0, 15);
      if (!repos.length) return res.json(show(req, readData(req.userId)));
      const s = await fetchSessions(repos, tokenFor(req.user), w.sessions); let d = null;
      await mutateUser(req.userId, (x) => { x.work = { ...(x.work || {}), sessions: s }; d = x; }, { bumpRev: false });
      res.json(show(req, d));
    } catch (e) { console.error("github look failed:", e.message); res.status(502).json({ error: "Couldn't reach GitHub." }); }
  });
  return r;
}
