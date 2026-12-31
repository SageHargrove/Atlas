import express from "express";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from "@simplewebauthn/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { sanitizeBoard } from "./boardLink.js";
import { startPolling, initCache } from "./jobs.js";
import { pushReady, publicKey, defaultSettings, evaluate, send as sendPush, bundle as bundleAlerts, ensureVapid } from "./alerts.js";
import { autoSyncConfig, dueForAutoSync } from "./autosync.js";
import { geocode, route as driveRoute, haversineKm } from "./geo.js";
import { atlasRoutes } from "./atlas/routes.js";
import { layers } from "./atlas/money.js";
import { kindsOf, partnerOf } from "./atlas/mine.js";
import { shape } from "./atlas/shape.js";
import { autoCategorize, buildMerchantMemory, classifyKind, DEBT, guessType, markTransferPairs, splitByRules } from "./bank.js";
import { catchAll, decoy, flat, pushHost, sessions, word } from "./safe.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const DATA_DIR = process.env.DATA_DIR || __dirname;
/* data files hold financial records + bank tokens — keep the directory private (owner-only) */
try { fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 }); fs.chmodSync(DATA_DIR, 0o700); } catch {}
/* push works out of the box: generate + persist VAPID keys if none were configured */
ensureVapid(DATA_DIR);
const USERS_PATH = path.join(DATA_DIR, "users.json");
catchAll();
/* the last net: a job in the background that fails is a line in the log, not the end */
process.on("unhandledRejection", (e) => console.error("unhandled:", e?.message || e));
const app = express();
app.disable("x-powered-by");
app.set("query parser", "simple");   // a query here is a few plain words, never a nested thing
app.set("trust proxy", 1); // behind one reverse proxy (Caddy) — needed for correct client IP + secure cookies
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      /* nothing here loads code, fonts or pictures from anywhere else */
      "default-src": ["'self'"],
      "script-src": ["'self'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "font-src": ["'self'"],
      "img-src": ["'self'", "data:", "blob:"],
      "connect-src": ["'self'"],
      "worker-src": ["'self'", "blob:"],
      "form-action": ["'self'"],
      "frame-src": ["'none'"],
      "frame-ancestors": ["'none'"], // this app must never be embedded in an iframe (clickjacking)
      "object-src": ["'none'"],
      "base-uri": ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
/* Body limits are per-route so that an UNAUTHENTICATED request to /api/login can't
   make us JSON.parse megabytes on the event loop. Only the two endpoints that
   legitimately carry bulk get the big limits; everything else stays small. */
app.use("/api/resume", express.json({ limit: "4mb" }));   // a PDF, base64'd
app.use("/api/atlas", express.json({ limit: "2mb" }));  // a bank file, or a pasted page
app.use(express.json({ limit: "128kb" }));
app.use(cookieParser());

/* passkey relying-party config — also reused by the Origin check below */
const RP_ID = process.env.RP_ID || "localhost";
const RP_NAME = "Atlas";
const RP_ORIGINS = (process.env.RP_ORIGIN || "http://localhost:5173").split(",").map((s) => s.trim()).filter(Boolean);

/* financial data must never sit in a browser/proxy cache */
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.set("Pragma", "no-cache");
  res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  next();
});

/* CSRF defense-in-depth on top of SameSite=Lax cookies: state-changing requests
   must come from our own origin. Same-host is accepted so a correctly-proxied
   deploy works even if RP_ORIGIN was never set; requests without an Origin
   header (curl, non-browser clients) can't ride a victim's cookie anyway. */
app.use("/api", (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    if (new URL(origin).host === req.headers.host || RP_ORIGINS.includes(origin)) return next();
  } catch {}
  return res.status(403).json({ error: "Cross-origin request blocked" });
});

/* brute-force / abuse throttles (keyed by client IP via trust proxy) */
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: "Too many attempts. Wait a few minutes and try again." } });
/* each sync fans out to many bank API calls — keep it from hammering the bank */
const syncLimiter = rateLimit({ windowMs: 5 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: "Too many syncs. Wait a few minutes." } });
const quoteLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false, message: { error: "Quote rate limit reached. Try again shortly." } });
/* autosave fires every ~500ms while typing, so this has to be generous — it exists
   to bound disk churn from a runaway client, not to police normal use */
const writeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 240, standardHeaders: true, legacyHeaders: false, message: { error: "Too many writes. Pausing briefly." } });

/* ---------------- helpers ---------------- */
const readJSON = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fb; } };
/* mode 0600: financial data + bank access tokens are readable only by the owner */
const writeJSON = (p, v) => { fs.writeFileSync(p + ".tmp", JSON.stringify(v, null, 1), { mode: 0o600 }); fs.renameSync(p + ".tmp", p); };
const dataPath = (uid) => path.join(DATA_DIR, "data-" + uid + ".json");
const safeEqual = (a, b) => { const ab = Buffer.from(String(a)), bb = Buffer.from(String(b)); return ab.length === bb.length && crypto.timingSafeEqual(ab, bb); };

/* ---------------- write serialization ----------------
   Every read-modify-write on a file runs through a per-key queue. Without this a
   bank sync (seconds long, many API calls) and a 500ms browser autosave can
   interleave and silently clobber each other's writes — losing transactions or edits. */
const locks = new Map();
function withLock(key, fn) {
  const prev = locks.get(key) || Promise.resolve();
  const run = prev.then(() => fn(), () => fn()); // run even if the previous holder failed
  const tail = run.catch(() => {});              // keep the chain alive on error
  locks.set(key, tail);
  tail.then(() => { if (locks.get(key) === tail) locks.delete(key); }); // don't leak keys
  return run;                                    // caller still sees the real result/error
}

/* Fail CLOSED: a missing file is a legitimately new user ({}), but a file that exists
   and won't parse is corruption — throw rather than silently returning {} and letting
   the caller overwrite it (which would wipe bank enrollments). */
