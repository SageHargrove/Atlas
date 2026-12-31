/* The shell. The front is a street with a sign for each page; a page opens out of
   its sign and closes back into it. Only one page is ever there, and the way
   between two of them is home. */
import "./style/base.css";
import "./style/home.css";
import "./style/page.css";
import "./style/pieces.css";
import "./style/things.css";
import "./style/seek.css";
import "./style/finances.css";
import "./style/career.css";
import "./style/projects.css";
import "./style/calendar.css";
import "./style/wide.css";
import { board } from "./board.js";
import { city } from "./home.js";
import { partsOf, shown, tabsOf } from "./mine.js";
import { nowAt, PAGES } from "./pages.js";
import { art } from "./places.js";
import { seeker } from "./seek.js";
import { settings } from "./settings.js";
import { signIn } from "./signin.js";
import { load, redo, report, send, SignedOut, store, today, undo } from "./store.js";

const $ = (q) => document.querySelector(q), B = document.body, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const home = $(".home"), page = $(".page"), H1 = $(".page h1"), tabs = $(".tabs"), subs = $(".subs"), roll = $(".roll"), view = $(".view");
const wide = () => innerWidth >= 900;
B.style.setProperty("--walker", `url("${new URL(art("walker.webp"), document.baseURI)}")`);
B.style.setProperty("--dusk", `url("${new URL(art(innerWidth > 700 ? "samurai-wide.webp" : "samurai.webp"), document.baseURI)}")`);
/* leaves going by in front of the moon */
$(".scene").innerHTML = [[0.85, 13, 11, 2], [0.69, 9, 15, 9], [0.95, 11, 13, 6], [0.57, 8, 18, 4], [0.78, 10, 16, 12]].map(([x, s, t, d], i) => `<svg width="${s}" height="${s}" viewBox="-11 -11 22 22" style="left:${x * 100}%;animation-duration:${t}s;animation-delay:-${d}s"><path d="M0 -10 2.4 -4 8 -6.5 5.2 -1 10 1.5 4.5 3 5 8.5 1 5.5 0 11 -1 5.5 -5 8.5 -4.5 3 -10 1.5 -5.2 -1 -8 -6.5 -2.4 -4Z" fill="${["#e5383c", "#a81d22", "#c9282d"][i % 3]}"/></svg>`).join("");
let cur = "home", trip = 0;

/* ---------- a word at the bottom ---------- */
let toastT = 0;
/* act is what tapping it does. One that asks for a tap stays until it gets one,
   unless it is told how long to wait */
function toast(t, act, ms) {
  const e = $(".toast"), over = $("dialog[open]");
  /* an open box is on top of everything, so it has to say it itself */
  if (e.parentNode !== (over || B)) {
    (over || B).append(e);
    over?.addEventListener("close", () => B.append(e), { once: true });
  }
  e.textContent = t;
  e.classList.toggle("press", !!act);
  e.onclick = act && (() => { e.classList.remove("on"); act(); });
  e.classList.add("on");
  clearTimeout(toastT);
  if (!act || ms) toastT = setTimeout(() => e.classList.remove("on"), ms || 1900 + t.length * 38);
}

/* ---------- what a page can ask for ---------- */
/* the form whose own handler is running right now, if one is */
let sent = null;
view.addEventListener("submit", (x) => (sent = x.target), true);
view.addEventListener("submit", () => (sent = null));
const ctx = {
  calm, toast, redraw, wide,
  v: () => store.view,
  width: () => view.querySelector(".part:not([hidden])")?.clientWidth || view.clientWidth,
  /* Send one change. True when it happened; everything is drawn again from the
     answer either way, so what you see is always what was kept. o.kept runs in
     between, for anything a page remembers by itself; o.to goes to a part. */
  async do(action, o = {}) {
    const form = sent;
    try {
      const v = await send(action);
      /* a slip is one tap to take back */
      if (v.gone && v.undo) toast(`${v.say ? v.say.replace(/\.$/, "") : "Removed"}. Tap to undo`, () => ctx.undo(v.undo), 7000);
      else if (v.say) toast(v.say);
      o.kept?.();
      redraw({ ...o, form });
      if (o.to) visit(cur + "/" + o.to);
      return true;
    } catch (e) {
      if (e instanceof SignedOut) { door(); return false; }
      toast(e.message);
      redraw(o);
      return false;
    }
  },
  /* each one offers the other, so going back and forth is safe */
  undo: (id) => ctx.step(undo, id),
  redo: (id) => ctx.step(redo, id),
  async step(f, id) {
    try { const v = await f(id); redraw(); if (v.redo) toast(`${v.say}. Tap to redo`, () => ctx.redo(v.redo), 7000); else toast(`${v.say}. Tap to undo`, () => ctx.undo(v.undo), 7000); } catch (e) { if (e instanceof SignedOut) door(); else toast(e.message); }
  },
  seek: () => seek(),
  settings: (part) => setup(part),
};

