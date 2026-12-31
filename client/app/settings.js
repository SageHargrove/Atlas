/* Behind the scenes: the bank, the numbers the sums start from, alerts, signing
   in, and your data. It opens over whatever you were looking at, one thing at a
   time, and only asks the server about the one you open. */
import { el, html, all, adder, brief, cap, copy, link, press, pressed, some, usd } from "./parts.js";
import { lookForm } from "./look.js";
import { manifest, script } from "./mailscript.js";
import { call, load, newKey, store, sync, today } from "./store.js";
import { gridOf } from "../../server/atlas/claudeLines.js";
import { parseICS } from "../rules/agenda.js";

const err = (e) => el`<p class="lede bad">${e.message}</p>`;
/* a button that says what it is doing, and what went wrong */
const press1 = (b, busy, f, say) => b.addEventListener("click", async () => {
  const was = b.textContent;
  b.disabled = true;
  b.textContent = busy;
  try { await f(b); } catch (e) { if (e?.name !== "NotAllowedError") say(e.message); }
  b.disabled = false;
  if (b.textContent === busy) b.textContent = was;
});
/* for the ones there is no way back from: the second press is the one that counts */
const twice = (b, sure, f) => {
  let t = 0;
  b.addEventListener("click", () => {
    if (b.dataset.sure) { clearTimeout(t); delete b.dataset.sure; return f(); }
    const was = b.textContent;
    b.dataset.sure = 1;
    b.textContent = sure;
    t = setTimeout(() => { delete b.dataset.sure; b.textContent = was; }, 4000);
  });
};
const ago = (iso) => { const h = (Date.now() - Date.parse(iso)) / 36e5; return !(h >= 0) ? "" : h < 1 ? "in the last hour" : h < 36 ? some(Math.round(h), "hour") + " ago" : some(Math.round(h / 24), "day") + " ago"; };

/* ---------- yours ----------
   Which of the pages you want. */
function mine(c) {
  const M = store.view.mine, p = el`<div>${M.fresh ? html`<p class="lede">Turn off what you won't use.</p>` : ""}<ul class="yours">${M.places.map((x) => html`<li><label class="flip"><input type="checkbox" data-k="on-${x.id}" data-id="${x.id}" ${x.off ? "" : html`checked`}><span>${x.n}</span></label></li>`)}</ul><p class="note">Hidden pages keep their data.</p>${M.fresh ? html`<div class="two"><button type="button" class="go next">Next: job search</button><button type="button" class="quiet done">Done</button></div>` : ""}</div>`;
  all(p, "[data-id]").forEach((q) => q.addEventListener("change", async () => { if (!(await c.do({ type: "place", id: q.dataset.id, off: !q.checked }))) q.checked = !q.checked; }));
  p.querySelector(".next")?.addEventListener("click", async () => { await c.do({ type: "chosen" }); c.open("jobs"); });
  p.querySelector(".done")?.addEventListener("click", async () => { await c.do({ type: "chosen" }); c.close(); });
  return p;
}
function jobs(c) {
  const E = store.view.you.employers || {}, p = el`<div><p class="lede">Checks employers a few times a day.</p>${E.reading ? html`<p class="note">${E.reading.toLocaleString("en-US")} employers.${E.left ? ` ${E.left.toLocaleString("en-US")} more to check.` : ""}</p>` : ""}</div>`;
  p.append(lookForm(c, store.view.career.openings.look, { saved: () => c.again() }));
  return p;
}

