/* The front: a street at night, and a neon sign for each page. The city is one
   picture with every sign switched off; the light of each sign is a picture of its
   own laid over it, so a sign can come on, and now and then act up. */
import { art, ORDER, PICTURE } from "./places.js";
import { PAGES } from "./pages.js";

const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
/* how a tube comes on, and how a tired one stutters: when, and how bright */
const START = [
  [[0, 0], [0.18, 0], [0.19, 0.8], [0.22, 0.8], [0.23, 0.04], [0.4, 0.04], [0.41, 1], [0.43, 1], [0.44, 0.2], [0.47, 0.2], [0.48, 0.9], [0.55, 0.9], [0.56, 0.08], [0.68, 0.08], [0.69, 1], [0.76, 0.7], [0.84, 1], [1, 1]],
  [[0, 0], [0.1, 0], [0.11, 0.5], [0.13, 0.5], [0.14, 0], [0.34, 0], [0.35, 0.9], [0.39, 0.9], [0.4, 0.1], [0.43, 0.1], [0.44, 1], [0.46, 1], [0.47, 0.05], [0.64, 0.05], [0.65, 0.7], [0.67, 0.7], [0.68, 0.25], [0.72, 0.25], [0.73, 1], [0.82, 0.78], [0.9, 1], [1, 1]],
  [[0, 0], [0.24, 0], [0.25, 1], [0.29, 1], [0.3, 0.06], [0.46, 0.06], [0.47, 0.6], [0.5, 0.6], [0.51, 0.1], [0.58, 0.1], [0.59, 1], [0.7, 0.75], [0.8, 1], [1, 1]],
];
const HUM = [
  [[0, 1], [0.08, 0.35], [0.2, 0.35], [0.26, 1], [0.48, 1], [0.52, 0.15], [0.6, 0.15], [0.66, 0.8], [0.74, 0.8], [0.78, 0.4], [0.86, 0.4], [0.92, 1], [1, 1]],
  [[0, 1], [0.1, 0.08], [0.45, 0.08], [0.5, 0.9], [0.56, 0.9], [0.6, 0.12], [0.8, 0.12], [0.86, 1], [0.93, 0.8], [1, 1]],
];
const frames = (l) => l.map(([offset, opacity]) => ({ offset, opacity }));

export function city(box, visit) {
  const base = new Image(), nav = document.createElement("nav"), glow = {}, door = {};
  base.alt = ""; base.className = "street"; base.decoding = "async";
  nav.setAttribute("aria-label", "Pages");
  box.append(base);
  for (const n of ORDER) {
    const g = (glow[n] = new Image()), a = (door[n] = document.createElement("a"));
    g.alt = ""; g.className = "neon"; g.decoding = "async";
    a.href = "#" + n; a.dataset.app = n; a.className = "door";
    a.setAttribute("aria-label", PAGES[n].name);
    box.append(g);
    nav.append(a);
    /* a light touch before you press, so it feels like a thing and not a picture */
    a.addEventListener("pointerenter", () => lit && !calm && a.dataset.on && flick(n, HUM[0], 420));
  }
  box.append(nav);
  let kind = "", lit = false, t = 0, there = true;
  const flick = (n, l, ms, delay = 0) => { for (const a of glow[n].getAnimations()) a.cancel(); return glow[n].animate(frames(l), { duration: ms, delay, fill: "backwards" }); };
  /* Cover the window without ever pushing a sign out of it. Where the picture ends
     before the window does, its edges sink into the dark. */
  const fit = () => {
    const W = innerWidth, H = innerHeight, k = W >= H ? "wide" : "tall", P = PICTURE[k], S = Object.values(P.sign);
    if (k !== kind) {
      kind = k;
      base.src = art(P.base);
      for (const n of ORDER) {
        glow[n].src = art(P.glow(n));
        const [x, y, w, h] = P.sign[n];
        Object.assign(door[n].style, { left: (x / P.w) * 100 + "%", top: (y / P.h) * 100 + "%", width: (w / P.w) * 100 + "%", height: (h / P.h) * 100 + "%" });
      }
    }
    const x0 = Math.min(...S.map((s) => s[0])), y0 = Math.min(...S.map((s) => s[1])), x1 = Math.max(...S.map((s) => s[0] + s[2])), y1 = Math.max(...S.map((s) => s[1] + s[3]));
    const head = H < 520 ? 24 : 100, z = Math.min(Math.max(W / P.w, H / P.h), (W - 24) / (x1 - x0), (H - head - 24) / (y1 - y0)), w = P.w * z, h = P.h * z;
    const put = (size, room, a, b, least) => { const at = (room + least) / 2 - ((a + b) / 2) * z, over = size >= room; return over ? Math.max(room - size, Math.min(0, at)) : at; };
    const left = Math.abs(w - W) < 1 ? 0 : put(w, W, x0, x1, 0), top = Math.abs(h - H) < 1 ? 0 : put(h, H, y0, y1, h >= H ? 0 : head);
    Object.assign(box.style, { width: w + "px", height: h + "px", transform: `translate(${left}px,${top}px)` });
    box.classList.toggle("short", w < W - 1 || h < H - 1);
  };
  const next = () => {
    clearTimeout(t);
    if (!calm) t = setTimeout(() => {
      const l = ORDER.filter((n) => door[n].dataset.on);
      if (there && lit && !document.hidden && l.length) flick(l[Math.floor(Math.random() * l.length)], HUM[Math.random() < 0.5 ? 0 : 1], 700 + Math.random() * 900);
      next();
    }, 5000 + Math.random() * 9000);
  };
  addEventListener("resize", fit);
  fit();
  return {
    fit, door,
    ready: () => Promise.all([base, ...ORDER.map((n) => glow[n])].map((i) => i.decode().catch(() => {}))),
    /* which signs have power */
    power(l) {
      for (const n of ORDER) { const on = l.includes(n); if (on) door[n].dataset.on = 1; else delete door[n].dataset.on; door[n].hidden = !on; glow[n].classList.toggle("dead", !on); }
    },
    /* all of them come on, not quite together */
    start(quick) {
      if (lit) return;
      lit = true;
      box.classList.add("on");
      if (!calm && !quick) ORDER.forEach((n, i) => flick(n, START[i % 3], 1400 + (i % 3) * 150, 150 + i * 330));
      next();
    },
    stop() { lit = false; box.classList.remove("on"); },
    /* the sign you just came back out of */
    blink: (n) => !calm && door[n]?.dataset.on && flick(n, HUM[1], 620),
    here(v) { there = v; },
    /* where the door is on the screen, the way a clip is written */
    clip(n) {
      const r = door[n].getBoundingClientRect();
      return `inset(${r.top.toFixed(1)}px ${(innerWidth - r.right).toFixed(1)}px ${(innerHeight - r.bottom).toFixed(1)}px ${r.left.toFixed(1)}px round 10px)`;
    },
  };
}
