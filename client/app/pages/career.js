/* Career: jobs on a scroll, each with a stamp for how good it is. */
import { el, html, all, top, fold, some, cap, gap, press, pressed, adder, tidy, tidyButton, link, copy, brief, long, usd, when } from "../parts.js";
import { lookForm } from "../look.js";
import { cards } from "./projects.js";
import { call } from "../store.js";
import { priced } from "../afford.js";
import { CITY_XY, NATION, BORDERS } from "../../rules/usMap.js";
import { buildBrief, PROFILE_FIELDS } from "../../rules/applyQueue.js";

/* Everything Claude needs to get you ready for one, in one paste. The resume is
   fetched when the job is opened, because a phone only lets a tap copy what is
   already there. */
let mine = null;
const prep = (r, resume) => [`Help me get ready for ${r.next && r.say ? `this step with ${r.co}: ${r.say} (${long(r.next)})` : `an interview with ${r.co}`}.`, `The job: ${[r.role, r.city].filter(Boolean).join(", ")}${r.pay ? `, ${usd(r.pay)}` : ""}.${r.url ? ` Posting: ${r.url}` : ""}${r.notes ? `\nMy notes: ${r.notes}` : ""}`, resume ? `My resume:\n${resume}` : "", "Read the posting and look up the company first. Then tell me in short: what they'll likely care about, which things on my resume to bring up for it, where I'm weak and what to say about it, the questions I'm most likely to get, and good ones to ask them. After that, practice with me one question at a time."].filter(Boolean).join("\n\n");

/* ---------- applied, talking, interviewing ----------
   The same row for all of them: a stamp, who it is, and what is next. */