/* ---------- the bank ---------- */
function bank(c) {
  const Y = store.view.you, p = el`<div><ul class="kept">${(Y.banks || []).map((b) => html`<li><span>${b.n}<small>${b.on ? `connected ${brief(b.on)}` : ""}</small></span><button type="button" class="quiet" data-id="${b.id}">Disconnect</button></li>`)}</ul>${Y.banks?.length ? html`<div class="two"><button type="button" class="go">Check again</button><button type="button" class="quiet deep">Import older transactions</button></div><p class="note">Syncs a few times a day. ${Y.synced ? `Last synced ${ago(Y.synced)}.` : ""} Imports go back up to 7 years, depending on your bank.</p>` : html`<p class="lede">Read-only, through SimpleFIN. Atlas never sees your bank password.</p><ol class="steps"><li>Sign up at ${link("https://beta-bridge.simplefin.org/", "SimpleFIN Bridge")} and add your bank. About $15 a year.</li><li>Under Apps, create a setup token.</li><li>Paste it here. It works once.</li></ol>`}<div class="tools"></div></div>`;
  all(p, "[data-id]").forEach((b) => twice(b, "Disconnect? Transactions stay", async () => { try { await call("DELETE", "simplefin/" + b.dataset.id); await load(); c.redraw(); c.again(); } catch (e) { c.toast(e.message); } }));
  const said = (r) => (r.newTx ? cap(some(r.newTx, "new transaction")) : "No new transactions") + (r.oldest ? `, going back to ${brief(r.oldest)} ${r.oldest.slice(0, 4)}` : "");
  const go = p.querySelector(".go"), deep = p.querySelector(".deep");
  if (go) press1(go, "Checking", async () => { c.toast(said(await sync())); c.redraw(); c.again(); }, c.toast);
  if (deep) press1(deep, "Asking your bank", async () => { c.toast(said(await sync(2555))); c.redraw(); c.again(); }, c.toast);
  p.querySelector(".tools").append(adder({ ...c, do: async (a) => { await sync().catch((e) => c.toast(e.message)); await load(); c.redraw(); c.again(); return !!a; } }, { id: "token", say: Y.banks?.length ? "Connect another" : "Paste the token", open: !Y.banks?.length, go: "Connect", fields: [{ k: "setupToken", say: "Setup token", need: 1, max: 4000, wide: 1 }], async make(v, say) { say("Connecting"); await call("POST", "simplefin/claim", v); say("Reading your accounts"); return v; } }));
  return p;
}

/* ---------- what the sums start from ---------- */
function sums(c) {
  const S = store.view.set, p = el`<div><form class="limit" data-k="lands"><label for="set-lands">Take-home pay a month</label><input id="set-lands" inputmode="decimal" value="${S.lands ? usd(S.lands) : ""}" placeholder="$3,200" maxlength="10"><button class="quiet" type="submit">Save</button></form><p class="note">After tax.</p><form class="limit" data-k="living"><label for="set-living">Cost of living</label><input id="set-living" inputmode="decimal" value="${S.living}" maxlength="5"><button class="quiet" type="submit">Save</button></form><p class="note">100 is the US average.</p><form class="limit" data-k="growth"><label for="set-growth">Investments grow, % a year</label><input id="set-growth" inputmode="decimal" value="${S.growth}" maxlength="5"><button class="quiet" type="submit">Save</button></form><p class="note">Stocks average about 7% after inflation.</p></div>`;
  all(p, "form").forEach((f) => f.addEventListener("submit", async (e) => { e.preventDefault(); if (await c.do({ type: "setting", [f.dataset.k]: f.querySelector("input").value || 0 })) c.toast("Saved"); }));
  return p;
}

/* ---------- alerts ----------
   Each of these is a promise that Atlas will interrupt you for that and nothing else. */