function readData(uid) {
  const p = dataPath(uid);
  if (!fs.existsSync(p)) return {};
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
const writeData = (uid, d) => writeJSON(dataPath(uid), d);

/* ---------------- users & sessions ---------------- */
const SESSION_MAX_AGE = 30 * 24 * 3600 * 1000;
let SECRET = process.env.SESSION_SECRET;
if (!SECRET || SECRET.length < 16) {
  if (process.env.NODE_ENV === "production") {
    console.error("FATAL: SESSION_SECRET must be set to a long random string in production. Refusing to start with a weak/absent secret.");
    process.exit(1);
  }
  console.warn("WARNING: SESSION_SECRET is unset or short — using a random dev secret (sessions won't survive a restart). Set one in .env.");
  SECRET = crypto.randomBytes(32).toString("hex");
}
const session = sessions(SECRET, SESSION_MAX_AGE);
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString("hex");
const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
/* Recovery codes are stored HMAC'd with the server secret (a "pepper"), which lives in
   .env — not in the data file. A leaked users.json alone therefore can't be brute-forced. */
const hmacCode = (s) => crypto.createHmac("sha256", SECRET).update("recovery:" + String(s)).digest("hex");

/* Per-account login backoff. The IP limiter stops one host hammering; this stops a
   distributed attack spreading guesses for a single account across many IPs.
   Swept periodically — otherwise garbage usernames from a spray attack accumulate forever. */
const acctFails = new Map(); // username -> { n, until }
setInterval(() => { const now = Date.now(); for (const [k, e] of acctFails) if (e.until < now) acctFails.delete(k); }, 30 * 60 * 1000).unref();
function acctBlocked(u) { const e = acctFails.get(u); return !!(e && e.until > Date.now()); }
function acctFail(u) {
  const e = acctFails.get(u) || { n: 0, until: 0 };
  e.n++;
  if (e.n >= 10) { e.until = Date.now() + 15 * 60 * 1000; e.n = 0; } // 15-min cooldown
  acctFails.set(u, e);
}
const acctOk = (u) => acctFails.delete(u);

/* AES-256-GCM at-rest encryption for bank access tokens; key derived from SESSION_SECRET via HKDF */
const ENC_KEY = Buffer.from(crypto.hkdfSync("sha256", Buffer.from(SECRET), Buffer.alloc(0), Buffer.from("cache-teller-enc"), 32));
function encSecret(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", ENC_KEY, iv);
  const ct = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  return "v1:" + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
function decSecret(s) {
  if (typeof s !== "string" || !s.startsWith("v1:")) return s; // legacy plaintext token — decrypt is a no-op
  try {
    const buf = Buffer.from(s.slice(3), "base64");
    const d = crypto.createDecipheriv("aes-256-gcm", ENC_KEY, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
  } catch { return ""; }
}

const users = () => readJSON(USERS_PATH, []);
const saveUsers = (all) => writeJSON(USERS_PATH, all);

/* All users.json mutations go through here so concurrent logins / passkey registrations
   can't lose each other's writes. NOTE: never call this while already inside it. */
function updateUsers(mutator) {
  return withLock("users", async () => {
    const all = users();
    const result = await mutator(all);
    saveUsers(all);
    return result;
  });
}

/* issue a signed session cookie carrying the user's current epoch (bumped by "log out everywhere"),
   and record the sign-in (time / IP / method / device) so an intruder is visible */
async function issue(res, user, req, method) {
  const epoch = await updateUsers((all) => {
    const u = all.find((x) => x.id === user.id);
    if (!u) return 0;
    u.logins = [{ at: new Date().toISOString(), ip: req.ip, method, ua: String(req.headers["user-agent"] || "").slice(0, 140) }, ...(u.logins || [])].slice(0, 25);
    return u.sessionEpoch || 0;
  });
  res.cookie("cache_session", session.make(user.id, epoch), cookieOpts(req));
}
function currentUser(req) {
  const s = session.read(req.cookies.cache_session);
  if (!s) return null;
  const u = users().find((x) => x.id === s.uid);
  if (!u) return null;
  if (s.epoch < (u.sessionEpoch || 0)) return null; // session revoked
  return u;
}
/* over https the cookie never travels any other way */
const safely = (req) => ({ httpOnly: true, sameSite: "lax", secure: req.secure || !!process.env.FORCE_SECURE_COOKIE, path: "/" });
const cookieOpts = (req) => ({ ...safely(req), maxAge: SESSION_MAX_AGE });
/* Sliding renewal: sessions used to be issued once and die exactly 30 days
   later, so a person using the app daily still got logged out on day 30 for
   no visible reason. Now any authenticated request on a session older than a
   day re-issues the cookie, so only a real month of absence logs you out.
   The epoch rides along unchanged — "log out everywhere" still works,
   because currentUser above already refused a stale epoch. */
const SESSION_RENEW_AFTER = 24 * 3600 * 1000;
const auth = (req, res, next) => {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: "Not logged in" });
  req.userId = u.id;
  req.user = u;
  const s = session.read(req.cookies.cache_session);
  req.signedInAt = s?.at || 0;
  if (s && Date.now() - s.iat > SESSION_RENEW_AFTER) res.cookie("cache_session", session.make(u.id, u.sessionEpoch || 0, s.at), cookieOpts(req));
  next();
};
/* New ways into the account need a sign-in from today. A cookie taken off an old
   laptop shouldn't be able to leave a passkey of its own behind. */
const recent = (req, res, next) => (Date.now() - req.signedInAt < 24 * 3600 * 1000 ? next() : res.status(403).json({ error: "Sign out and back in first, then try again." }));

app.post("/api/register", authLimiter, async (req, res) => {
  const { username, password, invite } = req.body || {};
  const u = word(username).trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,24}$/.test(u)) return res.status(400).json({ error: "Username: 3-24 chars, letters/numbers/._-" });
  if (word(password, 201).length < 8 || word(password, 201).length > 200) return res.status(400).json({ error: "Password must be 8-200 characters" });
  /* the taken-check and the insert must be atomic, or two racing signups can duplicate a username */
  const outcome = await updateUsers((all) => {
    const inviteWanted = process.env.INVITE_CODE || "";
    /* the first person on a new server needs no code, unless one was set: then a
       stranger who finds the address before you do can't take it */
    const bootstrap = all.length === 0;
    if (inviteWanted ? !safeEqual(word(invite), inviteWanted) : !bootstrap) return { err: [403, "Valid invite code required"] };
    if (all.some((x) => x.username === u)) return { err: [409, "Username taken"] };
    const salt = crypto.randomBytes(16).toString("hex");
    const user = { id: crypto.randomUUID(), username: u, salt, hash: hashPw(password, salt), created: new Date().toISOString(), sessionEpoch: 0, credentials: [], recovery: [], logins: [] };
    all.push(user);
    return { user, bootstrap };
  });
  if (outcome.err) return res.status(outcome.err[0]).json({ error: outcome.err[1] });
  /* adopt legacy single-user data.json for the very first account */
  const legacy = path.join(__dirname, "data.json");
  if (outcome.bootstrap && fs.existsSync(legacy) && !fs.existsSync(dataPath(outcome.user.id))) fs.copyFileSync(legacy, dataPath(outcome.user.id));
  /* a blank slate, and marked as one, so the first screen asks what you want on it */
  if (!fs.existsSync(dataPath(outcome.user.id))) writeData(outcome.user.id, { settings: { fresh: true } });
  await issue(res, outcome.user, req, "password");
  res.json({ ok: true, username: u });
});

app.post("/api/login", authLimiter, async (req, res) => {
  const u = word(req.body.username, 60).trim().toLowerCase();
  if (acctBlocked(u)) return res.status(429).json({ error: "Too many failed attempts for this account. Try again in 15 minutes." });
  const user = users().find((x) => x.username === u);
  const bad = () => { acctFail(u); return res.status(401).json({ error: "Wrong username or password" }); };
  if (!user) { hashPw("x", "deadbeef"); return bad(); } // constant-ish time
  const h = hashPw(word(req.body.password, 1000), user.salt);
  try { if (!crypto.timingSafeEqual(Buffer.from(h), Buffer.from(user.hash))) return bad(); } catch { return bad(); }
  /* passkey-only mode: even a CORRECT password is refused (checked after verification
     so this path leaks nothing an attacker couldn't learn from a normal wrong-password try) */
  if (user.passwordDisabled) { acctOk(u); return res.status(403).json({ error: "Password sign-in is off. Use your passkey or a recovery code." }); }
  acctOk(u);
  await issue(res, user, req, "password");
  res.json({ ok: true, username: u });
});

/* passkey-only mode: turning the password OFF requires a passkey + unused recovery
   codes on file, or one lost device would mean permanent lockout */
app.post("/api/security/password-login", auth, recent, async (req, res) => {
  const enable = !!req.body.enabled;
  if (!enable) {
    if (!(req.user.credentials || []).length) return res.status(400).json({ error: "Add a passkey first." });
    if (!(req.user.recovery || []).some((r) => !r.used)) return res.status(400).json({ error: "Make recovery codes first." });
  }
  await updateUsers((all) => {
    const u = all.find((x) => x.id === req.user.id);
    if (u) u.passwordDisabled = !enable;
  });
  res.json({ ok: true, passwordDisabled: !enable });
});

app.post("/api/logout", (req, res) => {
  res.clearCookie("cache_session", safely(req));
  res.json({ ok: true });
});

/* change password: requires the current password, then invalidates every other
   session (a stolen cookie dies with the old password) while keeping this device in */
app.post("/api/password", auth, authLimiter, async (req, res) => {
  const current = word(req.body.current, 1000), next = word(req.body.next, 1000);
  if (next.length < 8 || next.length > 200) return res.status(400).json({ error: "New password must be 8-200 characters" });
  const h = hashPw(current, req.user.salt);
  try { if (!crypto.timingSafeEqual(Buffer.from(h), Buffer.from(req.user.hash))) return res.status(401).json({ error: "Current password is wrong" }); }
  catch { return res.status(401).json({ error: "Current password is wrong" }); }
  const user = await updateUsers((all) => {
    const u = all.find((x) => x.id === req.user.id);
    if (!u) return null;
    u.salt = crypto.randomBytes(16).toString("hex");
    u.hash = hashPw(next, u.salt);
    u.sessionEpoch = (u.sessionEpoch || 0) + 1;
    return u;
  });
  if (!user) return res.status(500).json({ error: "Couldn't update password" });
  await issue(res, user, req, "password-change");
  res.json({ ok: true });
});

/* Delete the account and everything attached to it. Requires the current
   password AND the username typed back, because this is the one action in the
   app with no undo — the encrypted nightly backup is the only copy afterwards,
   and it rotates out in a week.

   The user record goes first on purpose: with no record, no session can ever
   name those files again, so the data is unreachable the instant that write
   lands even if the unlinks below fail. Password sign-in being switched off
   does not remove the hash, so this works for passkey-only accounts too. */
app.post("/api/account/delete", auth, authLimiter, async (req, res) => {
  const confirm = word(req.body?.username).trim().toLowerCase();
  if (confirm !== String(req.user.username || "").toLowerCase())
    return res.status(400).json({ error: "Type your username exactly to confirm." });
  const h = hashPw(word(req.body?.password, 1000), req.user.salt);
  try { if (!crypto.timingSafeEqual(Buffer.from(h), Buffer.from(req.user.hash))) return res.status(401).json({ error: "Password is wrong" }); }
  catch { return res.status(401).json({ error: "Password is wrong" }); }

  const uid = req.user.id;
  try {
    await updateUsers((all) => {
      const i = all.findIndex((x) => x.id === uid);
      if (i !== -1) all.splice(i, 1);
    });
  } catch (e) {
    console.error("account delete failed:", e.message);
    return res.status(500).json({ error: "Couldn't delete the account. Nothing was removed." });
  }

  /* Best effort from here: the account is already gone. Anything left behind is
     unreachable, but it is still your name and your balances sitting on a disk,
     so a failure gets logged loudly rather than swallowed. */
  const leftovers = [];
  const tryRm = (p) => { try { fs.rmSync(p, { force: true }); } catch (e) { leftovers.push(path.basename(p) + " (" + e.code + ")"); } };
  tryRm(dataPath(uid));
  tryRm(dataPath(uid) + ".tmp");
  for (let s = 1; s <= MAX_RESUME_SLOTS; s++) { tryRm(resumePath(uid, s)); tryRm(resumePath(uid, s) + ".tmp"); }
  if (leftovers.length) console.error("account " + uid + " deleted but files remain:", leftovers.join(", "));

  res.clearCookie("cache_session", safely(req));
  res.json({ ok: true, filesRemaining: leftovers.length });
});