let openJob = null;
const note = (r) => (r.next ? cap(when(r.next)) : r.stage === 0 ? r.window || "" : r.sent ? (r.quiet > 1 ? `${r.quiet} days ago` : r.quiet === 1 ? "Yesterday" : r.quiet === 0 ? "Today" : brief(r.sent)) : "");
export function jobs(c, rows, stamp) {
  const ul = el`<ul class="jobs"></ul>`;
  for (const r of rows) {
    const [mark, tone, say] = stamp(r), e = el`<li><button type="button" class="job" aria-expanded="${openJob === r.id}" data-k="job-${r.id}"><i class="seal ${tone}" title="${say}"><span class="sr">${say}: </span>${mark}</i><span>${r.co}<small>${[r.role, r.city].filter(Boolean).join(", ")}</small></span><b class="${r.next && gap(r.next) < 0 ? "late" : ""}">${note(r)}</b>${r.next && r.say ? html`<em>${r.say}</em>` : ""}</button><div class="more"><div></div></div></li>`, q = e.firstElementChild, inside = e.querySelector(".more > div");
    const fill = () => {
      if (inside.firstChild) return;
      const f = el`<form class="form next"><div class="field"><label for="say-${r.id}">Next step</label><input id="say-${r.id}" name="say" value="${r.say}" placeholder="Phone screen" maxlength="120"></div><div class="field"><label for="on-${r.id}">When</label><input id="on-${r.id}" name="on" type="date" value="${r.next || ""}"></div><button class="quiet" type="submit">Save</button></form>`;
      const go = el`<div class="two">${r.stage < 4 ? html`<button type="button" class="go">${["Applied", "Heard back", "Interview scheduled", "Got an offer"][r.stage]}</button>` : ""}<button type="button" class="quiet over">Close</button>${link(r.url, "View posting")}</div>`;
      f.addEventListener("submit", (x) => { x.preventDefault(); c.do({ type: "app", id: r.id, next: f.elements.on.value, say: f.elements.say.value }); });
      go.querySelector(".go")?.addEventListener("click", () => { c.do({ type: "app", id: r.id, stage: r.stage + 1 }); });
      if (r.stage > 1) {
        const b = el`<button type="button" class="quiet">Prep with Claude</button>`;
        if (mine === null) { mine = ""; call("GET", "atlas/resume").then((x) => (mine = x.text || ""), () => (mine = null)); }
        b.addEventListener("click", async () => c.toast((await copy(prep(r, mine))) ? "Copied. Paste it into Claude" : "Couldn't copy"));
        go.querySelector(".over").before(b);
      }
      go.querySelector(".over").addEventListener("click", () => c.do({ type: "app", id: r.id, over: true }));
      const fix = el`<div class="tools"></div>`;
      fix.append(adder(c, { id: "job-" + r.id, say: "Edit details", go: "Save", fields: [{ k: "role", say: "Job title", v: r.role, need: 1, max: 90 }, { k: "co", say: "Company", v: r.co, need: 1, max: 80 }, { k: "city", say: "Where", v: r.city, hint: "Remote", max: 40 }, { k: "pay", say: "Salary", v: r.pay ? usd(r.pay) : "", hint: "$60,000", mode: "decimal", max: 12 }, { k: "bonus", say: "Bonus, %", v: r.bonus || "", hint: "0", mode: "decimal", max: 5 }, { k: "url", say: "Link", v: r.url, hint: "https://", max: 500 }, { k: "notes", say: "Notes", type: "long", rows: 3, v: r.notes }], make: ({ pay, ...v }) => { const n = priced(pay).v; return { type: "app", id: r.id, ...v, pay: String(n && n < 1000 ? n * 1000 : n || 0) }; } }));
      inside.append(...(r.pay || r.notes ? [el`<p>${[r.pay ? `${usd(r.pay)}${r.bonus ? ` and up to ${r.bonus}% bonus` : ""}.` : "", r.notes].filter(Boolean).join(" ")}</p>`] : []), f, go, fix);
    };
    if (openJob === r.id) fill();
    q.addEventListener("click", () => {
      const o = q.getAttribute("aria-expanded") !== "true";
      openJob = o ? r.id : null;
      if (o) fill();
      all(ul.closest(".part") || ul, ".job[aria-expanded]").forEach((x) => x.setAttribute("aria-expanded", x === q && o));
    });
    ul.append(e);
  }
  return ul;
}
const group = (p, id, name, rows, stamp, c, none) => { const ul = jobs(c, rows, stamp); p.append(el`<h3 class="stage">${name}<small>${rows.length || ""}</small></h3>`, rows.length ? ul : el`<p class="none">${none}</p>`, rows.length ? fold(ul, "road-" + id, 6, (m) => `Show all ${m}`) : ""); };
const add = (c) => adder(c, { id: "app", say: "Add an application", fields: [{ k: "role", say: "Job title", need: 1, max: 90 }, { k: "co", say: "Company", need: 1, max: 80 }, { k: "city", say: "City", max: 40 }, { k: "url", say: "Link", hint: "https://", max: 500 }, { k: "sent", say: "I already applied", type: "check" }], make: (v) => ({ type: "addApp", ...v }) });
export function applied(c) {
  const R = c.v().career.road, by = (k) => R.rows.filter((r) => r.stage === k), n = R.count;
  const p = el`<div>${top("Applied", n[1] || "", n[1] ? "" : R.aims ? `${cap(some(R.aims, "target company", "target companies"))}, none applied to yet.` : "No applications yet.")}<div class="asked"></div></div>`;
  const Q = c.v().projects.calls.rows.filter((q) => q.from === "Career").map((q) => ({ ...q, from: "" }));
  if (Q.length) { const ul = cards(c, Q); p.querySelector(".asked").append(ul, fold(ul, "asked", 1, (k) => `Show all ${k} questions`)); }
  if (n[1]) group(p, 1, "Waiting", by(1), (r) => [r.quiet == null ? "?" : r.quiet, r.quiet > 20 ? "old" : "", "Days waiting"], c);
  if (n[0]) group(p, 0, "Saved", by(0), () => ["", "empty", "Not sent"], c);
  const t = el`<div class="tools"></div>`;
  t.append(add(c));
  p.append(t);
  const G = c.v().career.mail.log;
  if (G.length) {
    const u = el`<div class="from-mail"><h3>From your email</h3><ul class="kept">${G.map((x) => html`<li><span>${x.co}<small>${cap(x.say)}, ${brief(x.on)}</small></span>${x.undone ? html`<small>undone</small>` : html`<button type="button" class="quiet" data-id="${x.id}" aria-label="Undo ${x.co}, ${x.say}">Undo</button>`}</li>`)}</ul></div>`;
    all(u, "button").forEach((b) => b.addEventListener("click", () => c.do({ type: "mailBack", id: b.dataset.id })));
    u.append(fold(u.querySelector("ul"), "from-mail", 3));
    p.append(u);
  }
  return p;
}
export function interviews(c) {
  const R = c.v().career.road, by = (k) => R.rows.filter((r) => r.stage === k), n = R.count[2] + R.count[3], stamp = (r) => (r.next ? [+r.next.slice(8), gap(r.next) < 0 ? "old" : "full", brief(r.next)] : ["?", "", "No date yet"]);
  const p = el`<div>${top("Interviews", n || "", n ? "" : "No interviews yet.")}</div>`;
  if (R.count[3]) group(p, 3, "Interviewing", by(3), stamp, c);
  if (R.count[2]) group(p, 2, "Talking", by(2), stamp, c);
  const next = by(3).find((r) => r.next && gap(r.next) >= 0) || by(2).find((r) => r.next && gap(r.next) >= 0);
  if (next && gap(next.next) < 8) p.querySelector(".top").after(el`<p class="lede">${next.co}, ${when(next.next)}</p>`);
  return p;
}