const RING = [["paid", "Paycheck or deposit", (s) => `Income over ${usd(s.paidAt)}.`], ["low", "Low balance", (s) => `Checking and savings under ${(s.lowTiers || []).map(usd).join(", ")}.`], ["big", "Large charge", (s) => `Anything over ${usd(s.bigAt)}.`], ["sub", "A new subscription", () => "Same amount three months in a row."], ["budget", "Over budget", () => "At most once a month."], ["bill", "Upcoming bill", (s) => `Over ${usd(s.billBig)}, or more than your balance, ${some(s.billDays, "day")} ahead.`]];
const key8 = (s) => Uint8Array.from(atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0));
async function alerts(c) {
  const can = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window, info = await call("GET", "push/key");
  if (!info.ready) return el`<p class="lede">Notifications aren't set up. See the setup guide.</p>`;
  if (!can) return el`<p class="lede">Not supported in this browser. On iPhone, tap Share, Add to Home Screen, then open Atlas there.</p>`;
  const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(), S = info.settings, p = el`<div><div class="two"><button type="button" class="${sub ? "quiet" : "go"} ring">${sub ? "Turn off on this device" : "Turn on for this device"}</button>${sub ? html`<button type="button" class="quiet test">Send a test</button>` : ""}</div><ul class="ticks">${RING.map(([k, t, say]) => html`<li><button type="button" aria-pressed="${!!S[k]}" data-k="${k}"><i></i><span>${t}<small>${say(S)}</small></span></button></li>`)}</ul><p class="note">Notifications never include balances.</p><div class="tools"></div></div>`;
  press1(p.querySelector(".ring"), sub ? "Turning them off" : "Turning them on", async () => {
    if (sub) { await sub.unsubscribe().catch(() => {}); await call("POST", "push/unsubscribe", { endpoint: sub.endpoint }); }
    else {
      const ok = await Notification.requestPermission();
      if (ok !== "granted") throw new Error(ok === "denied" ? "Blocked by your browser. Allow notifications for this site, then try again." : "Notifications are blocked.");
      const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key8(info.key) });
      await call("POST", "push/subscribe", { sub: s.toJSON() });
    }
    c.again();
  }, c.toast);
  const test = p.querySelector(".test");
  if (test) press1(test, "Sending", async () => { const r = await call("POST", "push/test", {}); c.toast(r.sent ? "Sent" : "No device received it"); }, c.toast);
  const save = async (x) => { try { await call("PUT", "push/settings", { settings: x }); c.again(); } catch (e) { c.toast(e.message); } };
  all(p, ".ticks button").forEach((b) => b.addEventListener("click", () => { const v = !pressed(b); press(b, v); save({ [b.dataset.k]: v }); }));
  p.querySelector(".tools").append(adder({ ...c, do: async (a) => { await save(a); return true; } }, { id: "ring", say: "Change the amounts", go: "Save", fields: [{ k: "paidAt", say: "Income over", v: S.paidAt, mode: "numeric" }, { k: "bigAt", say: "A charge over", v: S.bigAt, mode: "numeric" }, { k: "lowTiers", say: "Low at", v: (S.lowTiers || []).join(", ") }, { k: "billBig", say: "A bill over", v: S.billBig, mode: "numeric" }, { k: "billDays", say: "Days ahead", v: S.billDays, mode: "numeric" }], make: (v) => ({ paidAt: +v.paidAt, bigAt: +v.bigAt, lowTiers: v.lowTiers, billBig: +v.billBig, billDays: +v.billDays }) }));
  return p;
}