/* ---------- the page ---------- */
/* a tab opens on what you last had open in it */
const last = new Map();
/* the scene at the top of a page, once it has been scrolled past, stays past */
const lift = () => view.offsetTop - roll.offsetTop - (subs.hidden ? 0 : subs.offsetHeight + 10);
const place = board(view, roll, ctx, { read: names, lift });
const link = (n, id, name, on, more = "") => { const a = document.createElement("a"); a.href = `#${n}/${id}`; a.textContent = name; a.dataset.part = id; if (more) a.dataset.tab = more; if (on) a.setAttribute("aria-current", "page"); return a; };
/* the tabs, and the smaller row under them when a tab holds more than one thing */
function names(p) {
  const n = place.name, T = tabsOf(n), t = T.find((x) => x.parts.some((q) => q.id === p.id)) || T[0];
  last.set(n + t.id, p.id);
  const at = tabs.querySelector("i")?.style.cssText, key = T.map((x) => x.id).join(), same = tabs.dataset.of === n + key;
  if (!same) { tabs.dataset.of = n + key; tabs.setAttribute("aria-label", PAGES[n].name); tabs.replaceChildren(...T.map((x) => link(n, "", x.name, false, x.id)), document.createElement("i")); }
  for (const a of tabs.querySelectorAll("a")) {
    const x = T.find((q) => q.id === a.dataset.tab), was = last.get(n + x.id);
    a.href = `#${n}/${x === t ? p.id : x.parts.some((q) => q.id === was) ? was : x.parts[0].id}`;
    a.toggleAttribute("aria-current", x === t);
    if (x === t) a.setAttribute("aria-current", "page");
  }
  if (same && at) void tabs.offsetWidth;
  line();
  subs.hidden = t.parts.length < 2;
  subs.classList.toggle("broad", !!p.wide);
  if (subs.dataset.of !== n + t.id + t.parts.length) { subs.dataset.of = n + t.id + t.parts.length; subs.setAttribute("aria-label", t.name); subs.replaceChildren(...t.parts.map((q) => link(n, q.id, q.name, false))); }
  for (const a of subs.children) { a.removeAttribute("aria-current"); if (a.dataset.part === p.id) { a.setAttribute("aria-current", "page"); if (subs.scrollWidth > subs.clientWidth) subs.scrollTo({ left: a.offsetLeft - 60, behavior: calm ? "auto" : "smooth" }); } }
}
function line() {
  const a = tabs.querySelector("[aria-current]"), i = tabs.querySelector("i");
  if (a && i) { i.style.width = a.offsetWidth + "px"; i.style.transform = `translateX(${a.offsetLeft}px)`; }
}
function redraw(o = {}) {
  street.power(shown());
  if (cur === "home") return;
  place.redraw(o);
  if (place.here) names(place.here);
}