/* ---------------- passkeys (WebAuthn) ---------------- */
const challenges = new Map(); // short-lived ceremony challenges: key -> { challenge, exp }
/* Kept under the challenge itself: with one to a name, anybody could spoil your
   sign-in by starting one of their own at the same moment. Each works once. */
const putChallenge = (k, ch) => { if (challenges.size > 5000) challenges.delete(challenges.keys().next().value); challenges.set(k + ":" + ch, { exp: Date.now() + 5 * 60 * 1000 }); };
const takeChallenge = (k) => (ch) => { const e = challenges.get(k + ":" + ch); challenges.delete(k + ":" + ch); return !!e && e.exp > Date.now(); };
/* sweep abandoned ceremonies so the map can't grow without bound */
setInterval(() => { const now = Date.now(); for (const [k, e] of challenges) if (e.exp <= now) challenges.delete(k); }, 5 * 60 * 1000).unref();

/* register a passkey to the logged-in account */
app.post("/api/webauthn/register/options", auth, recent, async (req, res) => {
  const u = req.user;
  const opts = await generateRegistrationOptions({
    rpName: RP_NAME, rpID: RP_ID,
    userID: new TextEncoder().encode(u.id), userName: u.username, userDisplayName: u.username,
    attestationType: "none",
    excludeCredentials: (u.credentials || []).map((c) => ({ id: c.id, transports: c.transports })),
    /* "required": the device must verify it's really you (biometric/PIN) — matches the
       server-side enforcement below, so a no-PIN key fails early instead of confusingly late */
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
  });
  putChallenge("reg:" + u.id, opts.challenge);
  res.json(opts);
});
app.post("/api/webauthn/register/verify", auth, recent, async (req, res) => {
  const expectedChallenge = takeChallenge("reg:" + req.user.id);
  let v;
  try { v = await verifyRegistrationResponse({ response: req.body.cred, expectedChallenge, expectedOrigin: RP_ORIGINS, expectedRPID: RP_ID, requireUserVerification: true }); }
  catch { return res.status(400).json({ error: "Passkey verification failed" }); }
  if (!v.verified || !v.registrationInfo) return res.status(400).json({ error: "Passkey not verified" });
  const cred = v.registrationInfo.credential;
  await updateUsers((all) => {
    const user = all.find((x) => x.id === req.user.id);
    if (!user) return;
    user.credentials = user.credentials || [];
    if (!user.credentials.some((c) => c.id === cred.id))
      user.credentials.push({ id: cred.id, publicKey: Buffer.from(cred.publicKey).toString("base64url"), counter: cred.counter || 0, transports: cred.transports || [], name: word(req.body.label, 40) || "Passkey", added: new Date().toISOString() });
  });
  res.json({ ok: true });
});
/* log in with a passkey */
app.post("/api/webauthn/auth/options", authLimiter, async (req, res) => {
  const uname = word(req.body.username, 60).trim().toLowerCase();
  /* same shape registration enforces — this string becomes a Map key below, so
     an unbounded one is free memory for an attacker */
  if (!/^[a-z0-9_.-]{3,24}$/.test(uname)) return res.status(400).json({ error: "Enter your username first" });
  const user = users().find((x) => x.username === uname);
  const opts = await generateAuthenticationOptions({
    rpID: RP_ID,
    allowCredentials: user?.credentials?.length ? user.credentials.map((c) => ({ id: c.id, transports: c.transports })) : decoy(SECRET, uname),
    userVerification: "required",
  });
  putChallenge("auth:" + uname, opts.challenge);
  res.json(opts);
});
app.post("/api/webauthn/auth/verify", authLimiter, async (req, res) => {
  const uname = word(req.body.username, 60).trim().toLowerCase();
  /* no waiting here after wrong passwords: a passkey can't be guessed, and somebody
     typing bad passwords at your name must not be able to keep you out */
  const expectedChallenge = takeChallenge("auth:" + uname);
  const user = users().find((x) => x.username === uname);
  const cred = user?.credentials?.find((c) => c.id === (req.body.cred?.id));
  if (!user || !cred) return res.status(401).json({ error: "Passkey not recognized" });
  let v;
  try {
    v = await verifyAuthenticationResponse({
      response: req.body.cred, expectedChallenge, expectedOrigin: RP_ORIGINS, expectedRPID: RP_ID,
      requireUserVerification: true, // biometric/PIN mandatory — a stolen unlocked key isn't enough
      credential: { id: cred.id, publicKey: Buffer.from(cred.publicKey, "base64url"), counter: cred.counter, transports: cred.transports },
    });
  } catch { return res.status(401).json({ error: "Passkey verification failed" }); }
  if (!v.verified) { return res.status(401).json({ error: "Passkey not verified" }); }
  acctOk(uname);
  /* persist the signature counter (clone-detection) under the lock */
  await updateUsers((all) => {
    const c = all.find((x) => x.id === user.id)?.credentials?.find((c2) => c2.id === cred.id);
    if (c) c.counter = v.authenticationInfo.newCounter;
  });
  await issue(res, user, req, "passkey");
  res.json({ ok: true, username: user.username });
});
app.delete("/api/webauthn/:id", auth, async (req, res) => {
  await updateUsers((all) => {
    const user = all.find((x) => x.id === req.user.id);
    if (user) user.credentials = (user.credentials || []).filter((c) => c.id !== req.params.id);
  });
  res.json({ ok: true });
});

/* ---------------- recovery codes ---------------- */
/* 96-bit codes (was 40-bit): even if users.json leaked, these are not brute-forceable.
   Displayed grouped for easy transcription; grouping is stripped on entry. */
const newRecoveryCode = () => crypto.randomBytes(12).toString("hex").match(/.{1,4}/g).join("-");
app.post("/api/recovery/generate", auth, recent, async (req, res) => {
  const codes = Array.from({ length: 10 }, newRecoveryCode);
  await updateUsers((all) => {
    const user = all.find((x) => x.id === req.user.id);
    if (user) user.recovery = codes.map((c) => ({ v: 2, h: hmacCode(c.replace(/-/g, "")), used: false })); // only peppered hashes stored
  });
  res.json({ codes });
});
app.post("/api/login/recovery", authLimiter, async (req, res) => {
  const uname = word(req.body.username, 60).trim().toLowerCase();
  const code = word(req.body.code).toLowerCase().replace(/[^a-f0-9]/g, "");
  if (acctBlocked(uname)) return res.status(429).json({ error: "Too many failed attempts for this account. Try again in 15 minutes." });
  /* find + mark-used atomically, so the same code can't be redeemed twice concurrently */
  const outcome = await updateUsers((all) => {
    const user = all.find((x) => x.username === uname);
    if (!user || !user.recovery?.length) { hmacCode("x"); return null; }
    const h2 = hmacCode(code), h1 = sha256(code); // h1: legacy pre-upgrade codes
    const rec = user.recovery.find((r) => !r.used && (r.v === 2 ? safeEqual(r.h, h2) : safeEqual(r.hash || "", h1)));
    if (!rec) return null;
    rec.used = true;
    return { user, remaining: user.recovery.filter((r) => !r.used).length };
  });
  if (!outcome) { acctFail(uname); return res.status(401).json({ error: "Invalid username or recovery code" }); }
  acctOk(uname);
  await issue(res, outcome.user, req, "recovery");
  res.json({ ok: true, username: outcome.user.username, remaining: outcome.remaining });
});

/* ---------------- session + device management ---------------- */
app.get("/api/security", auth, (req, res) => {
  const u = req.user;
  res.json({
    logins: (u.logins || []).slice(0, 15),
    passkeys: (u.credentials || []).map((c) => ({ id: c.id, name: c.name, added: c.added })),
    recoveryRemaining: (u.recovery || []).filter((r) => !r.used).length,
    passwordDisabled: !!u.passwordDisabled,
  });
});
app.post("/api/logout-all", auth, async (req, res) => {
  const user = await updateUsers((all) => {
    const u = all.find((x) => x.id === req.user.id);
    if (u) u.sessionEpoch = (u.sessionEpoch || 0) + 1; // every existing cookie is now invalid
    return u;
  });
  await issue(res, user, req, "session-revoke"); // keep the device that clicked signed in
  res.json({ ok: true });
});

app.get("/api/me", (req, res) => {
  const u = currentUser(req);
  res.json({
    authed: !!u, username: u?.username || null,
    canRegister: users().length === 0 || !!process.env.INVITE_CODE,
    passkeys: (u?.credentials || []).length,
    recoveryRemaining: (u?.recovery || []).filter((r) => !r.used).length,
  });
});