/* ---------- signing in ---------- */
let codes = null;
async function door(c) {
  const S = await call("GET", "security"), p = el`<div>${codes ? html`<div class="codes"><p class="lede"><b>Save these now, off this device.</b> Each works once. They won't be shown again.</p><p class="code">${codes.map((x) => html`<span>${x}</span>`)}</p><div class="two"><button type="button" class="go copy">Copy</button><button type="button" class="quiet done">Done</button></div></div>` : ""}
    <h4>Passkeys</h4><ul class="kept">${S.passkeys.map((k) => html`<li><span>${k.name}<small>${k.added ? `added ${brief(k.added.slice(0, 10))}` : ""}</small></span><button type="button" class="quiet" data-key="${k.id}">Remove</button></li>`)}</ul><div class="two"><button type="button" class="${S.passkeys.length ? "quiet" : "go"} add">Add this device</button></div>
    <h4>Recovery codes</h4><p class="lede">${S.recoveryRemaining ? `${cap(some(S.recoveryRemaining, "recovery code"))} left.` : "No recovery codes yet."}</p><div class="two"><button type="button" class="quiet new">${S.recoveryRemaining ? "Make new ones" : "Make recovery codes"}</button></div>
    <h4>Password</h4><div class="tools"></div>${S.passkeys.length ? html`<div class="two"><button type="button" class="quiet only">${S.passwordDisabled ? "Allow password sign-in" : "Passkeys only"}</button></div>` : ""}
    <h4>Recent sign-ins</h4><ul class="rows">${S.logins.slice(0, 5).map((l) => html`<li><time>${brief(String(l.at).slice(0, 10))}</time><span>${l.method}</span><b>${l.ip}</b></li>`)}</ul>
    <div class="two"><button type="button" class="quiet others">Sign out everywhere else</button><button type="button" class="quiet out">Sign out</button></div></div>`;
  const on = (q, f) => p.querySelector(q)?.addEventListener("click", f);
  on(".copy", async () => c.toast((await copy(codes.join("\n"))) ? "Copied" : "Couldn't copy"));
  on(".done", () => { codes = null; c.again(); });
  all(p, "[data-key]").forEach((b) => twice(b, "Remove? Can't be undone", async () => { try { await call("DELETE", "webauthn/" + b.dataset.key); c.again(); } catch (e) { c.toast(e.message); } }));
  press1(p.querySelector(".add"), "Waiting for your device", async () => {
    const { startRegistration } = await import("@simplewebauthn/browser"), optionsJSON = await call("POST", "webauthn/register/options", {});
    await call("POST", "webauthn/register/verify", { cred: await startRegistration({ optionsJSON }), label: (navigator.userAgentData?.platform || navigator.platform || "This device").slice(0, 30) });
    c.toast("Passkey added");
    c.again();
  }, c.toast);
  const make = async () => { try { codes = (await call("POST", "recovery/generate", {})).codes; c.again(); } catch (e) { c.toast(e.message); } };
  if (S.recoveryRemaining) twice(p.querySelector(".new"), "Replace the old codes?", make); else on(".new", make);
  if (S.passkeys.length) twice(p.querySelector(".only"), S.passwordDisabled ? "Turn the password back on?" : "Turn off password sign-in?", async () => { try { await call("POST", "security/password-login", { enabled: !!S.passwordDisabled }); c.again(); } catch (e) { c.toast(e.message); } });
  twice(p.querySelector(".others"), "Sign out other devices?", async () => { try { await call("POST", "logout-all", {}); c.toast("Signed out everywhere else"); } catch (e) { c.toast(e.message); } });
  on(".out", async () => { await call("POST", "logout", {}).catch(() => {}); location.reload(); });
  p.querySelector(".tools").append(adder({ ...c, do: async (v) => { try { await call("POST", "password", v); c.toast("Password changed. Other devices were signed out"); return true; } catch (e) { c.toast(e.message); return false; } } }, { id: "pass", say: "Change password", go: "Save", fields: [{ k: "current", say: "Current password", type: "password", auto: "current-password", need: 1 }, { k: "next", say: "New password (8+ characters)", type: "password", auto: "new-password", need: 1 }], make: (v) => v }));
  return p;
}

/* ---------- a file from the bank ---------- */
function file(c) {
  const L = store.view.money.accounts, mine = [...L.have, ...L.owe].filter((a) => a.hand), p = el`<div><p class="lede">Download a CSV from your bank's website, then pick it here.</p><form class="form"><div class="field wide"><label for="csv">File</label><input id="csv" type="file" accept=".csv,text/csv" required></div><div class="field wide"><label for="csv-to">Account</label><select id="csv-to">${mine.map((a) => html`<option value="${a.id}">${a.n}</option>`)}<option value="">New checking account</option></select></div><label class="flip"><input type="checkbox" id="csv-flip"><span>Purchases are positive numbers in this file</span></label><p class="note say" role="status"></p><button class="go" type="submit" disabled>Import</button></form></div>`, f = p.querySelector("form"), go = f.querySelector(".go"), say = f.querySelector(".say");
  let rows = [];
  f.querySelector("#csv").addEventListener("change", async (e) => {
    const x = e.target.files[0];
    if (!x) return;
    const { readBankFile } = await import("../rules/bankFile.js"), got = x.size > 8e6 ? { rows: [], bad: 0 } : readBankFile(await x.text());
    rows = got.rows;
    go.disabled = !rows.length;
    /* a card's file is mostly purchases, so mostly plus means they are written that way */
    f.querySelector("#csv-flip").checked = rows.filter((q) => q.v > 0).length > rows.length * 0.7;
    say.textContent = rows.length ? `${cap(some(rows.length, "transaction"))} found.${got.bad ? ` ${got.bad} ${got.bad === 1 ? "line" : "lines"} skipped.` : ""}` : "No transactions found in that file.";
  });
  f.addEventListener("submit", async (e) => { e.preventDefault(); go.disabled = true; if (await c.do({ type: "bankFile", acc: f.querySelector("#csv-to").value, flip: f.querySelector("#csv-flip").checked, l: rows.slice(-10000) })) c.again(); else go.disabled = false; });
  return p;
}