/* ---------- openings ----------
   The best of what is out there for you, S down to C. Pick the ones you like and
   they go on the list to apply to. */
const want = new Set();
let only = "", bothOnly = false, every = false, passing = false, reading = "";
const STATE = { new: "new", ready: "drafted", approved: "ready", blocked: "needs info" };
const RANKS = ["S", "A", "B", "C"];
export function openings(c) {
  const V = c.v().career, O = V.openings, p = el`<div>${top("Openings", O.rows.length || "", O.rows.length ? (O.of > O.rows.length ? `Top ${O.rows.length} of ${O.of.toLocaleString("en-US")}.` : "") + (O.resume ? "" : " Add a resume for better matches.") : !O.look.on.length ? "Pick the job types you want." : c.v().you.jobsAt ? "No new matches today." : "Jobs show up after the first check.")}</div>`;
  if (!O.rows.length) { if (!O.look.on.length) seeking = true; p.append(looking(c, O.look)); return p; }
  const pair = O.rows.some((r) => r.both), P = O.look.partner, count = (k) => O.rows.filter((r) => r.rank === k).length;
  if (only && !count(only)) only = "";
  if (!pair) bothOnly = false;
  const sift = el`<div class="sift"><div class="picks" role="group" aria-label="Rank">${["", ...RANKS.filter(count)].map((k) => html`<button type="button" aria-pressed="${k === only}" data-r="${k}" data-k="rank-${k}">${k || "All"}</button>`)}</div>${pair ? html`<label class="flip"><input type="checkbox" data-k="pair" ${bothOnly ? html`checked` : ""}><span>Only cities with jobs for ${P.name}</span></label>` : ""}</div>`;
  const ul = el`<ul class="jobs open-l"></ul>`, bar = el`<div class="apply"><button type="button" class="go"></button></div>`, more = el`<button type="button" class="quiet" data-k="all-jobs"></button>`, go = bar.firstElementChild, z = sift.querySelector(".flip input");
  /* a row is made the first time it is wanted: there can be a hundred */
  const li = [], row = (i) => {
    if (li[i]) return li[i];
    const r = O.rows[i], e = el`<li><button type="button" class="job" aria-expanded="${reading === r.id}" data-k="o-${r.id}"><i class="seal ${r.rank.toLowerCase()}">${r.rank}</i><span>${r.role}<small>${[r.co, r.city].filter(Boolean).join(", ")}</small></span></button><button type="button" class="pick" aria-pressed="${want.has(r.id)}" aria-label="Apply to ${r.role} at ${r.co}">${want.has(r.id) ? "Picked" : "Apply"}</button><div class="more"><div><p>${r.why}</p><p class="nums">${r.pay ? html`<b>${r.pay.sure ? "" : "~"}$${r.pay.v}k</b>` : ""}<b>${r.fit}<small> fit</small></b>${r.odds == null ? "" : html`<b>${r.odds}<small> odds</small></b>`}${r.age != null ? html`<b>${r.age < 1 ? "Today" : some(r.age, "day")}<small>${r.age < 1 ? "" : " old"}</small></b>` : ""}</p><div class="two">${link(r.url, "View")}<button type="button" class="quiet hide">Hide</button></div></div></div></li>`, b = e.firstElementChild, pick = e.querySelector(".pick");
    b.addEventListener("click", () => { const o = b.getAttribute("aria-expanded") !== "true"; reading = o ? r.id : ""; all(ul, ".job").forEach((x) => x.setAttribute("aria-expanded", x === b && o)); });
    pick.addEventListener("click", () => { const v = !pressed(pick); press(pick, v); pick.textContent = v ? "Picked" : "Apply"; v ? want.add(r.id) : want.delete(r.id); draw(); });
    e.querySelector(".hide").addEventListener("click", () => { want.delete(r.id); c.do({ type: "hideJob", id: r.id }); });
    ul.insertBefore(e, li.find((x, k) => k > i && x) || null);
    return (li[i] = e);
  };
  const draw = () => {
    const ok = O.rows.map((x) => (!only || x.rank === only) && (!bothOnly || x.both)), n = ok.filter(Boolean).length, w = O.rows.filter((x) => want.has(x.id)).length;
    for (let i = 0, k = 0; i < O.rows.length; i++) { const show = ok[i] && (++k <= 8 || every); if (show || li[i]) row(i).hidden = !show; }
    more.hidden = n <= 8;
    more.textContent = every ? "Show fewer" : `Show all ${n}`;
    bar.classList.toggle("on", w > 0);
    go.disabled = !w;
    go.textContent = `Apply to ${w}`;
  };
  all(sift, "[data-r]").forEach((b) => b.addEventListener("click", () => { only = b.dataset.r; all(sift, "[data-r]").forEach((x) => press(x, x === b)); draw(); }));
  z?.addEventListener("change", () => { bothOnly = z.checked; draw(); });
  more.addEventListener("click", () => { every = !every; draw(); });
  go.addEventListener("click", async () => {
    const ids = O.rows.filter((x) => want.has(x.id)).map((x) => x.id);
    go.disabled = true;
    if (await c.do({ type: "apply", ids }, { to: "queue" })) ids.forEach((x) => want.delete(x));
  });
  p.append(sift, ul, more, looking(c, O.look), bar);
  draw();
  return p;
}
/* What it goes looking for, a tap away from what it found. */
function looking(c, L) {
  const p = el`<div class="tools looking"><button type="button" class="quiet">Search settings</button></div>`, b = p.firstElementChild;
  const show = () => {
    seeking = true;
    b.hidden = true;
    const f = lookForm(c, L, { close: () => { seeking = false; f.remove(); b.hidden = false; } });
    p.append(f);
  };
  b.addEventListener("click", show);
  if (seeking) show();
  return p;
}
let seeking = false;
/* What you ticked, on its way out. Employers only take applications from a real
   browser, so Claude does that part on your computer, from a brief written here. */