/* ---------------- per-user data ---------------- */
app.get("/api/data", auth, (req, res) => {
  let d;
  try { d = readData(req.userId); } // corrupted file → error, never a silent empty state
  catch (e) { console.error("data read failed for", req.userId, e.message); return res.status(500).json({ error: "Couldn't read your data file" }); }
  const rev = d._rev || 0;
  if (!Object.keys(d).length) return res.json({ data: null, rev: 0 }); // brand-new user
  /* bank access tokens never leave the server — strip them from the browser payload.
     For SimpleFIN the access URL embeds basic-auth credentials, so it is the secret. */
  if (Array.isArray(d.teller)) d.teller = d.teller.map(({ accessToken, ...rest }) => rest);
  if (Array.isArray(d.simplefin)) d.simplefin = d.simplefin.map(({ accessToken, ...rest }) => rest);
  for (const k of ["mail", "feed", "claude"]) if (d[k]?.key) d[k] = { ...d[k], key: undefined };
  if (Array.isArray(d.push)) d.push = d.push.map(({ ua, added }) => ({ ua, added }));
  delete d._rev; // rev travels beside the data, not inside it
  res.json({ data: d, rev });
});
/* ---------------- resume file (Career tab) ----------------
   The PDF is stored as bytes next to the data file (0600, same private dir)
   rather than base64 inside it — a 400KB resume would otherwise be re-sent on
   every 500ms autosave. The extracted TEXT lives in the data blob, because
   that is what the AI reads and what the user edits. */
/* Several resumes per user, addressed by SLOT NUMBER rather than by a name the
   client chooses — an integer 1..5 can't traverse a path no matter what is sent.
   Slot 1 deliberately keeps the original filename so existing uploads migrate
   with no copying. */
const MAX_RESUME_SLOTS = 5;
/* Match the digits before converting. Number() alone accepts " 1", "1e0" and
   "\n1" as 1 — harmless here since the path is built from the integer, but a
   validator whose accepted set isn't obvious to a reader is a bad validator. */
const resumeSlot = (v) => {
  if (!/^[0-9]{1,2}$/.test(String(v))) return null;
  const n = Number(v);
  return n >= 1 && n <= MAX_RESUME_SLOTS ? n : null;
};
const resumePath = (uid, slot = 1) => path.join(DATA_DIR, "resume-" + uid + (slot > 1 ? "-" + slot : "") + ".pdf");
const MAX_RESUME_BYTES = 2.5 * 1024 * 1024;

app.put("/api/resume/:slot?", auth, writeLimiter, (req, res) => {
  const slot = req.params.slot === undefined ? 1 : resumeSlot(req.params.slot);
  if (!slot) return res.status(400).json({ error: "Bad resume slot" });
  const b64 = word(req.body?.pdf, 4e6);
  if (!b64) return res.status(400).json({ error: "No file received" });
  let buf;
  try { buf = Buffer.from(b64, "base64"); } catch { return res.status(400).json({ error: "Couldn't read that file" }); }
  if (!buf.length) return res.status(400).json({ error: "That file is empty" });
  if (buf.length > MAX_RESUME_BYTES) return res.status(413).json({ error: "Resume must be under 2.5 MB" });
  /* trust the bytes, not the filename — this is written to disk and served back */
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") return res.status(400).json({ error: "That doesn't look like a PDF" });
  try {
    fs.writeFileSync(resumePath(req.userId, slot) + ".tmp", buf, { mode: 0o600 });
    fs.renameSync(resumePath(req.userId, slot) + ".tmp", resumePath(req.userId, slot));
    res.json({ ok: true, bytes: buf.length, slot });
  } catch (e) { console.error("resume write failed:", e.message); res.status(500).json({ error: "Couldn't save the resume" }); }
});

/* stream.pipe() attaches an error handler to the DESTINATION only — an error on
   the read stream would be unhandled and take the whole process down with it.
   (Reproduced: delete the file between the exists-check and the open, or point
   the path at anything unreadable, and the server exits.) So: no exists-check
   race, headers only once the file is actually open, and the fd released if the
   client walks away mid-download. */
app.get("/api/resume/:slot?", auth, (req, res) => {
  const slot = req.params.slot === undefined ? 1 : resumeSlot(req.params.slot);
  if (!slot) return res.status(400).json({ error: "Bad resume slot" });
  const stream = fs.createReadStream(resumePath(req.userId, slot));
  stream.once("open", () => {
    res.type("application/pdf");
    res.set("Content-Disposition", 'inline; filename="resume.pdf"');
    stream.pipe(res);
  });
  stream.on("error", (e) => {
    if (e.code !== "ENOENT") console.error("resume read failed:", e.code || e.message);
    if (res.headersSent) return res.destroy();
    res.status(e.code === "ENOENT" ? 404 : 500)
      .json({ error: e.code === "ENOENT" ? "No resume uploaded" : "Could not read the resume" });
  });
  res.on("close", () => stream.destroy());
});

app.delete("/api/resume/:slot?", auth, (req, res) => {
  const slot = req.params.slot === undefined ? 1 : resumeSlot(req.params.slot);
  if (!slot) return res.status(400).json({ error: "Bad resume slot" });
  try { fs.rmSync(resumePath(req.userId, slot), { force: true }); res.json({ ok: true }); }
  catch (e) { console.error("resume delete failed:", e.message); res.status(500).json({ error: "Couldn't remove the resume" }); }
});

/* ---------------- job discovery ----------------
   Postings are public and identical for every user, so the cache is shared and
   the poll runs once for the whole server rather than once per person. Extra
   employers a user adds are stored in that user's own file but contribute their
   board to the shared poll — one person adding an employer finds it for everyone. */
const extraSources = () => {
  const out = [], seen = new Set();
  try {
    for (const f of fs.readdirSync(DATA_DIR)) {
      if (!f.startsWith("data-") || !f.endsWith(".json")) continue;
      const d = readJSON(path.join(DATA_DIR, f), null);
      for (const raw of Array.isArray(d?.career?.settings?.boards) ? d.career.settings.boards : []) {
        /* validated before it can shape a request URL — an unchecked board is
           an SSRF vector because the adapters splice tenant/token into the
           hostname, and the poll's results are shared with every user */
        const s = sanitizeBoard(raw);
        if (!s) continue;
        const k = s.company.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k); out.push(s);
      }
    }
  } catch (e) { console.error("extra job sources unreadable:", e.message); }
  return out.slice(0, 300); // a bounded poll, whatever anyone adds
};

/* ---------------- Claude sessions ----------------
   Every Claude session that pushes leaves a claude/* branch, so GitHub already
   knows what they are all doing. Read only.

   GITHUB_TOKEN opens the OWNER'S private repos, and this app is multi-user, so
   the token is only ever used for the account named in GITHUB_TOKEN_USER.
   Anyone else you invited gets public repos and nothing more. */
const githubTokenFor = (user) => {
  const owner = String(process.env.GITHUB_TOKEN_USER || "").trim().toLowerCase();
  return owner && owner === String(user.username || "").toLowerCase() ? process.env.GITHUB_TOKEN : undefined;
};
/* ---------------- build version ----------------
   Vite fingerprints the main bundle, so its filename IS the build id. A client
   can compare the script it is running against the one the server would serve
   now and tell, with certainty, that it is out of date. No build-time config
   and nothing to keep in sync: the filename already carries the answer.

   This exists because "nothing happens when I click" and "you are running
   last week's JavaScript" look identical from the outside, and the second one
   is invisible unless the app checks. */
const _bundles = {};
function mainBundle(page = "index.html") {
  if (_bundles[page] !== undefined) return _bundles[page];
  try {
    const html = fs.readFileSync(path.join(__dirname, "..", "client", "dist", page), "utf8");
    const m = /<script[^>]+src="\/assets\/([A-Za-z0-9_.-]+\.js)"/.exec(html);
    _bundles[page] = m ? m[1] : "";
  } catch { _bundles[page] = ""; }
  return _bundles[page];
}
/* ---------------- client error reports ----------------
   A self-hosted app has no error dashboard and no way to see the user's
   console. When a button "does nothing" the exception is sitting in a devtools
   panel nobody has open. This brings it to the journal instead. Message and
   stack only: never the page state, which holds balances and a resume. */
const clientLogLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many reports" } });
app.post("/api/clientlog", auth, clientLogLimiter, (req, res) => {
  const who = String(req.userId || "?").slice(0, 8);
  const where = flat(req.body?.where, 60) || "?", msg = flat(req.body?.message, 300), stack = flat(word(req.body?.stack, 5000).split("\n").slice(0, 5).join(" | "), 600);
  console.error("client error:", who, "[" + where + "]", msg, "||", stack);
  res.json({ ok: true });
});

/* ---------------- geography (housing) ----------------
   Proxied so the CSP stays 'self' and no third party sees the user's IP.
   Rate limited per client on top of geo.js's global one-lane throttle, since a
   page that geocodes on every keystroke would otherwise queue for minutes. */
const geoLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many address lookups. Try again in a minute." } });

app.get("/api/geo/geocode", auth, geoLimiter, async (req, res) => {
  const q = word(req.query.q).trim();
  if (q.length < 4) return res.status(400).json({ error: "Type a fuller address" });
  try {
    const hit = await geocode(q);
    if (!hit) return res.json({ found: false });
    res.json({ found: true, ...hit });
  } catch (e) { console.error("geocode failed:", e.message); res.status(502).json({ error: "Couldn't look up that address. Try again." }); }
});

/* Driving distance and time. Falls back to straight-line, LABELLED as such,
   when the router is unavailable; a number with the wrong meaning is worse
   than no number. */
app.get("/api/geo/route", auth, geoLimiter, async (req, res) => {
  const n = (v) => Number(v);
  const from = { lat: n(req.query.flat), lon: n(req.query.flon) };
  const to = { lat: n(req.query.tlat), lon: n(req.query.tlon) };
  if (![from.lat, from.lon, to.lat, to.lon].every(Number.isFinite)) return res.status(400).json({ error: "Bad coordinates" });
  try {
    const r = await driveRoute(from, to);
    if (r) return res.json(r);
  } catch (e) { console.error("route failed:", e.message); }
  const km = Math.round(haversineKm(from, to) * 10) / 10;
  res.json({ km, minutes: null, driving: false });
});

/* ---------------- push alerts ----------------
   Read-modify-write under the same "data:<uid>" lock every other writer uses,
   so an alert run and a browser autosave can never interleave and lose one of
   the two. Returning false from the mutator skips the write entirely, which is
   the common case: most alert runs find nothing new. */
function mutateUser(uid, fn, { bumpRev = true } = {}) {
  return withLock("data:" + uid, () => {
    const d = readData(uid);
    const out = fn(d);
    if (out === false) return out;
    /* A write that touches only server-authoritative fields (alerts, push)
       must not advance the revision the browser holds, or the hourly alert
       sweep would 409 the next thing the user typed and silently revert it.
       Bank sync still bumps: it changes transactions the client must reload. */
    if (bumpRev) d._rev = (d._rev || 0) + 1;
    writeData(uid, d);
    return out;
  });
}

const pushTestLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 6, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many tests. Try again in a few minutes." } });

app.get("/api/push/key", auth, (req, res) => {
  const d = readData(req.userId);
  res.json({
    ready: pushReady,
    key: pushReady ? publicKey() : "",
    devices: (d.push || []).length,
    settings: { ...defaultSettings(), ...(d.alerts?.settings || {}) },
  });
});

/* Subscribing runs the rules ONCE in silent mode. Without that, turning
   notifications on would immediately fire every paycheck and every large charge
   already in your history, which is the fastest possible way to get the whole
   feature muted. */
app.post("/api/push/subscribe", auth, async (req, res) => {
  if (!pushReady) return res.status(503).json({ error: "Notifications aren't set up. The server needs VAPID keys." });
  const sub = req.body?.sub;
  if (!pushHost(sub?.endpoint) || !word(sub?.keys?.p256dh) || !word(sub?.keys?.auth)) {
    return res.status(400).json({ error: "Couldn't add this device. Try again." });
  }
  try {
    await mutateUser(req.userId, (d) => {
      d.push = [...(d.push || []).filter((x) => x.endpoint !== sub.endpoint),
        { endpoint: sub.endpoint, keys: { p256dh: word(sub.keys.p256dh), auth: word(sub.keys.auth) }, ua: String(req.get("user-agent") || "").slice(0, 120), added: new Date().toISOString() }]
        .slice(-8);
      d.alerts = { ...(d.alerts || {}), settings: { ...defaultSettings(), ...(d.alerts?.settings || {}), on: true } };
      const { state } = evaluate(d, { silent: true });   // baseline, sends nothing
      d.alerts = state;
    }, { bumpRev: false });
    res.json({ ok: true });
  } catch (e) { console.error("subscribe failed:", e.message); res.status(500).json({ error: "Couldn't save that device" }); }
});

app.post("/api/push/unsubscribe", auth, async (req, res) => {
  const endpoint = word(req.body?.endpoint, 1000);
  try {
    await mutateUser(req.userId, (d) => {
      d.push = (d.push || []).filter((x) => x.endpoint !== endpoint);
      if (!d.push.length) d.alerts = { ...(d.alerts || {}), settings: { ...(d.alerts?.settings || {}), on: false } };
    }, { bumpRev: false });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: "Couldn't remove that device" }); }
});

app.put("/api/push/settings", auth, async (req, res) => {
  const body = req.body?.settings || {};
  try {
    let out;
    await mutateUser(req.userId, (d) => {
      const next = { ...defaultSettings(), ...(d.alerts?.settings || {}) };
      for (const k of ["paid", "low", "big", "sub", "budget", "bill"]) if (k in body) next[k] = !!body[k];
      for (const [k, lo, hi] of [["paidAt", 0, 1000000], ["bigAt", 1, 1000000], ["billDays", 1, 14], ["billBig", 0, 1000000]]) {
        if (k in body) next[k] = Math.max(lo, Math.min(hi, Number(body[k]) || 0));
      }
      if ("lowTiers" in body) {
        const t = (Array.isArray(body.lowTiers) ? body.lowTiers : String(body.lowTiers || "").split(","))
          .map((x) => Math.round(Number(x) || 0)).filter((x) => x > 0 && x < 1000000);
        next.lowTiers = [...new Set(t)].sort((a, b) => b - a).slice(0, 5);
      }
      d.alerts = { ...(d.alerts || {}), settings: next };
      /* Re-baseline: loosening a threshold must not retro-fire on old rows. */
      const { state } = evaluate(d, { silent: true });
      d.alerts = state;
      out = next;
    }, { bumpRev: false });
    res.json({ ok: true, settings: out });
  } catch (e) { res.status(500).json({ error: "Couldn't save those settings" }); }
});

app.post("/api/push/test", auth, pushTestLimiter, async (req, res) => {
  const d = readData(req.userId);
  if (!(d.push || []).length) return res.status(400).json({ error: "No device is subscribed yet" });
  const { sent, dead } = await sendPush(d.push, { title: "Test notification", body: "Notifications work.", tag: "test" });
  if (dead.length) await mutateUser(req.userId, (u) => { u.push = (u.push || []).filter((x) => !dead.includes(x.endpoint)); }, { bumpRev: false });
  res.json({ ok: true, sent });
});

/* Run the rules for one user and deliver whatever is new. Called after a sync
   (new transactions are the main source of alerts) and by the daily sweep. */
async function runAlerts(uid) {
  let payloadAlerts = null;
  let subs = [];
  await mutateUser(uid, (d) => {
    if (!d.alerts?.settings?.on || !(d.push || []).length) return false;
    const { alerts, state } = evaluate(d);
    d.alerts = state;
    if (alerts.length) { payloadAlerts = alerts; subs = d.push; }
  }, { bumpRev: false });
  if (!payloadAlerts) return 0;
  const { sent, dead } = await sendPush(subs, bundleAlerts(payloadAlerts));
  if (dead.length) {
    await mutateUser(uid, (d) => { d.push = (d.push || []).filter((x) => !dead.includes(x.endpoint)); }, { bumpRev: false });
  }
  return sent;
}

/* ---------------- market quotes (Invest tab) ----------------
   Server-side proxy (CSP blocks third-party calls from the browser) with a short
   cache so a page of tickers doesn't hammer the upstream. Prices are delayed/
   informational — this is a tracker, not a trading terminal. */
const quoteCache = new Map(); // SYMBOL -> { q, ts }
const QUOTE_TTL = 5 * 60 * 1000;
async function fetchQuote(sym) {
  const hit = quoteCache.get(sym);
  if (hit && Date.now() - hit.ts < QUOTE_TTL) return hit.q;
  const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?range=1d&interval=1d",
    { headers: { "user-agent": "Mozilla/5.0 (compatible; Atlas-selfhosted)" }, signal: AbortSignal.timeout(8000) });
  const j = await r.json();
  const m = j?.chart?.result?.[0]?.meta;
  if (!m || !Number.isFinite(m.regularMarketPrice)) throw new Error("no data for " + sym);
  const q = { symbol: sym, name: (m.shortName || sym).slice(0, 40), price: m.regularMarketPrice, prevClose: Number.isFinite(m.chartPreviousClose) ? m.chartPreviousClose : null };
  quoteCache.set(sym, { q, ts: Date.now() });
  return q;
}
/* Six months of daily closes, for sparklines. Same Yahoo endpoint the quotes
   already use, longer range, cached half a day — history doesn't move intraday
   in any way a sparkline can show. Symbols are proof-by-fetch: an invalid one
   returns null and the client simply doesn't draw it, which is also how ticker
   extraction from free text stays safe. */