/* ---------- your data ---------- */
function data(c) {
  const p = el`<div><p class="lede">Bank keys and resume PDFs aren't included.</p><div class="two"><button type="button" class="go">Download everything</button><button type="button" class="quiet">Transactions as CSV</button></div><div class="tools"></div></div>`;
  const give = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  press1(p.querySelector(".go"), "Downloading", async () => give(`atlas-${today()}.json`, JSON.stringify((await call("GET", "data")).data, null, 2), "application/json"), c.toast);
  press1(p.querySelector(".quiet"), "Downloading", async () => {
    const d = (await call("GET", "data")).data, name = (l, x) => (l || []).find((y) => y.id === x)?.name || "", q = (v) => (/[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? "")).replace(/^(?=[=+@])/, "'");
    give(`atlas-payments-${today()}.csv`, [["date", "kind", "category", "amount", "account", "note"], ...[...(d.txns || [])].sort((a, b) => String(a.date).localeCompare(String(b.date))).map((t) => [t.date, { in: "income", out: "spent" }[t.kind] || "moved", name(d.cats, t.catId), t.amount, name(d.accounts, t.accountId), t.note])].map((r) => r.map(q).join(",")).join("\n"), "text/csv");
  }, c.toast);
  const gone = { ...c, do: async (v) => { try { await call("POST", "account/delete", v); location.reload(); return true; } catch (e) { c.toast(e.message); return false; } } };
  p.querySelector(".tools").append(adder(gone, { id: "gone", say: "Delete account", go: "Delete everything", fields: [{ k: "username", say: "Type your username. This can't be undone.", need: 1, max: 24 }, { k: "password", say: "Password", type: "password", auto: "current-password", need: 1 }], make: (v) => v }));
  return p;
}

/* ---------- from Claude ----------
   Claude can read what you have elsewhere, Atlas can't. So it writes lines, and
   you paste them. Reading your mail for news about jobs is the same thing. */
const KINDS = "Reply with nothing but lines like these in a code block, and never guess a date. " + gridOf;
const MAIL = `Look through my email from the last two weeks for news about jobs I applied to: confirmations, rejections, assessments, interview invitations, offers. Ignore newsletters and job alerts. One line for each job, using the company's usual name, and the job title when the email says it.\n\n`;
const ME = `Fill in my personal app, Atlas, from what you know about me: my projects and what is next on each, dates that are coming, jobs I'm in the middle of, certifications, things I want to read, play or watch. Only what I told you or what is in my files, nothing made up.\n\n`;
function claude(c) {
  const p = el`<div><p class="lede">Copy a prompt into Claude, then paste the reply here.</p><div class="two"><button type="button" class="go">Copy email prompt</button><button type="button" class="quiet">Copy fill-in prompt</button></div><form class="form"><div class="field wide"><label for="fill">Claude's reply</label><textarea id="fill" rows="6" placeholder="job | Company | Job title | interview | 2027-01-08 | Call with the team"></textarea></div><button class="go" type="submit">Import</button></form></div>`;
  const [a, b] = p.querySelectorAll(".two button"), give = (e, t) => e.addEventListener("click", async () => c.toast((await copy(t + KINDS)) ? "Copied. Paste it into Claude" : "Couldn't copy"));
  give(a, MAIL); give(b, ME);
  p.querySelector("form").addEventListener("submit", async (e) => { e.preventDefault(); const t = p.querySelector("textarea"); if (t.value.trim() && (await c.do({ type: "fill", text: t.value }))) t.value = ""; });
  return p;
}

/* ---------- Claude, directly ----------
   The same thing without the copying: a private link you add to Claude once. */