/* ---------- getting around ---------- */
const street = city($(".skyline"));
const put = (h) => { try { history.pushState(null, "", h); } catch {} };
const read = (hash = location.hash) => {
  const [n, t] = nowAt(hash.slice(1)).split("/");
  return PAGES[n] && n !== "home" ? [n, partsOf(n).some((q) => q.id === t) ? t : null] : ["home", null];
};
const kill = (e) => e.getAnimations().forEach((a) => a.cancel());
const EASE = "cubic-bezier(.3,.8,.2,1)";
/* o.dir: which way it was swiped; o.first: the page was opened right here */
function go(n, t, { first = false, key = "" } = {}) {
  /* nothing to see until somebody is signed in */
  if (doorOpen && n !== "home") return;
  if (n === cur) return n === "home" ? undefined : place.to(t || place.parts[0]?.id, { key, smooth: !calm });
  const was = cur, me = ++trip;
  cur = n;
  freshen();
  for (const e of [page, home, $(".inner")]) kill(e);
  street.here(n === "home");
  if (n === "home") {
    B.classList.add("at-home");
    home.inert = false;
    const shut = () => { if (me !== trip) return; page.hidden = true; place.close(); delete B.dataset.app; };
    if (calm) shut();
    else {
      home.animate([{ transform: "scale(.94)", opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 460, easing: EASE });
      $(".inner").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: "forwards" });
      page.animate([{ clipPath: "inset(0 0 0 0 round 0px)", opacity: 1 }, { opacity: 1, offset: 0.75 }, { clipPath: street.clip(was), opacity: 0 }], { duration: 400, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).finished.then(shut, () => {});
      setTimeout(() => me === trip && street.blink(was), 420);
    }
    street.door[was]?.focus({ preventScroll: true, focusVisible: false });
    return;
  }
  B.classList.remove("at-home");
  B.dataset.app = n;
  home.inert = true;
  H1.textContent = PAGES[n].name;
  page.setAttribute("aria-label", PAGES[n].name);
  page.hidden = false;
  subs.dataset.of = tabs.dataset.of = "";
  place.open(n, t);
  if (key) place.to(t || place.parts[0].id, { key, smooth: false });
  if (!calm && !first) {
    if (was === "home") {
      page.animate([{ clipPath: street.clip(n) }, { clipPath: "inset(0 0 0 0 round 0px)" }], { duration: 460, easing: EASE });
      home.animate([{ transform: "none", opacity: 1 }, { transform: "scale(.94)", opacity: 0.4 }], { duration: 460, easing: EASE });
      $(".inner").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 140, fill: "backwards" });
    } else $(".inner").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
  }
  setTimeout(() => me === trip && place.enter(), first || calm ? 0 : 240);
  if (!first) roll.focus({ preventScroll: true });
}
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  visit(a.getAttribute("href").slice(1));
});
/* somewhere, a part of it, and one thing in that part */
function visit(path, key) {
  const [n, t] = nowAt(path).split("/");
  if (n === "settings") return setup(t);
  if (!PAGES[n]) return;
  if (n !== cur || t !== place.here?.id) put("#" + nowAt(path));
  go(n, t, { key });
}
const seek = seeker({ visit, c: ctx }), setup = settings(ctx);
$(".find").addEventListener("click", seek);
$(".setup-go").addEventListener("click", () => setup());
addEventListener("popstate", () => { const [n, t] = read(); go(n, t); });
addEventListener("resize", line);
addEventListener("keydown", (e) => {
  const shut = B.classList.contains("locked");
  if ((e.ctrlKey || e.metaKey) && e.key === "k" && !shut) { e.preventDefault(); return seek(); }
  /* in a text box these belong to the text */
  const k = (e.ctrlKey || e.metaKey) && !e.altKey && !/INPUT|TEXTAREA/.test(e.target.tagName) && !shut ? e.key.toLowerCase() : "";
  if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); return ctx.redo(); }
  if (k === "z") { e.preventDefault(); return ctx.undo(); }
  if (e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === "/" && !shut) { e.preventDefault(); return seek(); }
  if (cur === "home") return;
  if (e.key === "Escape") visit("home");
  else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); beside(e.key === "ArrowRight" ? 1 : -1); }
});

/* ---------- a thumb ----------
   Sideways goes to the part beside this one, tab after tab. */