const histCache = new Map(); // SYMBOL -> { h, ts }
async function fetchHistory(sym) {
  const hit = histCache.get(sym);
  if (hit && Date.now() - hit.ts < 12 * 3600e3) return hit.h;
  const y = sym.replace(/\./g, "-");   // BRK.B is BRK-B to Yahoo
  const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(y) + "?range=6mo&interval=1d",
    { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error("history " + r.status);
  const j = await r.json();
  const res0 = j?.chart?.result?.[0];
  const closes = (res0?.indicators?.quote?.[0]?.close || []).filter((x) => x != null);
  if (closes.length < 20) throw new Error("thin history");
  const step = Math.max(1, Math.floor(closes.length / 60));   // ~60 points is plenty for 240px
  const h = {
    closes: closes.filter((_, i) => i % step === 0 || i === closes.length - 1).map((x) => Math.round(x * 100) / 100),
    last: Math.round(closes[closes.length - 1] * 100) / 100,
    pct6m: Math.round(((closes[closes.length - 1] / closes[0]) - 1) * 1000) / 10,
    currency: res0?.meta?.currency || "USD",
  };
  histCache.set(sym, { h, ts: Date.now() });
  return h;
}
app.get("/api/history", auth, quoteLimiter, async (req, res) => {
  const syms = [...new Set(word(req.query.symbols, 600).toUpperCase().split(",").map((s) => s.trim())
    .filter((s) => /^[A-Z0-9.^-]{1,10}$/.test(s)))].slice(0, 12);
  if (!syms.length) return res.status(400).json({ error: "No valid symbols" });
  const out = {};
  await Promise.all(syms.map(async (s) => { try { out[s] = await fetchHistory(s); } catch { out[s] = null; } }));
  res.json({ history: out });
});

app.get("/api/quotes", auth, quoteLimiter, async (req, res) => {
  const syms = [...new Set(word(req.query.symbols, 600).toUpperCase().split(",").map((s) => s.trim())
    .filter((s) => /^[A-Z0-9.^=-]{1,12}$/.test(s)))].slice(0, 30);
  if (!syms.length) return res.status(400).json({ error: "No valid symbols" });
  const out = {};
  await Promise.all(syms.map(async (s) => { try { out[s] = await fetchQuote(s); } catch { out[s] = null; } }));
  res.json({ quotes: out });
});

/* ---------------- AI proxy ---------------- */
/* Hard daily spend cap: the burst limiter (aiLimiter) stops a fast flood; this stops a
   slow-but-relentless one (a stuck retry loop, an accidental script) from draining the
   owner's API bill over a day. Persisted to disk so a crash-restart can't reset the count.
   Fail-closed: any error denies the call rather than risk the bill. */
const AI_USAGE_PATH = path.join(DATA_DIR, "ai-usage.json");
const AI_DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 200);        // total AI calls/day across everyone
const AI_USER_DAILY_LIMIT = Number(process.env.AI_USER_DAILY_LIMIT || 100); // per user/day
function reserveAi(uid) {
  /* locked: two concurrent calls must not both read the same count and each spend a slot */
  return withLock("ai-usage", () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      /* distinguish "no file yet" from "file is corrupt" — treating a corrupt
         file as a new day silently resets the spend cap, which is the opposite
         of failing closed */
      let u = fs.existsSync(AI_USAGE_PATH) ? JSON.parse(fs.readFileSync(AI_USAGE_PATH, "utf8")) : null;
      if (!u || u.date !== today) u = { date: today, total: 0, byUser: {} }; // new day → reset
      if (u.total >= AI_DAILY_LIMIT) return { ok: false, error: "Daily AI limit reached. Resets tomorrow." };
      if ((u.byUser[uid] || 0) >= AI_USER_DAILY_LIMIT) return { ok: false, error: "You've reached today's AI limit. Resets tomorrow." };
      u.total++; u.byUser[uid] = (u.byUser[uid] || 0) + 1;
      writeJSON(AI_USAGE_PATH, u); // reserve before the call so concurrent requests can't slip past the cap
      return { ok: true };
    } catch { return { ok: false, error: "AI temporarily unavailable" }; }
  });
}

/* One place that talks to Anthropic, so every caller goes through the same daily
   cap. A second code path with its own fetch would be a second way to spend the
   owner's API budget without the counter noticing. */
async function callAnthropic(prompt, search, uid) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error("AI disabled — no ANTHROPIC_API_KEY in .env"), { status: 400 });
  if (String(prompt).length > 24000) throw Object.assign(new Error("Prompt too long"), { status: 400 });
  const gate = await reserveAi(uid);
  if (!gate.ok) throw Object.assign(new Error(gate.error), { status: 429 });
  /* Sonnet 5 thinks adaptively by default and max_tokens caps thinking + answer
     together, so give headroom; effort:low keeps categorization calls cheap. */
  const body = { model: "claude-sonnet-5", max_tokens: 2000, output_config: { effort: "low" }, messages: [{ role: "user", content: String(prompt) }] };
  if (search) body.tools = [{ type: "web_search_20260209", name: "web_search", max_uses: 3 }];
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (j.error) throw Object.assign(new Error(j.error.message), { status: 502 });
  const text = (j.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
  if (!text && j.stop_reason === "refusal") throw Object.assign(new Error("The AI declined this request — try rephrasing."), { status: 502 });
  return text;
}

/* ---------------- SimpleFIN (bank sync) ----------------
   Teller withdrew its API in July 2026. SimpleFIN Bridge is the read-only,
   personal-scale replacement: no app-level credential at all — the user pastes
   a one-time setup token, which we exchange once for a long-lived access URL
   (it embeds basic-auth credentials) and store encrypted, exactly like a token. */
const SIMPLEFIN_TIMEOUT_MS = 30000;
const SIMPLEFIN_DEEP_TIMEOUT_MS = 180000;
const SF_SYNC_DAYS = 120;    // routine sync: comfortably covers any realistic gap
const SF_MAX_DAYS = 2555;    // backfill: 7 years, past what any consumer bank retains
/* The claim URL arrives base64'd from the browser, so it is untrusted input and a
   textbook SSRF vector (cloud metadata, localhost admin ports). Pin it to SimpleFIN. */
const simplefinHostOk = (h) => h === "simplefin.org" || h.endsWith(".simplefin.org");
function simplefinParts(accessUrl) {
  const u = new URL(accessUrl);
  const auth = "Basic " + Buffer.from(decodeURIComponent(u.username) + ":" + decodeURIComponent(u.password)).toString("base64");
  u.username = ""; u.password = ""; // fetch() rejects inline credentials — send a header instead
  return { base: u.toString().replace(/\/+$/, ""), auth };
}
async function simplefinFetch(accessUrl, sinceDays) {
  const { base, auth } = simplefinParts(accessUrl);
  const start = Math.floor(Date.now() / 1000) - sinceDays * 86400;
  /* A backfill makes SimpleFIN pull years out of the bank; 30s is generous for a
     routine sync and far too short for that, and a timeout here reads to the user
     as "sync is broken" rather than "that was a big ask". */
  /* pending=1 matters more than it looks. Card purchases sit pending for one to
     three business days before they post, so without this a sync run today
     genuinely cannot see what you bought yesterday — which reads as a broken
     sync rather than as how card networks work. Pending rows carry real ids, so
     they dedupe normally and simply firm up when they post. */
  const r = await fetch(base + "/accounts?pending=1&start-date=" + start, {
    headers: { authorization: auth, accept: "application/json" },
    signal: AbortSignal.timeout(sinceDays > 400 ? SIMPLEFIN_DEEP_TIMEOUT_MS : SIMPLEFIN_TIMEOUT_MS),
  });
  if (r.status === 402) throw new Error("SimpleFIN says payment is required — check your subscription.");
  if (r.status === 403) throw new Error("SimpleFIN denied access — reconnect this bank.");
  if (!r.ok) throw new Error("SimpleFIN returned " + r.status);
  return r.json();
}
app.post("/api/simplefin/claim", auth, authLimiter, async (req, res) => {
  const token = word(req.body?.setupToken, 4000).trim();
  if (!token) return res.status(400).json({ error: "Paste your SimpleFIN setup token first." });
  let claimUrl;
  try {
    claimUrl = Buffer.from(token, "base64").toString("utf8").trim();
    const u = new URL(claimUrl);
    if (u.protocol !== "https:" || !simplefinHostOk(u.hostname)) throw new Error("bad host");
  } catch { return res.status(400).json({ error: "That doesn't look like a SimpleFIN setup token." }); }

  let accessUrl;
  try {
    /* no manual content-length — undici throws on redirect if it is set, and the
       legacy bridge.simplefin.org host 302s to beta-bridge */
    const r = await fetch(claimUrl, { method: "POST", signal: AbortSignal.timeout(20000) });
    if (r.status === 403) return res.status(400).json({ error: "That token was already used. Make a new one." });
    if (!r.ok) return res.status(502).json({ error: "SimpleFIN rejected the token (" + r.status + ")." });
    accessUrl = (await r.text()).trim();
    const a = new URL(accessUrl);
    if (a.protocol !== "https:" || !simplefinHostOk(a.hostname)) throw new Error("bad access url");
  } catch (e) {
    console.error("simplefin claim failed:", e.message);
    return res.status(502).json({ error: "That token didn't work. Copy a new setup token from SimpleFIN, under Apps, New Connection." });
  }
  try {
    await withLock("data:" + req.userId, () => {
      const d = readData(req.userId);
      d.simplefin = d.simplefin || [];
      d.simplefin.push({
        id: crypto.randomUUID(), accessToken: encSecret(accessUrl), // encrypted at rest
        institution: word(req.body.label, 60) || "SimpleFIN", added: new Date().toISOString().slice(0, 10),
      });
      d._rev = (d._rev || 0) + 1;
      writeData(req.userId, d);
    });
    res.json({ ok: true });
  } catch (e) { console.error("simplefin save failed:", e.message); res.status(500).json({ error: "Claimed the token but couldn't save the connection." }); }
});