let line = "";
function direct(c) {
  const Y = store.view.you.claude, url = line && `${location.origin}/api/atlas/claude/${line}`;
  const p = el`<div>${url ? html`<ol class="steps"><li>In Claude, open Settings, then Connectors, and add a custom connector.</li><li>Name it Atlas and paste this link. <button type="button" class="quiet copy">Copy the link</button></li><li>Leave sign-in empty, then connect.</li></ol><p class="note">Shown once. Anyone with this link can read and add to your Atlas.</p><div class="two"><button type="button" class="quiet done">Done</button></div>`
    : html`<p class="lede">${Y.on ? `On. ${Y.last ? `Last used ${ago(Y.last)}.` : "Not used yet."}` : "Tell Claude things in any chat. It adds them here."}</p><p class="note">Claude can look, add and undo. It can't delete.</p>${Y.on ? html`<label class="flip"><input type="checkbox" id="claude-money" ${Y.money ? html`checked` : ""}><span>Show bills and balances</span></label>` : ""}<div class="two"><button type="button" class="${Y.on ? "quiet" : "go"} link">${Y.on ? "Make a new link" : "Make a link"}</button>${Y.on ? html`<button type="button" class="quiet off">Turn off</button>` : ""}</div>`}</div>`;
  const make = async (off) => { line = (await newKey("claude", off)) || ""; c.again(); }, l = p.querySelector(".link"), off = p.querySelector(".off");
  if (l && Y.on) twice(l, "Old link stops. Sure?", () => make().catch((e) => c.toast(e.message)));
  else if (l) press1(l, "Making link", () => make(), c.toast);
  if (off) twice(off, "Turn off?", () => make(true).catch((e) => c.toast(e.message)));
  p.querySelector(".copy")?.addEventListener("click", async () => c.toast((await copy(url)) ? "Copied" : "Couldn't copy"));
  p.querySelector(".done")?.addEventListener("click", () => { line = ""; c.again(); });
  p.querySelector("#claude-money")?.addEventListener("change", (e) => c.do({ type: "claudeMoney", on: e.target.checked }));
  return p;
}

/* ---------- job emails ----------
   Your inbox never comes here. A small script in your own Google account reads it,
   and hands over the job mail it finds. */
let key = "";
function mail(c) {
  const M = store.view.career.mail, host = location.origin, p = el`<div>${M.on && !key ? html`<p class="lede">${M.last ? `On. Last checked ${ago(M.last)}.` : "Waiting for the first check."} Updates Career from your email. Asks you about offers.</p><div class="two"><button type="button" class="quiet again">Set up again</button><button type="button" class="quiet off">Turn off</button></div>`
    : key ? html`<ol class="steps"><li>Open ${link("https://script.google.com/home/projects/create", "a new Google script")} signed in to the Gmail you apply to jobs with.</li><li>Click the gear (Project Settings) and check "Show appsscript.json manifest file in editor". Go back to the editor.</li><li>Replace everything in <b>appsscript.json</b> with this. <button type="button" class="quiet one">Copy file 1</button></li><li>Replace everything in <b>Code.gs</b> with this. <button type="button" class="quiet two-">Copy file 2</button></li><li>Save, pick <b>start</b> next to Run, and press Run. Google will warn that the app isn't verified. Choose Advanced, then Go to the project.</li></ol><p class="note">It can only read mail. File 2 has a private key, shown once. Don't share it.</p><div class="two"><button type="button" class="go done">Done</button></div>`
    : html`<p class="lede">Updates Career from your Gmail every hour. 5-minute setup on a computer.</p><p class="note">A script in your Google account reads your mail. Atlas gets only job emails, and saves the company, title and date.</p><div class="two"><button type="button" class="go">Set up</button></div>`}</div>`;
  const make = async () => { key = await newKey("mail"); c.redraw(); c.again(); }, go = p.querySelector(".go:not(.done)"), copied = async (t) => c.toast((await copy(t)) ? "Copied" : "Couldn't copy");
  if (go) press1(go, "Setting up", make, c.toast);
  const again = p.querySelector(".again"), off = p.querySelector(".off");
  if (again) twice(again, "Old script stops. Sure?", () => make().catch((e) => c.toast(e.message)));
  if (off) twice(off, "Turn off?", async () => { try { await newKey("mail", true); c.redraw(); c.again(); } catch (e) { c.toast(e.message); } });
  p.querySelector(".one")?.addEventListener("click", () => copied(manifest(host)));
  p.querySelector(".two-")?.addEventListener("click", () => copied(script(host, key)));
  p.querySelector(".done")?.addEventListener("click", () => { key = ""; c.again(); });
  return p;
}

