/* A board: the parts of a page, all drawn from the same answer and shown one at a
   time. It knows how to draw itself again without looking like it moved. */
import { partsOf } from "./mine.js";
import { el } from "./parts.js";
import { report, store } from "./store.js";

/* what somebody has typed and not sent */
const typed = (e) => (e.type === "checkbox" ? e.checked !== e.defaultChecked : e.options ? [...e.options].some((q) => q.selected !== q.defaultSelected) : e.value !== e.defaultValue);

/* host is where it is drawn and scroller is what moves it; read(p) hears which part
   is on the page, and lift() is how far down a new one may start */
export function board(host, scroller, c, { read = () => {}, lift = () => 0 } = {}) {
  let name = "", parts = [], now = -1;
  /* one part, or a word about why there isn't one */
  const make = (P) => {
    P.of = store.at;
    try {
      return P.draw(c) || el`<div><div class="top"><h2>${P.name}</h2></div><p class="lede">${P.none || "Nothing here yet"}</p></div>`;
    } catch (e) {
      console.error(e);
      report(name + "/" + P.id, e);
      return el`<div><div class="top"><h2>Couldn't load ${P.name || "this page"}</h2></div><p class="lede">Your data is safe. Details are in the server log.</p></div>`;
    }
  };
  const put = (p, e) => {
    p.el?.leave?.();
    p.el = e;
    p.box.hidden = !e;
    p.box.replaceChildren(...(e ? [e] : []));
  };
  const B = {
    get name() { return name; },
    get parts() { return parts; },
    get here() { return parts[now]; },
    open(n, id) {
      B.close();
      name = n;
      parts = partsOf(n).map((P) => {
        const b = document.createElement("section");
        b.className = "part" + (P.wide ? " wide" : "");
        b.dataset.part = P.id;
        b.hidden = true;
        return { ...P, box: b, el: null };
      });
      host.classList.remove("again");
      host.style.setProperty("--from", "0px");
      host.replaceChildren(...parts.map((p) => p.box));
      now = Math.max(0, parts.findIndex((p) => p.id === id));
      scroller.scrollTop = 0;
      B.fill();
      read(parts[now]);
    },
    /* draw what is on the page from what is known now. Before anything is known, say so */
    fill() {
      const p = parts[now];
      if (p) put(p, store.view ? make(p) : el`<div><p class="lede">Loading</p></div>`);
    },
    enter() { parts[now]?.el?.enter?.(); },
    close() {
      for (const p of parts) p.el?.leave?.();
      parts = [];
      now = -1;
      name = "";
      host.replaceChildren();
    },
    /* Again, from what the server just said: no entrance, the page where it was, the
       same thing in focus, and every half-written form as it was, except the one that
       just went through. */
    redraw({ focus, form, gently } = {}) {
      if (!name) return;
      /* a part that came or went: lay them out again, on the one you were reading */
      if (partsOf(name).map((p) => p.id).join() !== parts.map((p) => p.id).join()) { const id = parts[now]?.id; B.open(name, id); return B.enter(); }
      const was = document.activeElement, mine = host.contains(was), key = focus || (mine && was.dataset.k), y = scroller.scrollTop;
      /* never take a half-written sentence away because something else arrived */
      if (gently && mine && /INPUT|TEXTAREA|SELECT/.test(was.tagName)) return;
      const half = [...host.querySelectorAll("input[id],textarea[id],select[id]")].filter((e) => e.form !== form && typed(e));
      host.classList.add("again");
      for (const p of parts) if (p !== parts[now]) p.of = 0;
      B.fill();
      for (const e of half) {
        const x = host.querySelector("#" + CSS.escape(e.id));
        if (!x) continue;
        e.type === "checkbox" ? (x.checked = e.checked) : (x.value = e.value);
        /* some answer while you type, so they have to hear it was put back */
        if (x.type === "range" || "live" in x.dataset) x.dispatchEvent(new Event("input"));
      }
      B.enter();
      scroller.scrollTop = y;
      if (key) host.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    },
    /* go to a part, and light up one thing in it if asked */
    to(id, { smooth = true, key = "" } = {}) {
      const p = parts.find((x) => x.id === id);
      if (!p) return false;
      if (p !== parts[now] || !p.el) {
        const was = parts[now], i = parts.indexOf(p);
        if (was) { was.el?.leave?.(); was.box.hidden = true; }
        host.classList.remove("again");
        host.style.setProperty("--from", (i > now ? 28 : -28) + "px");
        now = i;
        /* one you have already been on is the way you left it, unless something changed */
        if (p.el && p.of === store.at && !key) p.box.hidden = false;
        else put(p, store.view ? make(p) : el`<div><p class="lede">Loading</p></div>`);
        scroller.scrollTop = Math.min(scroller.scrollTop, lift());
        p.el.enter?.();
      } else if (!key) scroller.scrollTo({ top: Math.min(scroller.scrollTop, lift()), behavior: smooth ? "smooth" : "instant" });
      read(p);
      if (!key) return true;
      const e = host.querySelector(`[data-k="${CSS.escape(key)}"]`);
      if (!e) return true;
      for (const x of [e.closest("li"), ...(e.closest("ul") || e).children]) if (x) x.hidden = false;
      if (e.getAttribute("aria-expanded") === "false" || (e.getAttribute("aria-pressed") === "false" && e.closest(".grid"))) e.click();
      const r = e.getBoundingClientRect(), v = scroller.getBoundingClientRect(), lit = e.closest("li") || e;
      scroller.scrollTo({ top: scroller.scrollTop + r.top - v.top - v.height * 0.3, behavior: smooth ? "smooth" : "instant" });
      lit.classList.add("lit-up");
      setTimeout(() => lit.classList.remove("lit-up"), 2400);
      e.focus({ preventScroll: true });
      return true;
    },
  };
  return B;
}
