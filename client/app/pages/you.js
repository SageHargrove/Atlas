/* You: what you send, what you have done, and what you are studying for. */
import { el, html, all, top, fold, blocks, brief, cap, link, monthName, some, when, adder, tidy, tidyButton } from "../parts.js";
import { extractPdfText, toBase64 } from "../../rules/pdfText.js";
import { call, today } from "../store.js";
import { ASK } from "./questions.js";

const RUNG = { intern: "Intern", entry: "Entry level", mid: "Mid level", senior: "Senior", lead: "Lead", principal: "Principal", executive: "Executive" };
export function you(c) {
  const Y = c.v().career.you, p = el`<div>${top("Resume", Y.resumes.length ? RUNG[Y.level] || "" : "", Y.resumes.length ? "From your resume. Affects your odds." : "Add your resume to see your odds.")}</div>`;
  p.append(papers(c, Y), certs(c), wins(c, Y), practice());
  return p;
}

/* ---------- resumes ----------
   The PDF is kept as it is. The words in it are read once, here, so openings can
   be judged against them. */
let busy = 0;
function papers(c, Y) {
  const T = tidy("papers"), L = Y.resumes, free = [1, 2, 3, 4, 5].find((n) => !L.some((r) => r.slot === n));
  const p = el`<div><ul class="papers">${L.map((r, i) => html`<li><span>${r.n}<small>${r.file ? [some(r.pages, "page"), r.on ? `added ${brief(r.on)}` : ""].filter(Boolean).join(", ") : `${r.words} words, no PDF`}${i === 0 && L.length > 1 ? ". Used for odds" : ""}</small></span>${T ? html`<button type="button" class="quiet drop" data-slot="${r.slot}" aria-label="Remove ${r.n}">Remove</button>` : html`${r.file ? link("/api/resume/" + r.slot, "Open") : ""}<button type="button" class="quiet new" data-slot="${r.slot}">${r.file ? "Replace" : "Add the PDF"}</button>`}</li>`)}</ul><input type="file" accept="application/pdf,.pdf" hidden><div class="tools"></div></div>`, file = p.querySelector("input");
  let slot = 0;
  const pick = (n) => { slot = n; file.click(); };
  file.addEventListener("change", async () => {
    const f = file.files[0], had = L.some((r) => r.slot === slot);
    file.value = "";
    if (!f || busy) return;
    busy = 1;
    c.toast("Reading");
    try {
      if (f.size > 2.5 * 1024 * 1024) throw new Error("That PDF is over 2.5 MB.");
      const buf = await f.arrayBuffer(), { text, pages } = await extractPdfText(buf);
      await call("PUT", "resume/" + slot, { pdf: toBase64(buf) });
      if (await c.do({ type: "resume", slot, text, file: f.name, pages, bytes: buf.byteLength, ...(had ? {} : { n: f.name.replace(/\.pdf$/i, "").slice(0, 24) || "Resume" }) })) c.toast(`Added, ${some(pages, "page")}`);
    } catch (e) { c.toast(e.message); }
    busy = 0;
  });
  all(p, ".new").forEach((q) => q.addEventListener("click", () => pick(+q.dataset.slot)));
  all(p, ".drop").forEach((q) => q.addEventListener("click", async () => {
    try { await call("DELETE", "resume/" + q.dataset.slot); await c.do({ type: "dropResume", slot: +q.dataset.slot }); } catch (e) { c.toast(e.message); }
  }));
  if (free) {
    const b = el`<button type="button" class="${L.length ? "quiet" : "go"}">${L.length ? "Add another resume" : "Add your resume"}</button>`;
    b.addEventListener("click", () => pick(free));
    p.querySelector(".tools").append(b);
  }
  p.querySelector(".tools").append(tidyButton(c, "papers", L.length > 0));
  return p;
}