/* ---------- calendars, both ways ---------- */
let feed = "";
function cal(c) {
  const on = store.view.you.feed, url = feed && `${location.origin}/api/atlas/calendar/${feed}.ics`;
  const p = el`<div><h4>Import a calendar</h4><p class="lede">An .ics file from school, Google or Outlook.</p><input type="file" accept=".ics,text/calendar" hidden><div class="two"><button type="button" class="quiet pick">Choose a file</button></div>
    <h4>Phone calendar</h4><p class="lede">${url ? "Add this link to your calendar app. Shown once." : on ? "On. Lost the link? Make a new one." : "Events, deadlines and job steps in your calendar app. Read-only."}</p>${url ? html`<div class="two"><a class="go" href="${url.replace(/^https?:/, "webcal:")}">Add to iPhone or Mac</a><button type="button" class="quiet copy">Copy the link</button></div><p class="note">Google Calendar, on a computer: Other calendars, From URL, paste. Can take a day to refresh. Anyone with the link can see these events.</p>` : html`<div class="two"><button type="button" class="${on ? "quiet" : "go"} link">${on ? "Make a new link" : "Make a link"}</button>${on ? html`<button type="button" class="quiet off">Turn off</button>` : ""}</div>`}</div>`;
  const file = p.querySelector("input"), make = async (off) => { feed = (await newKey("feed", off)) || ""; c.again(); };
  p.querySelector(".pick").addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const f = file.files[0]; file.value = ""; if (!f) return;
    const r = parseICS(await f.text());
    if (!r.events.length) return c.toast("No events in that file.");
    if (await c.do({ type: "events", l: r.events }) && r.repeating) c.toast(`${some(r.repeating, "event")} with an unsupported repeat. Only the first date was added.`);
  });
  const l = p.querySelector(".link"), off = p.querySelector(".off");
  if (l && on) twice(l, "Old link stops. Sure?", () => make().catch((e) => c.toast(e.message)));
  else if (l) press1(l, "Making link", () => make(), c.toast);
  if (off) twice(off, "Turn off?", () => make(true).catch((e) => c.toast(e.message)));
  p.querySelector(".copy")?.addEventListener("click", async () => c.toast((await copy(url)) ? "Copied" : "Couldn't copy"));
  return p;
}

export const SETUP = [["mine", "Pages", mine], ["jobs", "Job search", jobs], ["bank", "Your bank", bank], ["file", "Import a bank file", file], ["mail", "Job emails", mail], ["cal", "Calendar sync", cal], ["direct", "Connect Claude", direct], ["claude", "Import from Claude", claude], ["sums", "Income and returns", sums], ["alerts", "Notifications", alerts], ["door", "Security", door], ["data", "Your data", data]];
export function settings(ctx) {
  const box = el`<dialog class="seek setup" aria-label="Settings"><div class="ask-bar"><h2 tabindex="-1" autofocus>Settings</h2><button class="quiet" type="button">Close</button></div><ul class="setup-l">${SETUP.map(([k, t]) => html`<li data-part="${k}"><button type="button" aria-expanded="false" data-k="set-${k}"><span>${t}</span></button><div class="more"><div></div></div></li>`)}</ul></dialog>`;
  document.body.append(box);
  let open = "", run = 0;
  const show = async (k) => {
    const me = ++run;
    open = k;
    for (const li of all(box, "[data-part]")) {
      const on = li.dataset.part === k;
      li.firstElementChild.setAttribute("aria-expanded", on);
      if (!on) continue;
      const inside = li.querySelector(".more > div"), had = !!inside.firstChild;
      if (!had) inside.replaceChildren(el`<p class="hintline">Loading</p>`);
      let e;
      try { e = await SETUP.find((x) => x[0] === k)[2](c); } catch (x) { e = err(x); }
      if (me === run) inside.replaceChildren(e);
    }
  };
  const c = { ...ctx, again: () => box.open && open && show(open), /* once the one above has finished closing, or it would pull this one up past the top */
    open: (k) => show(k).then(() => setTimeout(() => box.querySelector(`[data-part="${k}"]`)?.scrollIntoView({ block: "start" }), ctx.calm ? 0 : 420)), close: () => box.close() };
  all(box, "[data-part] > button").forEach((b) => b.addEventListener("click", () => { const k = b.parentNode.dataset.part; b.getAttribute("aria-expanded") === "true" ? (b.setAttribute("aria-expanded", false), (open = "")) : show(k); }));
  box.querySelector(".ask-bar .quiet").addEventListener("click", () => box.close());
  box.addEventListener("click", (e) => e.target === box && box.close());
  box.addEventListener("keydown", (e) => e.stopPropagation());
  return (k) => {
    if (!box.open) box.showModal();
    if (k) show(k).then(() => box.querySelector(`[data-part="${k}"]`)?.scrollIntoView({ block: "start", behavior: ctx.calm ? "auto" : "smooth" }));
  };
}
