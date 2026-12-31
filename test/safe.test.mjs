/* What comes in from outside: words that aren't words, addresses that point somewhere
   they shouldn't, and requests that once stopped the whole server. Run: npm test */
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { decoy, flat, pushHost, word } from "../server/safe.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 500) + ", wanted " + String(b).slice(0, 500)); } };

console.log("words");
eq("only words are words", ["sam", 7, true, null, undefined, { toString: 1 }, ["a"], () => 1].map((v) => word(v)), ["sam", "7", "true", "", "", "", "", ""]);
eq("one line, and only so long", flat("a\r\nb\u2028c", 4), "a b ");
eq("notifications go to the companies that send them", ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x", "http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://fcm.googleapis.com.evil.example/x", "https://169.254.169.254/", "nonsense"].map((u) => !!pushHost(u)), [true, true, true, false, false, false, false, false]);
eq("a name nobody has always gets the same answer", [decoy("s", "a")[0].id === decoy("s", "a")[0].id, decoy("s", "a")[0].id === decoy("s", "b")[0].id], [true, false]);

console.log("requests");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-")), PORT = 20000 + Math.floor(Math.random() * 20000), at = "http://127.0.0.1:" + PORT;
const srv = spawn(process.execPath, [new URL("../server/index.js", import.meta.url).pathname], { env: { PATH: process.env.PATH, DATA_DIR: dir, PORT, JOB_POLL: "0", AUTO_SYNC: "0", ALERT_SWEEP: "0", INVITE_CODE: "let me in", SESSION_SECRET: "only-for-this-test-0123456789" } });
let up = true; srv.on("exit", () => (up = false));
const post = async (p, body, cookie, method = "POST") => { const r = await fetch(at + "/api/" + p, { method, headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); return { s: r.status, c: (r.headers.get("set-cookie") || "").split(";")[0], j: await r.json().catch(() => null) }; };
try {
  for (let i = 0; i < 100; i++) { try { await fetch(at + "/api/me"); break; } catch { await new Promise((k) => setTimeout(k, 100)); } }
  const me = { username: "sam", password: "a long password" };
  eq("nobody gets in without the invite", (await post("register", me)).s !== 200, true);
  const r = await post("register", { ...me, invite: "let me in" }); {
    eq("and with it, they do", r.s, 200);
    const c = r.c, d = (await post("data", undefined, c, "GET")).j;
    eq("a new account is empty", Object.values(d.data).filter((v) => Array.isArray(v) && v.length).length, 0);
    for (const v of [{ type: { toString: 1 } }, { type: "addIdea", t: { toString: 1 } }, { type: "app", id: { toString: 1 } }, { type: "fill", text: { toString: 1 } }, { type: "__proto__" }, [], null]) await post("atlas/do?day=2026-12-31&tz=0", v, c);
    eq("odd taps don't stop it either", up, true);
    eq("deleting needs the password", (await post("account/delete", { username: "sam", password: "wrong" }, c)).s !== 200, true);
    eq("and then it's gone", [(await post("account/delete", me, c)).s, fs.readdirSync(dir, { recursive: true }).filter((f) => /data-/.test(f)).length], [200, 0]);
  }
  const odd = [{ toString: 1 }, ["a"], null, 5, "x".repeat(9000)], doors = ["login", "register", "login/recovery", "webauthn/auth/options", "webauthn/auth/verify"];
  for (const p of doors) { for (const v of odd) await post(p, { username: v, password: v, code: v, invite: v, response: v, id: v }); eq(p + " takes nonsense and stays up", up, true); }
  eq("still answering", (await fetch(at + "/api/me")).status, 200);
} finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
