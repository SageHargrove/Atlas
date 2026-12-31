/* Projects: how far along each one is, what was pushed, and what people want next. */
import { el, html, all, top, fold, some, num, press, pressed, adder, link, copy, weekday, wd, web } from "../parts.js";
import { look, store } from "../store.js";

/* what GitHub knows goes stale quietly, so opening this place freshens it */
let looked = 0;
async function freshen(c) {
  const y = c.v().projects.yard;
  if (!y.repos || Date.now() - looked < 9e5 || (y.checked && Date.now() - Date.parse(y.checked) < 9e5)) return;
  looked = Date.now();
  try {
    const was = JSON.stringify(store.view.projects);
    await look();
    if (JSON.stringify(store.view.projects) !== was) c.redraw({ gently: true });
  } catch {}
}

/* ---------- the projects ----------
   A square for everything there is to do: green is done, an outline is written in a
   spec, and a gray one is an idea or feedback no spec covers yet. All of them count
   toward the percentage, so a finished spec doesn't pass for a finished project. */
const KEY = html`<ul class="legend"><li class="done"><i></i>Done</li><li class="spec"><i></i>In a spec</li><li class="loose"><i></i>No spec yet</li></ul>`;
const MOST = 160;
function squares({ done, spec, loose, all: n }) {
  /* past a point they would be dust, so each one stands for a few */
  const k = n > MOST ? n / MOST : 1, a = Math.round(done / k), b = Math.round(spec / k), d = Math.max(loose ? 1 : 0, Math.round(loose / k));
  return html`<span class="squares" role="img" aria-label="${done} of ${n} done, ${spec} in a spec, ${loose} with no spec yet">${[...Array(a).fill("done"), ...Array(b).fill("spec"), ...Array(d).fill("loose")].map((x, i) => html`<i class="${x}" style="--i:${Math.min(i, 60)}"></i>`)}</span>`;
}
const WHO = { you: "Question for you", claude: "Claude is working", open: "", done: "Done", rest: "Paused" };
const pct = (q) => (q.sq.pct == null ? "" : q.sq.pct + "%");
/* everything a fresh session needs to pick the thing up, in your words */
const brief_ = (q) => {
  const open = q.specs.filter((s) => s.a < s.b), loose = q.loose.filter((x) => !x.done);
  return [`Let's work on ${q.n}${q.repo ? ` (${q.repo})` : ""}.`, q.next ? `The next step is: ${q.next}.` : "", open.length ? `Open specs:\n${open.map((s) => `- ${s.n}, ${s.a} of ${s.b} done${s.left.length ? `. Next: ${s.left.slice(0, 2).join("; ")}` : ""}`).join("\n")}` : "", q.todo.length ? `Still open${q.track ? ` for ${q.track}` : ""}:\n${q.todo.map((t) => "- " + t.t).join("\n")}` : "", loose.length ? `Ideas and feedback with no spec yet:\n${loose.slice(0, 20).map((x) => "- " + x.t).join("\n")}` : "", q.last ? `The last thing pushed was "${q.last.say}", ${q.last.when}.` : "", "Read the code first, tell me in a few lines what you'll do, then do it."].filter(Boolean).join("\n\n");
};
let openOne = "", asleep = false;
export function yard(c) {
  const Y = c.v().projects.yard, live = Y.rows.filter((q) => q.who !== "done" && q.who !== "rest"), still = Y.rows.filter((q) => !live.includes(q)), big = c.wide();
  if (!Y.rows.some((q) => q.id === openOne)) openOne = "";
  const one = Y.rows.find((q) => q.id === openOne) || (big ? live[0] || Y.rows[0] : null);
  const p = el`<div class="ide ${one ? "has" : ""} ${Y.rows.length ? "" : "none"}"></div>`;
  if (!Y.rows.length) p.append(el`<div>${top("Projects", "", "No projects yet.")}</div>`);
  if (big || !one) p.append(files(c, Y, live, still, one));
  if (one) p.append(doc(c, one, big));
  p.enter = () => freshen(c);
  return p;
}
/* all of them, the way a folder lists what is in it */
function files(c, Y, live, still, one) {
  const row = (q) => html`<li><button type="button" class="file ${q.who}" aria-current="${q === one}" data-id="${q.id}" data-k="p-${q.id}"><span class="top-of"><strong>${q.n}</strong><b>${pct(q)}</b></span>${q.sq.all ? squares(q.sq) : ""}<span class="under"><em>${WHO[q.who] || (q.last ? q.last.say : q.next)}</em>${q.last ? html`<small>${q.last.when}</small>` : ""}</span></button></li>`;
  const p = el`<div class="files">${Y.rows.length ? KEY : ""}<ul>${live.map(row)}</ul>${still.length ? html`<button type="button" class="quiet sleep" data-k="asleep" aria-expanded="${asleep}">${asleep ? "Hide paused and done" : `Show ${[still.filter((q) => q.who === "rest").length && `${num(still.filter((q) => q.who === "rest").length)} paused`, still.filter((q) => q.who === "done").length && `${num(still.filter((q) => q.who === "done").length)} done`].filter(Boolean).join(", ")}`}</button>${asleep ? html`<ul>${still.map(row)}</ul>` : ""}` : ""}${Y.hid.length ? html`<p class="note">Can't read ${Y.hid.map((r) => r.split("/")[1]).join(", ")}. Private repos need a GitHub token on the server.</p>` : ""}<div class="tools"></div>${Y.dreams.length ? html`<p class="note">Someday: ${Y.dreams.join(", ")}</p>` : ""}</div>`;
  all(p, ".file").forEach((b) => b.addEventListener("click", () => { openOne = b.dataset.id; c.redraw({ focus: c.wide() ? "" : "shut" }); }));
  p.querySelector(".sleep")?.addEventListener("click", () => { asleep = !asleep; c.redraw(); });
  p.querySelector(".tools").append(adder(c, { id: "project", say: "Add a project", open: !Y.rows.length, fields: [{ k: "n", say: "Name", need: 1, max: 60 }, { k: "next", say: "Next step", max: 200 }], make: (v) => ({ type: "addProject", ...v }) }));
  return p;
}
/* one of them, opened like a file: a line for each thing, numbered down the side */
let every = false;
function doc(c, q, big) {
  const p = el`<div class="doc"><div class="tab">${big ? "" : html`<button type="button" class="shut" data-k="shut" aria-label="All projects"><svg viewBox="0 0 10 16" aria-hidden="true"><path d="M8 2 2 8l6 6"/></svg></button>`}<span>${q.n}</span></div>
    <div class="along"><div><b>${pct(q) || "0%"}</b><span>${q.sq.done} of ${q.sq.all}<br>${WHO[q.who] || "In progress"}</span></div>${q.sq.all ? html`${squares(q.sq)}${KEY}` : html`<p class="lede">No specs, steps or ideas yet.</p>`}</div><ol class="lines"></ol><div class="two"></div><div class="tools"></div></div>`, ol = p.querySelector(".lines");
  const put = (cls, inside) => { const li = el`<li class="${cls}"></li>`; li.append(inside); ol.append(li); return li; };
  const title = (t) => put("head", el`<span>${t}</span>`);
  if (q.next) { title("Next"); put("say", el`<span>${q.next}</span>`); }
  if (q.specs.length) {
    const open = q.specs.filter((s) => s.a < s.b), done = q.specs.filter((s) => s.a >= s.b), few = every ? q.specs : [...open.slice(0, 8), ...done.slice(0, Math.max(0, 6 - open.length))];
    title("Specs");
    for (const s of few) {
      put("spec", el`<span><span>${s.n}</span><i class="track"><u style="--w:${(s.a / s.b) * 100}%" class="${s.a >= s.b ? "full" : ""}"></u></i><b>${s.a}/${s.b}</b></span>`);
      if (s.a < s.b) for (const t of s.left.slice(0, 2)) put("left", el`<span>${t}</span>`);
    }
    if (few.length < q.specs.length || every) { const b = el`<button type="button" class="quiet">${every ? "Show fewer" : `Show ${q.specs.length - few.length} ${open.length > 8 ? "more" : "finished"}`}</button>`; b.addEventListener("click", () => { every = !every; c.redraw(); }); put("say", b); }
  }
  if (q.todo.length) {
    title(q.track || "Steps");
    for (const t of q.todo) { const b = el`<button type="button" class="tap" aria-pressed="false" data-k="s-${q.id}-${t.i}">${t.t}</button>`; b.addEventListener("click", () => { press(b, true); c.do({ type: "step", id: q.id, track: q.t, item: t.i, done: true }); }); put("loose", b); }
  }
  title("No spec yet");
  for (const x of q.loose) { const b = el`<button type="button" class="tap" aria-pressed="${x.done}" data-k="i-${x.id}">${x.t}</button>`; b.addEventListener("click", () => { press(b, !x.done); c.do({ type: "idea", id: x.id, done: !x.done }); }); put("loose", b); }
  const f = el`<form class="write"><i aria-hidden="true"></i><label class="sr" for="idea-${q.id}">Add an idea or feedback</label><input id="idea-${q.id}" name="t" maxlength="240" placeholder="Add an idea" autocomplete="off" enterkeyhint="done" data-k="write"></form>`;
  f.addEventListener("submit", (e) => { e.preventDefault(); const t = f.elements.t.value.trim(); if (t) c.do({ type: "addIdea", t, project: q.id }, { focus: "write" }); });
  put("add", f);
  if (q.log.length) { title("Last pushes"); for (const x of q.log.slice(0, 6)) put("log", el`<span><span>${x.t}</span><small>${x.when}</small></span>`); }
  const two = p.querySelector(".two");
  two.append(...el`<div>${q.waits ? html`<a class="go" href="#projects/calls">Answer</a>` : html`<button type="button" class="go hand">Copy for Claude</button>`}${q.last?.url ? link(q.last.url, q.last.pr ? `View PR #${q.last.pr}` : "View branch") : ""}${link(q.repo, "Open repo")}</div>`.childNodes);
  two.querySelector(".hand")?.addEventListener("click", async () => c.toast((await copy(brief_(q))) ? "Copied. Paste it into Claude" : "Couldn't copy"));
  p.querySelector(".tools").append(
    adder(c, { id: "step-" + q.id, say: "Add a step", fields: [{ k: "t", say: "Step", need: 1, wide: 1 }], make: (v) => ({ type: "addStep", id: q.id, ...v }) }),
    adder(c, { id: "next-" + q.id, say: "Edit", go: "Save", fields: [{ k: "next", say: "Next step", v: q.next, wide: 1 }, { k: "repo", say: "GitHub repo", v: q.repo.replace("https://github.com/", ""), hint: "owner/name" }, { k: "status", say: "Status", options: [["active", "Active"], ["back", "Paused"], ["done", "Done"], ["dream", "Someday"]], v: q.who === "done" ? "done" : q.who === "rest" ? "back" : "active" }], make: (v) => ({ type: "project", id: q.id, ...v }) }));
  p.querySelector(".shut")?.addEventListener("click", () => { openOne = ""; c.redraw({ focus: "p-" + q.id }); });
  return p;
}

/* ---------- your call ---------- */
/* the cards themselves, for whichever place the questions are about */
export function cards(c, rows) {
  const ul = el`<ul class="calls"></ul>`;
  for (const q of rows) {
    const li = el`<li><small>${q.from}</small><h3>${q.q}</h3><p>${q.why}</p><div class="two"></div></li>`, two = li.lastElementChild;
    q.o.forEach((o, i) => {
      const b = o.url ? el`<a class="${o.quiet ? "quiet" : "go"}" href="${web(o.url)}" target="_blank" rel="noreferrer noopener">${o.t}</a>` : el`<button type="button" class="${o.quiet ? "quiet" : "go"}" data-k="${q.id}-${i}">${o.t}</button>`;
      if (!o.url) b.addEventListener("click", () => { li.classList.add("told"); c.do(o.do.type === "later" ? { ...o.do, id: q.id } : o.do).then((ok) => ok || li.classList.remove("told")); });
      two.append(b);
    });
    ul.append(li);
  }
  return ul;
}
export function calls(c) {
  const rows = c.v().projects.calls.rows.filter((q) => q.from !== "Career"), n = rows.length;
  const p = el`<div>${top("Questions", n || "", n ? "" : "Nothing to answer right now.")}<ul class="calls"></ul></div>`, ul = cards(c, rows);
  p.querySelector(".calls").replaceWith(ul);
  if (n) ul.after(fold(ul, "calls", 3, (k) => `Show all ${k}`));
  p.enter = () => freshen(c);
  return p;
}

/* ---------- this week ----------
   A column a day, a block for each thing that got finished. Touch a day to read it. */
let looking = -1;
function week(c) {
  const W = c.v().projects.week, V = W.days, tall = Math.max(4, Math.min(9, Math.max(...V.map((d) => d.n))));
  if (!W.total) return Object.assign(el`<div>${top("Done this week", 0, W.linked ? "Nothing finished this week." : "Nothing finished this week. Link a GitHub repo to count commits.")}</div>`, { enter: () => freshen(c) });
  const p = el`<div>${top("Done this week", W.total)}<div class="wall" role="group" aria-label="The last seven days" style="--t:${tall}">${V.map((d, i) => html`<button type="button" aria-pressed="false" aria-label="${weekday(d.on)}: ${d.n} finished" data-k="w-${i}"><b>${d.n || ""}</b><i>${Array.from({ length: Math.min(tall, d.n) }, () => html`<u></u>`)}</i><span>${i === 6 ? "Today" : wd(d.on)}</span></button>`)}</div><div class="read tall" aria-live="polite"></div></div>`, b = all(p, ".wall button"), read = p.querySelector(".read");
  const at = (i) => {
    const d = V[(looking = i)], by = new Map();
    b.forEach((q, k) => press(q, k === i));
    for (const [n, t] of d.what) (by.get(n) || by.set(n, []).get(n)).push(t);
    const rest = [...by.values()].slice(3).reduce((a, l) => a + l.length, 0);
    read.replaceChildren(el`<h3>${i === 6 ? "Today" : weekday(d.on)}</h3>`, ...(d.n ? [...by].slice(0, by.size > 4 ? 3 : 4).map(([n, l]) => el`<p>${n ? html`<b>${n}</b> ` : ""}${l.slice(0, 3).join(", ")}${l.length > 3 ? ` and ${l.length - 3} more` : ""}</p>`) : [el`<p>Nothing</p>`]), ...(by.size > 4 ? [el`<p>and ${some(rest, "more", "more")}</p>`] : []));
  };
  b.forEach((q, i) => q.addEventListener("click", () => at(i)));
  at(looking >= 0 ? looking : V.findLastIndex((d) => d.n));
  p.enter = () => freshen(c);
  return p;
}

/* ---------- activity ----------
   Everything pushed lately, one line down the side the way git draws it, each
   project in its own color. */
export function activity(c) {
  const F = c.v().projects.feed, names = [...new Set(F.map((x) => x.p))], p = week(c);
  if (F.length) {
    const ul = el`<ul class="feed">${F.map((x) => html`<li class="l${names.indexOf(x.p) % 5} ${x.live ? "live" : ""}"><i></i><span>${x.t}<small>${x.p}</small></span><time>${x.when}</time></li>`)}</ul>`;
    p.append(el`<h3>Pushed</h3>`, ul, fold(ul, "feed", 14));
  }
  p.enter = () => freshen(c);
  return p;
}

/* ---------- ideas ----------
   Ideas and feedback, by project. A tap says it's done; it stays, crossed out, so
   it still counts for the project it was for. */
let only = "", fixing = "";
export function ideas(c) {
  const L = c.v().projects.ideas.rows, on = c.v().projects.yard.rows.filter((q) => q.who !== "done"), have = [["", "All"], ...on.map((q) => [q.id, q.n]), ["none", "General"]];
  if (!have.some(([k]) => k === only)) only = "";
  const mine = (x) => !only || (only === "none" ? !x.pid : x.pid === only), l = L.filter(mine).sort((a, b) => a.done - b.done), n = (k) => L.filter((x) => !x.done && (!k || (k === "none" ? !x.pid : x.pid === k))).length;
  const p = el`<div>${top("Ideas", n("") || "")}<div class="picks" role="group" aria-label="Project">${have.map(([k, t]) => html`<button type="button" aria-pressed="${k === only}" data-p="${k}" data-k="for-${k}">${t}${n(k) ? html` <small>${n(k)}</small>` : ""}</button>`)}</div><form class="jot"><label class="sr" for="jot">New idea or feedback</label><input id="jot" name="t" type="text" maxlength="240" placeholder="Add an idea" autocomplete="off" enterkeyhint="done" data-k="jot"><button class="go" type="submit">Add</button></form><ul class="notes">${l.map((x) => html`<li><button type="button" class="tap" aria-pressed="${x.done}" data-id="${x.id}" data-k="idea-${x.id}"><span>${x.t}</span></button><button type="button" class="tag" data-fix="${x.id}" aria-label="Edit ${x.t}">${x.p || "General"}</button></li>`)}</ul></div>`, f = p.querySelector(".jot");
  if (!l.length) f.after(el`<p class="none">No ideas yet</p>`);
  all(p, "[data-p]").forEach((b) => b.addEventListener("click", () => { only = b.dataset.p; c.redraw(); }));
  f.addEventListener("submit", (e) => { e.preventDefault(); const t = f.elements.t.value.trim(); if (!t) return f.elements.t.focus(); c.do({ type: "addIdea", t, ...(only && only !== "none" ? { project: only } : {}) }, { focus: "jot" }); });
  all(p, ".notes .tap").forEach((b) => b.addEventListener("click", () => { const v = !pressed(b); press(b, v); c.do({ type: "idea", id: b.dataset.id, done: v }); }));
  const fix = (b) => {
    const x = L.find((y) => y.id === b.dataset.fix), e = el`<form class="form edit"><div class="field wide"><label for="fx">Idea</label><input id="fx" name="t" value="${x.t}" maxlength="240"></div><div class="field"><label for="fp">Project</label><select id="fp" name="project">${[["", "General"], ...on.map((q) => [q.id, q.n])].map(([k, t]) => html`<option value="${k}" ${k === x.pid ? html`selected` : ""}>${t}</option>`)}</select></div><div class="two"><button class="go" type="submit">Save</button><button type="button" class="quiet out">Delete</button></div></form>`;
    e.addEventListener("submit", (q) => { q.preventDefault(); if (e.elements.t.value.trim()) c.do({ type: "idea", id: x.id, t: e.elements.t.value, project: e.elements.project.value }, { kept: () => (fixing = "") }); });
    e.querySelector(".out").addEventListener("click", () => c.do({ type: "dropIdea", id: x.id }, { kept: () => (fixing = "") }));
    b.closest("li").append(e);
  };
  all(p, "[data-fix]").forEach((b) => {
    if (b.dataset.fix === fixing) fix(b);
    b.addEventListener("click", () => { const was = fixing === b.dataset.fix; all(p, ".edit").forEach((e) => e.remove()); fixing = was ? "" : b.dataset.fix; if (!was) fix(b); });
  });
  p.append(fold(p.querySelector(".notes"), "ideas", 20));
  return p;
}
/* Things to hand Claude the next time there is a session going spare. */
export function prompts(c) {
  const L = c.v().projects.ideas.prompts, on = c.v().projects.yard.rows.filter((q) => q.who !== "done");
  const p = el`<div>${top("Prompts", L.length || "", L.length ? "" : "No saved prompts yet.")}<ul class="kept prompts">${L.map((x) => html`<li><div><span>${x.t}</span>${x.p ? html`<small>${x.p}</small>` : ""}</div><button type="button" class="quiet take" data-id="${x.id}">Copy</button><button type="button" class="quiet gone" data-id="${x.id}" aria-label="Delete prompt: ${x.t.slice(0, 60)}">Delete</button></li>`)}</ul><div class="tools"></div></div>`;
  all(p, ".take").forEach((b) => b.addEventListener("click", async () => c.toast((await copy(L.find((x) => x.id === b.dataset.id).t)) ? "Copied. Paste it into Claude" : "Couldn't copy")));
  all(p, ".gone").forEach((b) => b.addEventListener("click", () => { c.do({ type: "dropPrompt", id: b.dataset.id }); }));
  p.querySelector(".tools").append(fold(p.querySelector(".kept"), "prompts", 4), adder(c, { id: "prompt", say: "Add a prompt", go: "Save", fields: [{ k: "t", say: "Prompt", type: "long", rows: 4, max: 6000, need: 1 }, ...(on.length ? [{ k: "project", say: "Project", options: [["", "None"], ...on.map((q) => [q.id, q.n])] }] : [])], make: (v) => ({ type: "addPrompt", ...v }) }));
  return p;
}
