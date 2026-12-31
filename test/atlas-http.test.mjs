/* The new look's endpoints on a real server, with the old screens' save running
   beside them: neither may undo the other. No network.
   Run: npm test */
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { person, board } from "./fixtures/person.mjs";
import vm from "vm";
import { DO } from "../server/atlas/act.js";
import { manifest, script } from "../client/app/mailscript.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 300) + ", wanted " + b); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-")), PORT = 20000 + Math.floor(Math.random() * 20000), at = "http://127.0.0.1:" + PORT, T = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(dir, "jobs-cache.json"), JSON.stringify(board(T)));
const srv = spawn(process.execPath, ["server/index.js"], { cwd: path.join(import.meta.dirname, ".."), stdio: ["ignore", "ignore", "pipe"],
  env: { PATH: process.env.PATH, DATA_DIR: dir, PORT, JOB_POLL: "0", AUTO_SYNC: "0", ALERT_SWEEP: "0", SESSION_SECRET: "only-for-this-test-0123456789" } });
let log = ""; srv.stderr.on("data", (x) => (log += x));
let cookie = "";
const ask = async (method, url, body, headers = {}) => {
  const r = await fetch(at + url, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const c = r.headers.get("set-cookie"); if (c) cookie = c.split(";")[0];
  return { status: r.status, j: await r.json().catch(() => null) };
};
const stop = (code) => { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(code); };

try {
  for (let i = 0; ; i++) { try { await fetch(at + "/api/me"); break; } catch (e) { if (i > 100) throw new Error("the server never came up: " + log); await new Promise((k) => setTimeout(k, 100)); } }
  const q = "?day=" + T + "&tz=0", see = () => ask("GET", "/api/atlas" + q), go = (a, h) => ask("POST", "/api/atlas/do" + q, a, h);
  eq("signed out, it says nothing", [(await see()).status, (await ask("GET", "/api/atlas/find?q=rent")).status], [401, 401]);
  eq("and does nothing", (await go({ type: "addIdea", t: "x" })).status, 401);
  await ask("POST", "/api/register", { username: "sam", password: "a long password" });
  const fresh = await see(); eq("a brand new account opens", [fresh.status, fresh.j.home.safe, fresh.j.you.name], [200, null, "sam"]);
  eq("and can start from nothing", (await go({ type: "addTrip", n: "The lake", on: "2030-01-01" })).j.life.trips[0].n, "The lake");

  const { _rev, ...d } = person(T), was = (await ask("GET", "/api/data")).j.rev;
  eq("nobody can hand in a whole file", (await ask("PUT", "/api/data", { data: d, rev: was })).status, 404);
  const file = fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, String(f))).find((f) => /data-.*\.json$/.test(f));
  fs.writeFileSync(file, JSON.stringify({ ...d, _rev: was }));
  const v = (await see()).j;
  eq("a full file is read", [v.money.month.now, v.projects.yard.rows.length, v.life.trips.length], [1486.2, 5, 1]);
  eq("no bank token ever leaves", /accessToken|secret/.test(JSON.stringify(v)), false);
  const lastMonth = new Date(Date.parse(T.slice(0, 7) + "-01") - 864e5).toISOString().slice(0, 7), mo = await ask("GET", "/api/atlas/month" + q + "&m=" + lastMonth);
  eq("any month can be asked for", [mo.status, mo.j.m, mo.j.now, mo.j.total > 500], [200, lastMonth, false, true]);
  eq("but only a month", (await ask("GET", "/api/atlas/month" + q + "&m=2026-13")).status, 400);
  eq("without a key there is nobody to ask", (await ask("POST", "/api/atlas/ask" + q, { q: "can I afford a boat?" })).status, 404);
  const front = async (path) => { const r = await fetch(at + path, { redirect: "manual" }); return [r.status, r.headers.get("location")]; };
  eq("the old addresses lead to the only one", [await front("/new"), await front("/new/"), await front("/new/?p=money")], [[302, "/"], [302, "/"], [302, "/"]]);
  const cv = await ask("GET", "/api/atlas/resume"); eq("the resume is handed over as words, and only to its owner", [cv.status, typeof cv.j.text, (await fetch(at + "/api/atlas/resume")).status], [200, "string", 401]);
  const hit = await ask("GET", "/api/atlas/find" + q + "&q=" + encodeURIComponent("noodle"));
  eq("it can be searched", [hit.status, hit.j.hits[0].t, hit.j.paid.n > 1], [200, "Noodle House", true]);
  const bill = v.money.bills.rows[0], t = await go({ type: "bill", key: bill.key, paid: true });
  eq("a tick comes back done", [t.status, t.j.money.bills.rows[0].paid, t.j.rev], [200, true, v.rev + 1]);
  const after = (await go({ type: "addHabit", n: "Stretch" })).j;
  eq("the next thing leaves it be", [after.money.bills.rows.find((b) => b.key === bill.key).paid, after.life.habits.at(-1).n], [true, "Stretch"]);
  const ids = after.career.openings.rows.slice(0, 2).map((x) => x.id), sent = await go({ type: "apply", ids });
  eq("applying takes the jobs from the server's own list", sent.j.career.queue.rows.filter((x) => x.state === "approved").length, 2);
  eq("another site can't press the buttons", (await go({ type: "addIdea", t: "x" }, { origin: "https://evil.example" })).status, 403);
  const bad = await go({ type: "constructor" }); eq("nonsense is refused in words", [bad.status, bad.j.error], [400, "Unknown action."]);
  eq("a missing thing says it's gone", (await go({ type: "dropIdea", id: "zz" })).status, 404);
  eq("and none of that moved the file on", (await see()).j.rev, sent.j.rev);
  const many = await Promise.all(Array.from({ length: 12 }, (_, i) => go({ type: "addIdea", t: "idea " + i })));
  eq("twelve taps at once all land", [many.every((x) => x.status === 200), (await see()).j.projects.ideas.rows.length], [true, d.work.ideas.length + 12]);
  /* taking things back */
  const had = (await see()).j.projects.ideas.rows.length, gone = await go({ type: "dropIdea", id: (await see()).j.projects.ideas.rows[0].id });
  eq("removing something offers it back", [gone.j.gone, typeof gone.j.undo], [true, "string"]);
  const again = await ask("POST", "/api/atlas/undo" + q, { id: gone.j.undo }); eq("and it comes back", [again.status, again.j.projects.ideas.rows.length], [200, had]);
  eq("but only once", (await ask("POST", "/api/atlas/undo" + q, { id: gone.j.undo })).status, 404);
  const redo = (b = {}) => ask("POST", "/api/atlas/redo" + q, b), rows = async () => (await see()).j.projects.ideas.rows.length, r1 = await redo({ id: again.j.redo }); eq("an undo can be redone", [r1.status, r1.j.say, await rows()], [200, "Redone", had - 1]);
  await ask("POST", "/api/atlas/undo" + q, { id: r1.j.undo }); eq("and undone again", await rows(), had);
  await go({ type: "addIdea", t: "a new road" }); const r2 = await redo(); eq("a new change leaves nothing to redo", [r2.status, r2.j.error], [404, "Nothing to redo."]); await ask("POST", "/api/atlas/undo" + q, {});
  eq("signed out, there is no redo", (await fetch(at + "/api/atlas/redo", { method: "POST" })).status >= 401, true);
  eq("adding something doesn't ask", (await go({ type: "addIdea", t: "one more" })).j.gone, false);
  await ask("POST", "/api/atlas/undo" + q, {}); eq("the last thing you did, without saying which", (await see()).j.projects.ideas.rows.some((x) => x.t === "one more"), false);

  /* the two doors for things that can't sign in */
  const me = cookie, out = async (method, path, body, headers = {}) => { cookie = ""; const r = await ask(method, path, body, headers); cookie = me; return r; };
  eq("a stranger can't make a key", (await out("POST", "/api/atlas/key" + q, { for: "mail" })).status, 401);
  const k1 = (await ask("POST", "/api/atlas/key" + q, { for: "mail" })).j.key, kf = (await ask("POST", "/api/atlas/key" + q, { for: "feed" })).j.key;
  eq("the file never holds the key itself", (await ask("GET", "/api/data")).j.data.mail.key === k1 || JSON.stringify((await ask("GET", "/api/data")).j).includes(k1.split(".")[1]), false);
  const cal = async (k) => { const r = await fetch(at + "/api/atlas/calendar/" + k + ".ics"); return [r.status, (await r.text()).slice(0, 15)]; };
  eq("the calendar opens with its own key and no other", [await cal(kf), (await cal(k1))[0], (await cal("x"))[0], (await cal(kf.slice(0, -1) + (kf.endsWith("A") ? "B" : "A")))[0]], [[200, "BEGIN:VCALENDAR"], 404, 404, 404]);
  eq("the calendar's key can't hand in mail", (await out("POST", "/api/atlas/mail", { l: [] }, { authorization: "Bearer " + kf })).status, 401);
  eq("the mail key can't read anything", (await out("GET", "/api/atlas" + q, null, { authorization: "Bearer " + k1 })).status, 401);

  /* Claude's door, spoken to the way Claude does */
  const kc = (await ask("POST", "/api/atlas/key" + q, { for: "claude" })).j.key, tell = async (method, params, id = 1, key = kc) => { const r = await fetch(at + "/api/atlas/claude/" + key, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", ...(id ? { id } : {}), method, params }) }); return [r.status, r.status === 200 ? await r.json() : null]; };
  const use = async (name, args = {}) => { const r = (await tell("tools/call", { name, arguments: args }))[1].result; return [!!r.isError, r.content[0].text]; };
  const hi = (await tell("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude", version: "1" } }))[1].result;
  eq("hello", [hi.protocolVersion, hi.serverInfo.name, (await tell("notifications/initialized", {}, 0))[0], (await tell("tools/list"))[1].result.tools.map((t) => t.name)], ["2025-06-18", "atlas", 202, ["atlas_look", "atlas_add", "atlas_undo"]]);
  eq("only with its own key", [(await tell("ping", {}, 1, kf))[0], (await tell("ping", {}, 1, k1))[0], (await fetch(at + "/api/atlas/claude/" + kc)).status, (await fetch(at + "/.well-known/oauth-protected-resource")).status], [404, 404, 405, 404]);
  const put1 = await use("atlas_add", { lines: "event | 2030-02-03 18:00 | Museum night\nproject | Kite | cut the frame" }), looked = [await use("atlas_look", { section: "projects" }), await use("atlas_look", { section: "today" })];
  eq("it adds, and can see that it did", [put1[0], /2 added/.test(put1[1]), looked[0][1].includes('"Kite"'), looked[1][0]], [false, true, true, false]);
  eq("the same again changes nothing", /added/.test((await use("atlas_add", { lines: "project | Kite | cut the frame" }))[1]), false);
  const all = (await Promise.all(["today", "calendar", "projects", "career", "life", "money"].map((section) => use("atlas_look", { section })))).map((x) => x[1]).join("\n");
  eq("no money unless it is allowed, and never a key", [/"balance"|\$|"cash"|\bRent\b|accessUrl|secret/i.test(all), /turned off/.test(all)], [false, true]);
  await go({ type: "claudeMoney", on: true }); eq("allowed", /"cash"/.test((await use("atlas_look", { section: "money" }))[1]), true);
  await use("atlas_add", { lines: "idea | A lamp that follows you" }); const took = await use("atlas_undo"); eq("and takes back only its own", [took[1], (await see()).j.projects.ideas.rows.some((x) => /lamp/.test(x.t)), (await see()).j.projects.yard.rows.some((p) => p.n === "Kite")], ["Undone.", false, true]);
  eq("nonsense is answered, not obeyed", [(await use("atlas_add", { lines: "drop everything" }))[0], (await use("atlas_look", { section: "bank" }))[0], (await tell("resources/list"))[1].error.code], [true, true, -32601]);
  await ask("POST", "/api/atlas/key" + q, { for: "claude", off: true }); eq("turned off is off", (await tell("ping"))[0], 404);

  /* the script itself, in a stand-in for Google */
  const b64 = (s) => Buffer.from(s).toString("base64url"), M = [
    { id: "m1", h: { From: "Zephyr Labs Careers <jobs@zephyr.example>", Subject: "Thank you for applying to Zephyr Labs" }, p: { mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data: b64("Thank you for applying for the Graphic Designer position at Zephyr Labs.") } }, { mimeType: "text/html", body: { data: b64("<b>x</b>") } }] } },
    { id: "m2", h: { From: "Zephyr Labs <jobs@zephyr.example>", Subject: "Zephyr Labs application" }, p: { mimeType: "text/html", body: { data: [...Buffer.from("<style>p{}</style><p>Unfortunately, we won&#39;t be moving forward with your application.</p>")] } } },
    { id: "m3", h: { From: "Casey <casey@home.example>", Subject: "Your application of sunscreen" }, p: { mimeType: "text/plain", body: { data: b64("Wear it.") } } }];
  const google = (msgs) => {
    const props = {}, posts = [], logs = [], trig = [];
    const g = { console: { log: (x) => logs.push(x) }, JSON, Number, Date, Error,
      ScriptApp: { getProjectTriggers: () => trig, deleteTrigger: (t) => trig.splice(trig.indexOf(t), 1), newTrigger: (f) => ({ timeBased: () => ({ everyHours: (n) => ({ create: () => trig.push([f, n]) }) }) }) },
      PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => (props[k] = v) }) },
      Session: { getScriptTimeZone: () => "America/New_York" }, Utilities: { formatDate: (d) => d.toISOString().slice(0, 10), newBlob: (d) => ({ getDataAsString: () => Buffer.from(d).toString() }), base64DecodeWebSafe: (s) => [...Buffer.from(s, "base64url")] },
      Gmail: { Users: { Messages: { list: () => (msgs.length ? { messages: msgs.map((m) => ({ id: "id-" + m.id })) } : {}), get: (_, id) => { const m = msgs.find((x) => "id-" + x.id === id); return { internalDate: String(Date.now() - 1000), snippet: "", payload: { ...m.p, headers: Object.entries(m.h).map(([name, value]) => ({ name, value })) } }; } } } },
      UrlFetchApp: { fetch: (url, o) => { posts.push([url, o]); return { getResponseCode: () => 200, getContentText: () => '{"changed":0}' }; } } };
    return { g, posts, logs, trig };
  };
  const G = google(M), code = script(at, k1); vm.runInNewContext(code + "\nstart();", G.g);
  eq("it sets itself to look every hour, once", G.trig, [["check", 1]]);
  const [url, o] = G.posts[0], handed = await out("POST", url.replace(at, ""), JSON.parse(o.payload), { authorization: o.headers.Authorization });
  eq("what it sends is understood: applied, then turned down", [handed.status, handed.j.changed], [200, 2]);
  const after_ = (await see()).j; eq("and Career knows", [after_.career.mail.log.map((x) => [x.co, x.say]), after_.career.mail.on, after_.career.road.rows.some((x) => x.co === "Zephyr Labs")], [[["Zephyr Labs", "turned down"], ["Zephyr Labs", "application received"]], true, false]);
  vm.runInNewContext(code + "\ncheck();", G.g); eq("the next look doesn't send them again", JSON.parse(G.posts.at(-1)[1].payload).l, []);
  const E = google([]); vm.runInNewContext(code + "\ncheck();", E.g); eq("an empty hour still says it looked", E.posts.length, 1);
  const may = JSON.parse(manifest(at)); eq("it may read mail and not touch it, and talk to nobody but Atlas", [may.oauthScopes.filter((x) => /gmail|mail/.test(x)), may.urlFetchWhitelist], [["https://www.googleapis.com/auth/gmail.readonly"], [at + "/api/atlas/"]]);
  const k2 = (await ask("POST", "/api/atlas/key" + q, { for: "mail" })).j.key; eq("a new key ends the old one", [(await out("POST", "/api/atlas/mail", { l: [] }, { authorization: "Bearer " + k1 })).status, (await out("POST", "/api/atlas/mail", { l: [] }, { authorization: "Bearer " + k2 })).status], [401, 200]);
  await ask("POST", "/api/atlas/key" + q, { for: "mail", off: true }); eq("and it can be turned off", (await out("POST", "/api/atlas/mail", { l: [] }, { authorization: "Bearer " + k2 })).status, 401);
  eq("nothing blew up on the server", /TypeError|ReferenceError/.test(log) ? log.slice(0, 400) : "", "");
  console.log("\n" + pass + " passed, " + fail + " failed (" + Object.keys(DO).length + " actions)");
} catch (e) { console.error(e, log); stop(1); }
stop(fail ? 1 : 0);