/* ---------- certifications ---------- */
function certs(c) {
  const P = c.v().career.prep, T = tidy("certs");
  const p = el`<div><h3>Certifications${P.certs.length ? html`<small class="tally">${P.certs.filter((x) => x.status === "passed").length} of ${P.certs.length}</small>` : ""}</h3>${P.soon.length ? html`<p class="lede">${P.soon.map((x) => cap(x)).join(". ")}.</p>` : ""}<ul class="courses">${P.certs.map((x) => html`<li><span>${x.n}</span><b>${x.status === "passed" ? (x.until ? "good until " + new Date(x.until + "T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "passed") : x.exam ? "exam " + when(x.exam) : `${x.done} of ${x.of}`}</b>${x.status === "passed" ? blocks(1, 1, "passed") : html`<div class="course set" role="group" aria-label="Progress">${Array.from({ length: x.of }, (_, k) => html`<button type="button" class="${k < x.done ? "in" : ""}" data-id="${x.id}" data-n="${k + 1 === x.done ? k : k + 1}" aria-label="${k + 1} of ${x.of}"></button>`)}</div>`}${T ? html`${x.status === "passed" ? "" : html`<form class="limit exam" data-id="${x.id}"><label for="ex-${x.id}">Exam on</label><input id="ex-${x.id}" type="date" value="${x.exam || ""}"><button class="quiet" type="submit">Save</button></form>`}<p class="two">${x.status === "passed" ? "" : html`<button type="button" class="quiet passed" data-id="${x.id}">Mark passed</button>`}<button type="button" class="quiet drop" data-id="${x.id}" aria-label="Remove ${x.n}">Remove</button></p>` : ""}</li>`)}</ul><div class="tools"></div></div>`;
  all(p, ".set button").forEach((q) => q.addEventListener("click", () => { c.do({ type: "cert", id: q.dataset.id, done: +q.dataset.n }); }));
  all(p, ".exam").forEach((f) => f.addEventListener("submit", (e) => { e.preventDefault(); c.do({ type: "cert", id: f.dataset.id, exam: f.querySelector("input").value }); }));
  all(p, ".passed").forEach((q) => q.addEventListener("click", () => { c.do({ type: "cert", id: q.dataset.id, passed: true }); }));
  all(p, ".drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropCert", id: q.dataset.id })));
  p.querySelector(".tools").append(adder(c, { id: "cert", say: "Add a certification", fields: [{ k: "n", say: "Name", hint: "First aid", need: 1, max: 80, wide: 1 }], make: (v) => ({ type: "addCert", ...v }) }), tidyButton(c, "certs", P.certs.length > 0));
  return p;
}

/* ---------- what you did ----------
   Nobody remembers the number eighteen months later, so it goes down the week it
   happens. A resume is written from this, not from memory. */
function wins(c, Y) {
  const T = tidy("wins"), p = el`<div><h3>Accomplishments</h3>${Y.wins.length ? "" : html`<p class="lede">Wins for your resume. Include numbers.</p>`}<ul class="kept wins">${Y.wins.map((w) => html`<li><span>${w.t}<small>${w.on ? `${monthName(w.on.slice(0, 7))} ${w.on.slice(0, 4)}` : ""}</small></span>${T ? html`<button type="button" class="quiet drop" data-id="${w.id}" aria-label="Remove: ${w.t}">Remove</button>` : ""}</li>`)}</ul><div class="tools"></div></div>`;
  all(p, ".drop").forEach((q) => q.addEventListener("click", () => c.do({ type: "dropWin", id: q.dataset.id })));
  p.querySelector(".kept").after(fold(p.querySelector(".kept"), "wins", 4));
  p.querySelector(".tools").append(adder(c, { id: "win", say: "Add an accomplishment", go: "Save", fields: [{ k: "t", say: "What you did", hint: "Trained two new hires", need: 1, max: 400, wide: 1 }, { k: "on", say: "When", type: "date", v: today() }], make: (v) => ({ type: "addWin", ...v }) }), tidyButton(c, "wins", Y.wins.length > 0));
  return p;
}

/* ---------- practice ---------- */
let at = Math.floor(Math.random() * ASK.length);
function practice() {
  const p = el`<div><h3>Interview practice</h3><div class="ask"><p class="qq"></p><div class="more"><div><p class="aa"></p></div></div><div class="two"><button class="go" type="button">Show answer</button><button class="quiet" type="button">Next question</button></div></div></div>`;
  const box = p.querySelector(".ask"), [a, b] = all(box, ".two button");
  const show = () => {
    box.classList.remove("shown");
    a.textContent = "Show answer";
    p.querySelector(".qq").textContent = ASK[at][0];
    setTimeout(() => (p.querySelector(".aa").textContent = ASK[at][1]), box.isConnected ? 180 : 0);
  };
  a.addEventListener("click", () => (a.textContent = box.classList.toggle("shown") ? "Hide answer" : "Show answer"));
  b.addEventListener("click", () => { at = (at + 1) % ASK.length; show(); });
  show();
  return p;
}