function beside(d) {
  const l = place.parts, i = l.indexOf(place.here) + d;
  if (l[i]) visit(`${cur}/${l[i].id}`);
}
let sw = null;
roll.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" || e.target.closest("[data-drag],.subs,input,textarea,select,.map")) return;
  sw = { x: e.clientX, y: e.clientY, t: e.timeStamp, on: false };
});
roll.addEventListener("pointermove", (e) => {
  if (!sw || sw.on) return;
  const x = Math.abs(e.clientX - sw.x), y = Math.abs(e.clientY - sw.y);
  if (y > 12 && x <= y * 1.4) sw = null; else if (x > 14) sw.on = true;
});
roll.addEventListener("pointercancel", () => (sw = null));
roll.addEventListener("pointerup", (e) => {
  const q = sw; sw = null;
  if (!q?.on) return;
  const x = e.clientX - q.x, v = Math.abs(x) / Math.max(1, e.timeStamp - q.t);
  if (Math.abs(x) < 56 && v < 0.5) return;
  /* the end of a swipe is not a tap on whatever was under it */
  const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
  addEventListener("click", eat, true);
  setTimeout(() => removeEventListener("click", eat, true), 60);
  const own = e.target.closest?.("[data-turn]");
  if (own) own.dispatchEvent(new CustomEvent("turn", { detail: x < 0 ? 1 : -1 })); else beside(x < 0 ? 1 : -1);
});

/* ---------- keeping up ----------
   Come back after a while, or after midnight, and it quietly catches up. */
const mine = /\/assets\/([\w.-]+\.js)/.exec(import.meta.url)?.[1];
async function freshen(ms = 60e3) {
  const was = store.view;
  if (doorOpen || (was && Date.now() - store.at < ms && was.day === today())) return;
  try {
    const v = await load();
    /* opened with no signal, and now there is one */
    if (!was) $(".toast").classList.remove("on");
    if (v.rev !== was?.rev || v.day !== was.day) redraw({ gently: true });
    if (mine && v.build && v.build !== mine) toast("Update available. Tap to reload", () => location.reload());
  } catch (e) { if (e instanceof SignedOut) door(); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) freshen(20e3); });
addEventListener("online", () => freshen(20e3));
setInterval(() => !document.hidden && freshen(5 * 60e3), 60e3);

/* ---------- the door ---------- */
let doorOpen = false;
function door() {
  if (doorOpen) return;
  doorOpen = true;
  if (cur !== "home") { history.replaceState(null, "", "#home"); go("home"); }
  B.classList.add("locked");
  street.stop();
  home.append(signIn(async () => {
    doorOpen = false;
    B.classList.remove("locked");
    await load().catch((e) => toast(e.message));
    redraw();
    street.start();
    welcome();
  }));
}
/* the first time there is anybody here, ask what they want on it */
const welcome = () => store.view?.mine.fresh && setup("mine");

/* ---------- begin ---------- */
async function begin() {
  const books = load().then(() => "in", (e) => (e instanceof SignedOut ? "out" : e));
  const [n] = read(), b = await Promise.race([books, wait(n === "home" ? 1200 : 6000)]);
  const late = (x) => { if (x === "out") door(); else if (x !== "in") toast(x.message + " Tap to try again.", () => location.reload()); else redraw(); };
  await Promise.race([Promise.all([document.fonts.ready, n === "home" && street.ready()]), wait(2500)]);
  street.power(shown());
  if (n !== "home" && b !== "out") go(...read(), { first: true });
  B.classList.remove("boot");
  if (b === "out") door();
  else { street.start(n !== "home"); if (b === undefined) books.then(late); else if (b !== "in") late(b); else welcome(); }
  window.ready = 1;
}
addEventListener("error", (e) => report("window", e.error || e.message));
addEventListener("unhandledrejection", (e) => report("promise", e.reason));
addEventListener("atlas-say", (e) => toast(e.detail));
if ("serviceWorker" in navigator && !store.demo) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
/* for looking at it from the console, and for the tests that photograph it */
window.X = { get cur() { return cur; }, go: visit, store, place, seek, tab: (t) => place.to(t, { smooth: false }) };
begin();