/* The whole sync as a function of a user id, because two callers need it: the
   button, and the background scheduler at the bottom of this file. Failures
   carry a code so the endpoint can keep answering with the same statuses it
   always has. */
async function simplefinSyncUser(uid, daysReq) {
  let conns;
  try { conns = readData(uid).simplefin || []; }
  catch (e) { console.error("simplefin sync read failed:", e.message); throw Object.assign(new Error("Could not read your data file"), { code: "READ" }); }
  if (!conns.length) throw Object.assign(new Error("No SimpleFIN connection yet"), { code: "NOCONN" });

  /* PHASE 1 — network, no lock held (a slow sync must not block the browser's autosave) */
  const sets = [];
  const warnings = [];
  /* A routine sync only needs to cover the gap since the last one, and asking for
     more makes SimpleFIN do real work against the bank every time. A backfill is
     the opposite: it's a one-off, so it asks for everything and accepts being slow.
     120 days was neither — it silently capped how far back Atlas could ever see,
     which meant every average, median and month-over-month figure was computed on
     a window nobody chose. */
  const days = Math.min(SF_MAX_DAYS, Math.max(30, Number(daysReq) || SF_SYNC_DAYS));
  try {
    for (const c of conns) {
      const url = decSecret(c.accessToken);
      if (!url) continue; // undecryptable (SESSION_SECRET changed) — skip rather than crash
      const set = await simplefinFetch(url, days);
      (set.errors || set.errlist || []).forEach((e) => warnings.push(typeof e === "string" ? e : e.msg || "connection error"));
      sets.push(set);
    }
  } catch (e) {
    console.error("simplefin sync error:", e.message);
    throw Object.assign(new Error(e.message), { code: "NET" });
  }

  /* PHASE 2 — merge into current on-disk state under the lock (brief) */
  let newTx = 0, updAcc = 0, updHold = 0, autoCat = 0, xferPairs = 0;
  const retyped = [];
  try {
    await withLock("data:" + uid, () => {
      const d = readData(uid);
      d.accounts = d.accounts || []; d.txns = d.txns || [];
      d.invest = d.invest || { holdings: [], watch: [] };
      d.invest.holdings = d.invest.holdings || []; d.invest.watch = d.invest.watch || [];
      const merchantMem = buildMerchantMemory(d.txns, d.cats);
      for (const set of sets) {
        for (const a of set.accounts || []) {
          const sfId = "sf:" + a.id;
          let acc = d.accounts.find((x) => x.tellerId === sfId);
          if (!acc) {
            acc = {
              id: crypto.randomUUID(), tellerId: sfId,
              name: ((a.org && (a.org.name || a.org.domain)) ? a.org.name || a.org.domain : "") + (a.name ? " " + a.name : "") || a.name || "Account",
              type: guessType(a.name), balance: 0, rate: "",
            };
            acc.name = acc.name.trim().slice(0, 60);
            d.accounts.push(acc);
          }
          /* An account's type is guessed when it is first seen. Guess again if it still
             has the plain default and the name now says something clearer. One the person
             picked is never touched. */
          if (!acc.typeSet && acc.type !== guessType(a.name)) {
            const g = guessType(a.name);
            if (DEBT.includes(g) !== DEBT.includes(acc.type)) retyped.push(acc.name + " → " + g);
            acc.type = g;
          }
          const bal = Number(a.balance);
          if (Number.isFinite(bal)) { acc.balance = DEBT.includes(acc.type) ? Math.abs(bal) : bal; updAcc++; }

          /* Pending rows are transient: SimpleFIN may hand a transaction a NEW id
             when it posts, so keeping the pending copy would double-count the
             purchase. Drop this account's pending rows and take them fresh from
             the response — but remember any category first, keyed by what the
             row looks like rather than by its id, so categorising a pending
             charge isn't undone the moment it clears. */
          const fp = (t) => [t.accountId, Math.round(Math.abs(Number(t.amount)) * 100), String(t.note || "").slice(0, 40)].join("|");
          const keptCats = new Map();
          d.txns = d.txns.filter((x) => {
            if (!x.pending || x.accountId !== acc.id) return true;
            if (x.catId) keptCats.set(fp(x), x.catId);
            return false;
          });

          for (const t of a.transactions || []) {
            const tid = "sf:" + t.id;
            if (d.txns.some((x) => x.tellerId === tid)) continue;
            const amt = Number(t.amount);
            if (!Number.isFinite(amt) || amt === 0) continue;
            /* A pending transaction has posted:0 by definition, and 0 is a valid
               unix timestamp — so trusting it silently dates the row 1970-01-01,
               which then stretches every chart back fifty years. Fall back to
               when it was transacted, then to today. */
            const stamp = Number(t.posted) || Number(t.transacted_at) || Math.floor(Date.now() / 1000);
            const date = new Date(stamp * 1000).toISOString().slice(0, 10);
            const note = String(t.description || t.payee || "").slice(0, 60);
            const kind = classifyKind(amt, acc.type, note);
            const pending = !!t.pending;
            const row = { id: crypto.randomUUID(), tellerId: tid, accountId: acc.id, kind, date,
              amount: Math.round(Math.abs(amt) * 100) / 100, catId: "", note };
            if (pending) row.pending = true;
            /* amounts are stored without a sign, so a transfer has to say which way it went */
            if (kind === "xfer") row.dir = amt < 0 ? -1 : 1;
            const carried = keptCats.get(fp(row));
            row.catId = carried || (kind === "out" ? autoCategorize(note, d.cats, merchantMem, Math.abs(amt)) : "");
            if (row.catId && !carried) autoCat++;
            /* A payment that is really two things is split as it arrives, so nobody has to do it
           by hand every month. */
            const split = splitByRules(row, d.settings?.splitRules);
            if (split) { d.txns.push(...split); newTx += split.length - 1; }
            else d.txns.push(row);
            newTx++;
          }
          /* Brokerage accounts carry a holdings array (undocumented in the spec, but
             real: symbol/shares/cost_basis/market_value). Feed it
             straight into the Invest tab so positions track themselves. */
          for (const h of a.holdings || []) {
            const sym = String(h.symbol || "").trim().toUpperCase();
            const shares = Number(h.shares);
            if (!/^[A-Z0-9.^-]{1,10}$/.test(sym) || !Number.isFinite(shares) || shares <= 0) continue;
            const costRaw = Number(h.cost_basis);
            const cost = Number.isFinite(costRaw) && costRaw > 0 ? Math.round(costRaw * 100) / 100 : 0;
            const ex = d.invest.holdings.find((x) => x.symbol === sym);
            if (ex) { ex.shares = shares; if (cost) ex.cost = cost; ex.src = "simplefin"; }
            else d.invest.holdings.push({ id: crypto.randomUUID(), symbol: sym, shares, cost, src: "simplefin" });
            updHold++;
          }
        }
      }
      xferPairs = markTransferPairs(d.txns);
      const assets = d.accounts.filter((x) => !DEBT.includes(x.type)).reduce((s, x) => s + (+x.balance || 0), 0);
      const debts = d.accounts.filter((x) => DEBT.includes(x.type)).reduce((s, x) => s + (+x.balance || 0), 0);
      const today = new Date().toISOString().slice(0, 10);
      d.history = (d.history || []).filter((h) => h.date !== today);
      /* Only record a real reading: nothing at all means there were no accounts yet. */
      if (assets !== 0 || debts !== 0) d.history.push({ date: today, assets, debts, nw: assets - debts, by: layers(d.accounts) });
      d.history.sort((x, y) => x.date.localeCompare(y.date));
      d.lastSync = new Date().toISOString();
      d._rev = (d._rev || 0) + 1;
      writeData(uid, d);
    });
    /* How deep the bank actually went is a property of the bank, not of Atlas, and
       it decides how much of the app can be trusted — so report it rather than
       leaving the user to infer it from a chart that starts abruptly. */
    const got = sets.flatMap((s) => (s.accounts || []).flatMap((a) => (a.transactions || []).map((t) => Number(t.posted) || 0)))
      .filter(Boolean).sort((x, y) => x - y);
    const iso = (u) => new Date(u * 1000).toISOString().slice(0, 10);
    return { ok: true, newTx, updAcc, updHold, autoCat, xferPairs, retyped, warnings: warnings.slice(0, 3),
      askedDays: days, pulled: got.length, oldest: got.length ? iso(got[0]) : null, newest: got.length ? iso(got[got.length - 1]) : null };
  } catch (e) {
    if (e.code) throw e;                                    // NET from the fetch above
    console.error("simplefin merge failed:", e.message);
    throw Object.assign(new Error("Synced but couldn't save — your existing data was left untouched"), { code: "MERGE" });
  }
}