export function outbox(c) {
  const Q = c.v().career.queue, ready = Q.rows.filter((x) => x.state === "approved"), T = tidy("queue"), n = Math.min(ready.length, Q.batch), stuck = Q.rows.filter((x) => x.state === "blocked").length;
  if (!Q.rows.length) return null;
  const p = el`<div>${top("Queue", Q.rows.length, stuck ? `${stuck} ${stuck === 1 ? "needs" : "need"} info from you.` : ready.length ? "Copy for Claude on your computer. It fills out the forms." : "")}<ul class="going">${Q.rows.map((x) => html`<li class="${x.state}"><span>${x.role}<small>${[x.co, x.city].filter(Boolean).join(", ")}</small>${x.say ? html`<small class="ask-say">${x.say}</small>` : ""}</span>${T ? html`<button type="button" class="quiet drop" data-id="${x.id}" aria-label="Take ${x.role} at ${x.co} off the list">Remove</button>` : html`<b>${STATE[x.state] || x.state}</b>`}</li>`)}</ul><div class="two"></div><div class="hand"></div></div>`, two = p.querySelector(".two"), hand = p.querySelector(".hand");
  if (ready.length) {
    const b = el`<button type="button" class="go">Copy ${n === 1 ? "it" : `all ${n}`} for Claude</button>`;
    b.addEventListener("click", async () => {
      const text = buildBrief(ready.slice(0, Q.batch).map((x) => ({ id: x.id, company: x.co, title: x.role, url: x.url, location: x.city, note: x.note, letter: x.letter })), Q.profile, { write: true });
      const ok = await copy(text);
      c.toast(ok ? "Copied. Paste it into Claude on your computer" : "Couldn't copy");
      passing = true;
      show();
    });
    two.append(b);
  }
  const paste = el`<button type="button" class="quiet">${passing ? "Paste results" : "Paste results"}</button>`;
  paste.addEventListener("click", () => { passing = true; show(); hand.querySelector("textarea").focus(); });
  two.append(paste, tidyButton(c, "queue"));
  const show = () => {
    hand.replaceChildren(el`<form class="form"><div class="field wide"><label for="res">Paste Claude's results</label><textarea id="res" name="text" rows="3" placeholder="q1a2b3 | applied | sent"></textarea></div><button class="go" type="submit">Save results</button></form>`);
    hand.firstChild.addEventListener("submit", (e) => { e.preventDefault(); const t = e.currentTarget.elements.text.value; if (t.trim()) c.do({ type: "results", text: t }, { kept: () => (passing = false) }); });
  };
  if (passing) show();
  all(p, ".drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "queue", id: q.dataset.id, state: "gone" })));
  const need = Q.missing.length;
  p.append(adder(c, { id: "answers", say: need ? `Add ${need} common application ${need === 1 ? "answer" : "answers"}` : "Common application answers", go: "Save", open: need > 0 && ready.length > 0 && !passing,
    fields: PROFILE_FIELDS.map(([k, l]) => ({ k, say: l, v: Q.profile[k] || "", max: 400, wide: ["address", "other", "eeo"].includes(k) })), make: (v) => ({ type: "answers", ...v }) }));
  return p;
}

/* ---------- both of you ---------- */
let city = null, pasting = false;
export function both(c) {
  const B = c.v().career.both, L = B.cities.filter((x) => CITY_XY[x.n]), pairs = L.filter((x) => x.kind === "both");
  const p = el`<div>${top("Both of you", B.both || "", B.both ? `${cap(some(B.both, "city", "cities"))} with jobs for both of you.` : B.theirs ? "No cities with jobs for both of you right now." : `No jobs for ${B.name} yet.`)}<div class="where"></div><div class="tools"></div></div>`;
  if (L.length) {
    /* the map comes as close as the cities on it allow */
    const see = pairs.length ? pairs : L, xs = see.map((x) => CITY_XY[x.n][0]), ys = see.map((x) => CITY_XY[x.n][1]);
    let w = Math.max(300, (Math.max(...xs) - Math.min(...xs)) * 1.3 + 90), h = Math.max(w * 0.6, (Math.max(...ys) - Math.min(...ys)) * 1.3 + 90);
    w = Math.max(w, h / 0.62);
    const x0 = Math.max(-10, Math.min(985 - w, (Math.min(...xs) + Math.max(...xs)) / 2 - w / 2)), y0 = Math.max(-10, Math.min(620 - h, (Math.min(...ys) + Math.max(...ys)) / 2 - h / 2)), k = w / 312;
    const taken = [], shown = [...L].sort((a, b) => (b.kind === "both") - (a.kind === "both") || b.mine + b.theirs - a.mine - a.theirs).filter((x) => { const [a, b] = CITY_XY[x.n]; return a > x0 && a < x0 + w && b > y0 && b < y0 + h; });
    /* a name goes above its dot, below it, or beside it; if none of those is free the dot speaks for itself */
    const place = (x, r) => {
      const [a, b] = CITY_XY[x.n], tw = x.n.length * 5.1 * k, th = 10 * k;
      for (const [dx, dy, t] of [[0, -r - 4 * k, "middle"], [0, r + 11 * k, "middle"], [r + 4 * k, 3 * k, "start"], [-r - 4 * k, 3 * k, "end"]]) {
        const l = t === "middle" ? a - tw / 2 : t === "start" ? a + dx : a + dx - tw, q = [l, b + dy - th, l + tw, b + dy + 2 * k];
        if (q[0] < x0 || q[2] > x0 + w || taken.some((o) => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1])) continue;
        taken.push(q);
        return [dx, dy, t];
      }
      return null;
    };
    shown.forEach((x) => { const [a, b] = CITY_XY[x.n], r = (2.6 + Math.sqrt(Math.min(20, x.mine + x.theirs)) * 0.95) * k; taken.push([a - r, b - r, a + r, b + r]); });
    const svg = el`<svg class="map" viewBox="${x0} ${y0} ${w} ${h}" style="--k:${k}" role="group" aria-label="Cities with openings"><path d="${NATION}" class="ground"/><path d="${BORDERS}" class="lines"/>${shown.map((x) => {
      const [a, b] = CITY_XY[x.n], r = (2.6 + Math.sqrt(Math.min(20, x.mine + x.theirs)) * 0.95) * k, t = x.kind === "both" ? place(x, r) : null;
      return html`<g class="city ${x.kind}" tabindex="0" role="button" aria-label="${x.n}: ${x.theirs} for ${B.name}, ${x.mine} for you" aria-pressed="false" data-n="${x.n}"><circle cx="${a}" cy="${b}" r="${13 * k}" class="hit"/><circle cx="${a}" cy="${b}" r="${r + 2.5 * k}" class="ring"/><circle cx="${a}" cy="${b}" r="${r}" class="dot"/>${t ? html`<text x="${a + t[0]}" y="${b + t[1]}" text-anchor="${t[2]}">${x.n}</text>` : ""}</g>`;
    })}</svg>`;
    const pair = el`<div class="pair"></div>`, g = all(svg, ".city"), l = (a) => (a.length ? html`<ul>${a.map((j) => html`<li>${j.url ? link(j.url, j.t, "") : j.t}<small>${j.co}</small></li>`)}</ul>` : html`<p class="none">None right now</p>`);
    const show = (n) => {
      city = n;
      const x = L.find((y) => y.n === n);
      g.forEach((q) => press(q, q.dataset.n === n));
      pair.replaceChildren(el`<h3 class="town">${n}</h3>`, el`<p class="note about">${x.note ? `${x.note.replace(/[.\s]+$/, "")}. ` : ""}Cost of living is ${x.col < 98 ? `${100 - x.col}% below` : x.col > 102 ? `${x.col - 100}% above` : "about"} the US average.</p>`,
        el`<div><section><h4>${x.theirs || "Nothing"} for ${B.name}</h4>${l(x.forThem)}</section><section><h4>${x.mine || "Nothing"} for you</h4>${l(x.forMe)}</section></div>`);
    };
    g.forEach((q) => {
      q.addEventListener("click", () => show(q.dataset.n));
      q.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(q.dataset.n); } });
    });
    p.querySelector(".where").append(svg, el`<p class="note dots2"><i class="both"></i>Both of you<i class="theirs"></i>Only ${B.name}<i class="mine"></i>Only you</p>`, pair);
    show(shown.some((x) => x.n === city) ? city : shown[0].n);
  }
  if (B.remote) p.querySelector(".where").append(el`<p class="note">${cap(some(B.remote, "remote job"))} for you too</p>`);
  const tools = p.querySelector(".tools"), add = el`<button type="button" class="quiet">Paste a job list</button>`;
  const open = () => {
    add.hidden = true;
    const f = el`<form class="form"><div class="field wide"><label for="list">Copy the table from any job board and paste it here. It needs dates.</label><textarea id="list" name="text" rows="4"></textarea></div><div class="two"><button class="go" type="submit">Add jobs</button><button type="button" class="quiet">Close</button></div></form>`;
    f.querySelector(".quiet").addEventListener("click", () => { pasting = false; f.remove(); add.hidden = false; });
    f.addEventListener("submit", (e) => { e.preventDefault(); const t = f.elements.text.value; if (t.trim()) c.do({ type: "pasted", text: t }, { kept: () => (pasting = false) }); });
    tools.append(f);
  };
  add.addEventListener("click", () => { pasting = true; open(); tools.querySelector("textarea").focus(); });
  tools.append(add);
  if (pasting) open();
  return p;
}