app.post("/api/simplefin/sync", auth, syncLimiter, async (req, res) => {
  try {
    const summary = await simplefinSyncUser(req.userId, req.body?.days);
    res.json(summary);
    /* New transactions are where most alerts come from, so evaluate right after
       a sync - but AFTER responding, because a push round-trip must never make
       the sync button feel slower. */
    runAlerts(req.userId).catch((e) => console.error("alerts after sync failed:", e.message));
  } catch (e) {
    res.status(e.code === "NOCONN" ? 400 : e.code === "NET" ? 502 : 500).json({ error: e.message });
  }
});

app.delete("/api/simplefin/:id", auth, async (req, res) => {
  try {
    await withLock("data:" + req.userId, () => {
      const d = readData(req.userId);
      d.simplefin = (d.simplefin || []).filter((x) => x.id !== req.params.id);
      d._rev = (d._rev || 0) + 1;
      writeData(req.userId, d);
    });
    res.json({ ok: true });
  } catch (e) { console.error("simplefin removal failed:", e.message); res.status(500).json({ error: "Couldn't remove the connection" }); }
});

/* ---------------- the app itself ----------------
   Every screen is one answer from here, and every change one small action. */
app.use("/api/atlas", atlasRoutes({ auth, readData, mutateUser, tokenFor: githubTokenFor, version: () => mainBundle(),
  think: process.env.ANTHROPIC_API_KEY ? (prompt, uid) => callAnthropic(prompt, false, uid) : null }));

/* ---------------- static client ---------------- */
/* unknown API paths must 404 as JSON, never fall through to index.html */
app.all("/api/*", (req, res) => res.status(404).json({ error: "Not found" }));
/* A client that checks whether a sign-in service lives here must hear no. The front
   page answering for every address would sound like yes. */
app.all("/.well-known/*", (req, res) => res.status(404).json({ error: "Not found" }));
/* where this version used to live */
app.get(["/new", "/new/*"], (req, res) => res.redirect(302, "/"));
const dist = path.join(__dirname, "..", "client", "dist");
if (fs.existsSync(dist)) {
  /* Hashed assets are immutable and can be cached hard. index.html names which
     hashed assets to load, so caching IT is how a browser ends up running last
     week's bundle forever. */
  app.use(express.static(dist, {
    setHeaders: (res, p) => {
      if (p.endsWith("index.html")) res.set("cache-control", "no-store");
      else if (p.includes(path.sep + "assets" + path.sep)) res.set("cache-control", "public, max-age=31536000, immutable");
      /* the painted world: thirty megabytes nobody should download twice. Its
         links carry a version, so a changed picture is a changed address */
      else if (p.includes(path.sep + "art" + path.sep)) res.set("cache-control", "public, max-age=31536000, immutable");
    },
  }));
  app.get("*", (req, res) => {
    res.set("cache-control", "no-store");
    res.sendFile(path.join(dist, "index.html"));
  });
}

/* Body-parser failures reach Express's default handler, which answers with an
   HTML stack page. The client only ever reads JSON, so an oversized save showed
   up as a blank "couldn't save" with nothing to act on. Answer in the shape the
   client speaks, and say which limit was hit. */
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: req.path.startsWith("/api/resume")
      ? "That PDF is too large — 2.5 MB is the limit."
      : "Your data is too large to save in one request. Trimming old transactions or an extra resume will bring it back under." });
  }
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Malformed request body" });
  console.error("unhandled:", err?.message);
  res.status(500).json({ error: "Something went wrong on the server" });
});

/* The cache is always readable; only the scheduled poll is optional. Set
   JOB_POLL=0 for local dev — it has no business hitting forty third-party APIs
   on every restart — and the last poll's results are still served. */
initCache(DATA_DIR);
/* companies anyone is tracking - these boards get the hourly fast lane */
const targetCompanies = () => {
  const out = new Set();
  try {
    for (const f of fs.readdirSync(DATA_DIR)) {
      if (!f.startsWith("data-") || !f.endsWith(".json")) continue;
      const d = readJSON(path.join(DATA_DIR, f), null);
      for (const a of d?.career?.apps || [])
        if (a.company && a.status !== "Rejected" && a.status !== "Withdrawn") out.add(String(a.company).toLowerCase());
    }
  } catch (e) { console.error("target scan failed:", e.message); }
  return out;
};
/* the kinds of work anybody here picked, for themselves or for the person beside them */
const wantedKinds = () => {
  const out = new Set();
  try {
    for (const f of fs.readdirSync(DATA_DIR)) if (f.startsWith("data-") && f.endsWith(".json")) { const d = shape(readJSON(path.join(DATA_DIR, f), {})), P = partnerOf(d); for (const k of [...kindsOf(d.career?.settings), ...(P.on ? P.kinds : [])]) out.add(k); }
  } catch (e) { console.error("job kinds unreadable:", e.message); }
  return [...out];
};
if (process.env.JOB_POLL !== "0") startPolling(DATA_DIR, extraSources, targetCompanies, wantedKinds);

/* Time-based alerts (a bill coming due, a balance sitting low) have no sync to
   ride along with, so they need their own heartbeat. Hourly, because "due in 3
   days" should land during waking hours rather than whenever a sync happened to
   run; the once-ever key on each alert is what stops this being hourly spam. */
if (pushReady && process.env.ALERT_SWEEP !== "0") {
  const sweep = async () => {
    let files = [];
    try { files = fs.readdirSync(DATA_DIR).filter((f) => f.startsWith("data-") && f.endsWith(".json")); }
    catch (e) { return console.error("alert sweep scan failed:", e.message); }
    for (const f of files) {
      const uid = f.slice(5, -5);
      try { await runAlerts(uid); }
      catch (e) { console.error("alert sweep failed for a user:", e.message); }
    }
  };
  const t = setInterval(sweep, 60 * 60 * 1000);
  t.unref();
  setTimeout(sweep, 90 * 1000).unref();   // once shortly after boot, not during it
}

/* ---------------- background bank sync ----------------
   The alerts above are only as fresh as the data under them, and bank data
   that updates when a human remembers a button is stale exactly when it
   matters: "you got paid" should not wait for the app to be opened. So every
   user with a SimpleFIN connection is synced on a cadence, and the alert run
   afterwards is the same one a manual sync triggers — same rules, same
   once-ever keys, so automation cannot make the channel noisier, only
   earlier. AUTO_SYNC=0 turns it off server-wide; AUTO_SYNC_HOURS tunes it;
   a user can opt out in the Bank card (settings.autoSync = false).

   The tick is deliberately more frequent than the cadence: dueForAutoSync
   gates on lastSync, so a 15-minute tick just means a due user is picked up
   promptly, not that anyone syncs every 15 minutes. A failing connection is
   retried at most hourly (lastSync never advanced, but lastTry did) — an
   outage at the bank must not turn into a hammering. */
const AUTO_SYNC = autoSyncConfig();
if (AUTO_SYNC.on) {
  const lastTry = new Map();                     // uid -> ms of last attempt (in-memory; reset on restart is fine)
  const autoTick = async () => {
    let files = [];
    try { files = fs.readdirSync(DATA_DIR).filter((f) => f.startsWith("data-") && f.endsWith(".json")); }
    catch (e) { return console.error("auto-sync scan failed:", e.message); }
    for (const f of files) {
      const uid = f.slice(5, -5);
      if (Date.now() - (lastTry.get(uid) || 0) < 55 * 60 * 1000) continue;
      let d;
      try { d = readData(uid); } catch { continue; }        // corrupt file: the user's own requests will surface it
      if (!dueForAutoSync(d, Date.now(), AUTO_SYNC.hours)) continue;
      lastTry.set(uid, Date.now());
      try {
        const s = await simplefinSyncUser(uid);
        if (s.newTx || s.updAcc) console.log("auto-sync: " + s.newTx + " new txns, " + s.updAcc + " balances updated");
        await runAlerts(uid);
      } catch (e) { console.error("auto-sync failed for a user:", e.message); }
    }
  };
  setInterval(autoTick, 15 * 60 * 1000).unref();
  setTimeout(autoTick, 2 * 60 * 1000).unref();   // shortly after boot, not during it
}

/* bind to loopback only — Caddy (same host) is the sole ingress; never listen on a public interface */
const HOST = process.env.HOST || "127.0.0.1";
app.listen(process.env.PORT || 3001, HOST, () =>
  console.log("Atlas server on http://" + HOST + ":" + (process.env.PORT || 3001))
);
