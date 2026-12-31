/* Finances. */
import { el, html, svgs, all, top, usd, price, some, cap, and, scrub, count, press, pressed, adder, change, editor, editingIs, pen, brief, long, plus, when, on, monthName, gap } from "../parts.js";
import { afford, priced } from "../afford.js";
import { sync, today } from "../store.js";
import { owing } from "./owing.js";

const ago = (iso) => {
  const h = (Date.now() - Date.parse(iso)) / 36e5;
  return !(h >= 0) ? "" : h < 1 ? "less than an hour ago" : h < 24 ? some(Math.round(h), "hour") + " ago" : gap(iso.slice(0, 10)) === -1 ? "yesterday" : some(Math.round(h / 24), "day") + " ago";
};
/* where the numbers came from, and a way to ask again */
function source(c) {
  const you = c.v().you;
  if (!you.bank) return "";
  const n = el`<p class="note from">${you.synced ? "Updated " + ago(you.synced) : "From your bank"}. <button type="button" class="quiet">Refresh</button></p>`, b = n.lastElementChild;
  b.addEventListener("click", async () => {
    b.disabled = true;
    b.textContent = "Checking";
    try {
      const r = await sync();
      c.toast(r.newTx ? cap(some(r.newTx, "new transaction")) : "No new transactions");
      c.redraw();
    } catch (e) {
      c.toast(e.message);
      b.disabled = false;
      b.textContent = "Refresh";
    }
  });
  return n;
}
const empty = (c) => {
  const p = el`<div>${top("Finances")}<p class="lede">Connect your bank to see balances, bills and spending, or add accounts by hand.</p><div class="two"><button type="button" class="go">Connect your bank</button></div><div class="tools"></div></div>`;
  p.querySelector(".go").addEventListener("click", () => c.settings("bank"));
  p.querySelector(".tools").append(adder(c, account));
  return p;
};
/* an account you keep up yourself */
export const KINDS = [["Checking", "Checking"], ["Savings / HYSA", "Savings"], ["Brokerage", "Investments"], ["IRA / Roth", "IRA or Roth"], ["401k", "401k"], ["Crypto", "Crypto"], ["Real estate / Home", "A home"], ["Other asset", "Other asset"], ["Credit card", "Credit card"], ["Auto loan", "Car loan"], ["Student loan", "Student loan"], ["Mortgage", "Mortgage"], ["Personal loan", "Personal loan"], ["Other debt", "Other debt"]];
const account = { id: "account", say: "Add an account", fields: [{ k: "n", say: "Name", hint: "Everyday checking", need: 1, max: 60 }, { k: "t", say: "Type", options: KINDS }, { k: "v", say: "Balance", hint: "$1,200", mode: "decimal", need: 1 }], make: (v) => ({ type: "addAccount", ...v }) };

/* ---------- what is in the account, and whose it is ----------
   One slab of stone cut into pieces: yours, each bill before payday, and what
   you put away. The number at the top of the page is the bright piece. */
export function slab(m) {
  const b = [...m.due].sort((x, y) => y.v - x.v), few = b.slice(0, 2), rest = b.slice(2), sum = rest.reduce((s, x) => s + x.v, 0), short = m.owed + m.aside - m.now;
  const cut = [...(m.safe > 0 || short <= 0 ? [["yours", "Left", "to spend", m.safe]] : []), ...few.map((x) => ["bill", x.n, when(x.on), x.v]), ...(rest.length ? [["bill", some(rest.length, "more bill"), "before payday", sum]] : []), ...(m.aside ? [["save", "Savings", "set aside", m.aside]] : [])];
  return html`<ul class="slab ${cut.length > 3 ? "many" : ""}" aria-label="Checking, split by what it is for">${cut.map(([k, t, s, v]) => html`<li class="${k}" style="flex-grow:${Math.max(1, Math.round(v))}"><b>${price(v)}</b><span>${t}</span><small>${s}</small></li>`)}</ul>${short > 0.5 ? html`<p class="lede bad">That's ${usd(short)} more than you have in the account.</p>` : ""}`;
}

/* ---------- overview ----------
   What is in the bank, where it has been, and what is yours to spend. Under that,
   the days around today: the bills, the paydays, and what you usually spend. */
let range = 30;
const RANGE = [["1W", 7], ["1M", 30], ["3M", 91], ["1Y", 365]];
/* the line of what was in the bank, read with a finger */
function stock(c, C, say) {
  const n0 = C.line.length, box = el`<div class="stock"></div>`;
  const ranges = RANGE.filter(([, d], i) => !i || n0 > RANGE[i - 1][1] + 1);
  if (!ranges.some(([, d]) => d === range)) range = ranges.at(-1)[1];
  const draw = (fresh) => {
    const l = C.line.slice(-(range + 1)), n = l.length, W = Math.max(280, box.clientWidth || c.width()), H = c.wide() ? 380 : 170, hi = Math.max(...l), lo = Math.min(...l), pad = (hi - lo || Math.abs(hi) || 1) * 0.12, X = (i) => (i / (n - 1)) * W, Y = (v) => 8 + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (H - 16);
    const d = l.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(""), day = (i) => plus(today(), i - n + 1);
    const fig = el`<div class="tape ${fresh ? "" : "again"}" aria-label="Money in the bank, day by day"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path class="rule" d="M0 ${H * 0.15}H${W}M0 ${H * 0.5}H${W}M0 ${H * 0.85}H${W}"/><path class="under" d="${d}L${W} ${H}L0 ${H}Z"/><path class="ln" pathLength="1" d="${d}"/><line class="pin" y1="0" y2="${H}"/><circle class="bead" r="5"/></svg></div>`, pin = fig.querySelector(".pin"), bead = fig.querySelector(".bead");
    box.replaceChildren(fig, el`<div class="ranges" role="group" aria-label="How far back">${ranges.map(([t, k]) => html`<button type="button" aria-pressed="${k === range}" data-r="${k}" data-k="r-${k}">${t}</button>`)}</div>`);
    scrub(fig, n, (i) => {
      const x = X(i).toFixed(1);
      pin.setAttribute("x1", x); pin.setAttribute("x2", x);
      pin.style.opacity = i < n - 1 ? 1 : 0;
      bead.setAttribute("cx", Math.min(W - 6, Math.max(6, x))); bead.setAttribute("cy", Y(l[i]).toFixed(1));
      say(i < n - 1 ? { v: l[i], t: long(day(i)) } : { v: l[i], up: l[n - 1] - l[0], t: { 7: "this week", 30: "this month", 91: "in 3 months", 365: "this year" }[range] });
    }, n - 1);
    all(box, "[data-r]").forEach((b) => b.addEventListener("click", () => { range = +b.dataset.r; draw(true); box.querySelector(`[data-r="${range}"]`).focus(); }));
  };
  box.draw = draw;
  return box;
}
const spark = (l) => { const lo = Math.min(...l), hi = Math.max(...l), d = l.map((v, i) => `${i ? "L" : "M"}${((i / (l.length - 1)) * 68 + 2).toFixed(1)} ${(24 - ((v - lo) / (hi - lo || 1)) * 20).toFixed(1)}`).join(""); return html`<svg class="spark ${l.at(-1) < l[0] ? "down" : ""}" width="72" height="28" viewBox="0 0 72 28" aria-hidden="true"><path d="${d}"/></svg>`; };
export function month(c) {
  const V = c.v().money, m = V.month;
  if (!m.any) return empty(c);
  const C = V.cash, A = V.accounts, kind = (a) => (KINDS.find(([k]) => k === a.t) || ["", a.t])[1];
  const p = el`<div class="cols"><div class="a"><div class="bank"><span>In the bank</span><b></b><small></small></div><div class="line"></div></div>
    <div class="b"><div class="yours-to"><p><b>${usd(m.safe)}</b><span>to spend by ${m.pay ? when(m.pay.on) : "month end"}</span></p></div><ul class="accts">${[...A.have, ...A.owe].map((a) => html`<li><a href="#money/${a.k === "cash" && !a.owe ? "latest" : "worth"}"><span>${a.n}<small>${kind(a)}</small></span>${C.each[a.id] ? spark(C.each[a.id].l) : html`<i></i>`}<b>${a.owe ? "-" : ""}${usd(a.v)}${C.each[a.id] && Math.abs(C.each[a.id].ch) >= 1 ? html`<small class="${C.each[a.id].ch < 0 ? "bad" : "up"}">${C.each[a.id].ch < 0 ? "-" : "+"}${usd(Math.abs(C.each[a.id].ch))}</small>` : ""}</b></a></li>`)}</ul></div>
    <div class="soon"><h3>${m.from} until ${m.pay ? "payday" : "month end"}</h3>${slab(m)}</div></div>`;
  const big = p.querySelector(".bank b"), under = p.querySelector(".bank small");
  let first = true;
  const say = ({ v, up, t }) => {
    if (first) { first = false; count(big, v, { key: "bank" }); } else { big._c = (big._c || 0) + 1; big.textContent = usd(v); }
    under.className = up == null ? "" : up < 0 ? "bad" : "up";
    under.textContent = up == null ? t : Math.abs(up) < 1 ? `No change ${t}` : `${up > 0 ? "+" : "-"}${usd(Math.abs(up))} ${t}`;
  };
  if (C.line.length > 2) { const s = stock(c, C, say); p.querySelector(".line").replaceWith(s); s.draw(true); requestAnimationFrame(() => s.isConnected && Math.abs(s.clientWidth - +s.querySelector("svg").getAttribute("width")) > 1 && s.draw(true)); }
  else { p.querySelector(".line").remove(); say({ v: m.cash, t: "" }); }
  const R = river(c, m), w = wish(c, V, R.buy);
  p.querySelector(".yours-to").append(w);
  p.querySelector(".soon").append(R);
  if (m.owe) p.querySelector(".soon .slab").after(el`<p class="lede">Card balance: ${usd(m.owe)}</p>`);
  p.append(source(c) || "");
  if (asked) w.start();
  return p;
}
/* The level of the account, day by day. Behind you it happened; ahead it is worked
   out. What moves it is written over the day it happens on. Type in something you
   might buy and it drops by that much, so you can see if it would still be there on
   Thursday. */
function river(c, m) {
  const D0 = [...m.past, ...m.next], z = m.past.length - 1, n = D0.length, W = 720, H = 144, X = (i) => (i / (n - 1)) * W, was = m.past.findLastIndex((d) => d.came > 200);
  let D = D0, lo = 0, hi = 1, buy = { n: "", v: 0 };
  const Y = (v) => H - ((v - lo) / (hi - lo)) * H;
  const line = (l, a, b) => {
    let s = `M${X(a)} ${Y(l[a].v)}`;
    for (let i = a + 1; i <= b; i++) {
      const k = X(i) - (W / (n - 1)) * 0.5;
      s += `C${k} ${Y(l[i - 1].v)} ${k} ${Y(l[i].v)} ${X(i)} ${Y(l[i].v)}`;
    }
    return s;
  };
  const p = el`<figure class="flow"><div class="plot river" aria-label="What is in the account, day by day"><div class="flags" aria-hidden="true"></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"></svg><i class="now" style="left:${(X(z) / W) * 100}%"></i><i class="low"></i><i class="at"></i></div>
      <div class="axis"><span>${brief(D[0].on)}</span><span style="left:${(X(z) / W) * 100}%">today</span><span>${brief(D[n - 1].on)}</span></div><figcaption class="read"></figcaption></figure>`;
  const box = p.querySelector(".flags"), svg = p.querySelector("svg"), low = p.querySelector(".low"), dot = p.querySelector(".at"), read = p.querySelector(".read"), w = Math.max(280, c.width());
  let lowest = null, dry = null;
  const draw = () => {
    D = D0.map((d, i) => (i > z ? { ...d, v: d.v - buy.v } : d));
    /* something far too dear drops out of the picture instead of flattening it */
    hi = Math.max(1, ...D0.map((d) => d.v)) * 1.04;
    lo = Math.min(0, Math.max(-0.3 * hi, ...[Math.min(...D.map((d) => d.v))]));
    lowest = D.slice(z + 1).reduce((a, d) => (d.v < a.v ? d : a), D[z + 1]);
    dry = D.slice(z + 1).find((d) => d.v < 0);
    const at = D.indexOf(lowest), fell = [...D.slice(0, z), { v: D0[z].v }, ...D.slice(z + 1)];
    svg.replaceChildren(...svgs`<defs><linearGradient id="wet" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--hue)" stop-opacity=".56"/><stop offset="1" stop-color="var(--hue)" stop-opacity=".05"/></linearGradient></defs>
      <path d="${line(D, 0, z)}L${X(z)} ${Y(lo)}L0 ${Y(lo)}Z" fill="url(#wet)"/><path d="${line(fell, z, n - 1)}L${W} ${Y(lo)}L${X(z)} ${Y(lo)}Z" fill="url(#wet)" opacity=".45"/><path d="${line(D, 0, z)}" class="ln"/>${buy.v ? html`<path d="${line(D0, z, n - 1)}" class="ln ahead before"/>` : ""}<path d="${line(fell, z, n - 1)}" class="ln ahead"/>${lo < 0 ? html`<path d="M0 ${Y(0)}H${W}" class="zero"/>` : ""}`);
    low.className = "low" + (dry ? " dry" : "");
    low.style.left = `${(X(at) / W) * 100}%`;
    low.style.setProperty("--y", Math.min(1, Y(D[at].v) / H));
    flags();
  };
  /* The flags: the last payday behind you, then everything that moves it by
     itself. The biggest get a place first, as near the water as there is room.
     Nothing is written over a line that comes down from another flag. */
  const flags = () => {
    const ev = [...(buy.v ? [{ i: z, t: cap(buy.n) || "This", v: -buy.v, mine: 1 }] : []), ...(was >= 0 && was < z - 1 ? [{ i: was, t: "Payday", v: D[was].came }] : []), ...m.next.flatMap((d, k) => [...d.inn.map((x) => ({ i: z + 1 + k, t: "Payday", v: x[1] })), ...d.out.map((x) => ({ i: z + 1 + k, t: x[0], v: -x[1] }))])];
    const put = [];
    box.replaceChildren();
    for (const e of ev.sort((a, b) => (b.mine || 0) - (a.mine || 0) || Math.abs(b.v) - Math.abs(a.v)).slice(0, 7)) {
      const t = e.t.length > 17 ? e.t.split(" ")[0] : e.t, v = (e.v > 0 ? "+" : "-") + usd(Math.abs(e.v)), x = (e.i / (n - 1)) * w, long = (t.length + v.length + 1) * 7 + 10, a = Math.max(0, Math.min(w - long, x - long / 2)), b = a + long;
      const r = [2, 1, 0].find((k) => put.every((o) => (o.r === k ? a > o.b + 8 || b < o.a - 8 : o.x === x || (o.r > k ? x < o.a - 3 || x > o.b + 3 : o.x < a - 3 || o.x > b + 3))));
      if (r === undefined) continue;
      put.push({ r, a, b, x, i: e.i, up: e.v > 0, mine: e.mine });
      box.append(el`<span class="${e.v > 0 ? "in" : "out"} ${e.mine ? "mine" : ""}" style="left:${((a / w) * 100).toFixed(2)}%;--r:${r}">${t} <b>${v}</b></span>`);
    }
    for (const o of put) if (!put.some((q) => q.x === o.x && q.r > o.r)) box.append(el`<i class="${o.up ? "in" : "out"} ${o.mine ? "mine" : ""}" style="left:${((o.x / w) * 100).toFixed(2)}%;--r:${o.r};--y:${o.mine ? 0 : Math.min(1, Y(D[o.i].v) / H).toFixed(4)}"></i>`);
  };
  draw();
  const say = () => (dry ? `Runs out ${on(dry.on)} at your usual spending.` : `Lowest: ${usd(lowest.v)}, ${on(lowest.on)}, at your usual spending.`);
  const again = scrub(p.querySelector(".plot"), n, (i) => {
    const d = D[i], q = i > z ? [...d.inn.map((x) => `payday, ${usd(x[1])} in`), ...d.out.map((x) => `${x[0]}, ${price(x[1])} out`)] : [...(d.came ? [`${usd(d.came)} came in`] : []), ...(d.spent ? [`${usd(d.spent)} went out${d.most ? `, mostly ${d.most}` : ""}`] : [])];
    dot.style.left = `${(X(i) / W) * 100}%`;
    dot.style.setProperty("--y", Math.min(1, Y(d.v) / H));
    read.replaceChildren(i === z ? el`<span>${say()} Drag the chart to see any day.</span>` : el`<span><b>${usd(d.v)}</b> ${on(d.on)}${q.length ? ": " + q.join("; ") : ""}.</span>`);
  }, z);
  p.buy = (b) => { buy = b; draw(); again(); };
  return p;
}

/* Can I get it? One field, and the answer while you type. */
let asked = "";
export const wonder = (t) => (asked = t);
function wish(c, V, buy) {
  const S = V.saving, p = el`<form class="wish" autocomplete="off"><label class="sr" for="wish">Can I afford it?</label><input id="wish" data-k="wish" data-live maxlength="60" placeholder="Can I afford $180" enterkeyhint="done" value="${asked}"><p class="lede" role="status"></p><ul class="wants">${S.wants.map((x) => html`<li><button type="button" data-id="${x.id}">${x.n} <b>${usd(x.v)}</b></button></li>`)}</ul><div class="two"></div></form>`;
  const q = p.querySelector("input"), out = p.querySelector("[role=status]"), two = p.querySelector(".two"), kept = (x) => S.wants.find((w) => w.n.toLowerCase() === x.n.toLowerCase() && w.v === x.v);
  const answer = (v) => {
    const a = afford(V, v), before = V.month.pay ? `before ${when(V.month.pay.on)}` : "this month", low = a.on ? `Your balance would drop to ${usd(a.low)}, ${on(a.on)}.` : "";
    if (a.k === "yes") return ["Yes.", a.left < 1 ? `That uses everything you have left to spend ${before}.` : `You'd still have ${usd(a.left)} to spend ${before}.`];
    if (a.k === "tight") return a.over <= V.month.aside ? ["Tight.", `It works if you put ${usd(a.over)} less into savings this month. ${low}`] : ["Tight.", `It cuts into ${V.month.pay ? when(V.month.pay.on) + "'s paycheck" : "your next paycheck"}. ${low}`];
    if (a.k === "wait") return ["Not yet.", `Wait until ${when(a.on)}${a.paid ? ", when you're paid," : ""} and you'd have ${usd(a.spare)} left.`];
    const could = a.stash >= v ? ` You could use savings, which would leave ${usd(a.stash - v)}.` : "";
    if (a.k === "save") return ["Not yet.", `Saving ${usd(S.kept)} a month like usual, you could buy it ${a.months < 1.2 ? "in about a month" : `around ${long(plus(today(), Math.round(a.months * 30.4))).split(", ")[1].split(" ")[0]}${a.months > 11 ? " " + plus(today(), Math.round(a.months * 30.4)).slice(0, 4) : ""}`}.${could}`];
    return ["No.", S.kept > 0 ? `At ${usd(S.kept)} saved a month, it would take years.${could}` : `You don't have anything left over in a usual month.${could}`];
  };
  const go = () => {
    const x = priced(q.value), had = x.v && kept(x);
    asked = q.value;
    buy(x);
    out.replaceChildren(...(x.v ? el`<span><b>${answer(x.v)[0]}</b> ${answer(x.v)[1]}</span>`.childNodes : []));
    two.replaceChildren();
    if (!x.v) return;
    const b = el`<button type="button" class="quiet">${had ? "Remove from list" : x.n ? "Save to list" : ""}</button>`;
    if (!b.textContent) return;
    b.addEventListener("click", () => { asked = q.value = ""; c.do(had ? { type: "dropWant", id: had.id } : { type: "addWant", n: cap(x.n), v: String(x.v) }); });
    two.append(b);
  };
  q.addEventListener("input", go);
  p.addEventListener("submit", (e) => { e.preventDefault(); q.blur(); });
  all(p, ".wants button").forEach((b) => b.addEventListener("click", () => { const x = S.wants.find((w) => w.id === b.dataset.id); q.value = `${x.n}, $${x.v}`; go(); }));
  p.start = go;
  return p;
}

/* ---------- bills ---------- */
export function billsTab(c) {
  const b = c.v().money.bills;
  const p = el`<div>${top("Bills", b.rows.length ? usd(b.left) : "", b.rows.length ? (b.left ? "Due in the next 30 days." : "All paid.") : "No bills yet.")}
    <ul class="ticks">${b.rows.map((x) => html`<li><button type="button" aria-pressed="${x.paid}" data-key="${x.key}" data-k="b-${x.key}"><i></i><span>${x.n}<small>${x.paid && x.seen ? "went out " + on(x.seen) : gap(x.on) < 0 ? "was due " + on(x.on) : when(x.on)}</small></span><b>${price(x.v)}</b></button><button type="button" class="penned" data-id="${x.id}" data-k="e-bill-${x.id}" aria-expanded="${editingIs("bill-" + x.id)}" aria-label="Edit ${x.n}">${pen}</button></li>`)}</ul>
    <div class="tools"></div>
    ${b.drop.length ? html`<h3>Subscriptions</h3><ul class="ticks">${b.drop.map((x) => html`<li><button type="button" class="cut ${x.back ? "back" : ""}" aria-pressed="${!!x.cut}" data-key="${x.key}" data-k="c-${x.key}"><i></i><span>${x.n}<small>${x.back ? `charged you again ${on(x.back)}` : x.gone ? "cancelled" : x.cut ? "marked to cancel" : x.times > 1 ? `since ${monthName(x.first.slice(0, 7))}, ${usd(x.total)} so far` : "every month"}</small></span><b>${price(x.v)}<small>a month</small></b></button></li>`)}</ul><p class="lede keep" role="status"></p>` : ""}</div>`;
  const y = b.drop.filter((x) => x.cut && !x.back).reduce((s, x) => s + x.v * 12, 0), k = p.querySelector(".keep");
  if (k) k.textContent = y ? `Cancelling saves ${usd(y)} a year. You still have to cancel with the company.` : "";
  all(p, ".ticks button[data-key]:not(.cut)").forEach((q) => q.addEventListener("click", () => {
    const v = !pressed(q);
    press(q, v);
    c.do({ type: "bill", key: q.dataset.key, paid: v });
  }));
  all(p, ".cut").forEach((q) => q.addEventListener("click", () => {
    const x = b.drop.find((e) => e.key === q.dataset.key), v = !pressed(q);
    press(q, v);
    c.do({ type: "cut", key: x.key, n: x.n, v: x.v, cut: v });
  }));
  all(p, ".penned").forEach((q) => {
    const x = b.rows.find((r) => r.id === q.dataset.id), id = "bill-" + x.id;
    q.addEventListener("click", () => change(c, id, "v"));
    if (editingIs(id)) q.after(editor(c, { id, name: x.n, fields: [{ k: "v", say: "Amount", v: String(x.v), mode: "decimal", need: 1 }, { k: "day", say: "Day of the month", v: String(x.day), mode: "numeric", need: 1 }, { k: "n", say: "Name", v: x.n, need: 1, max: 60 }], make: (v) => ({ type: "editBill", id: x.id, ...v }), drop: { type: "dropBill", id: x.id } }));
  });
  const tools = p.querySelector(".tools");
  tools.append(adder(c, { id: "bill", say: "Add a bill", open: !b.rows.length, fields: [{ k: "n", say: "Name", hint: "Rent", need: 1, wide: 1 }, { k: "v", say: "Amount", hint: "$1,050", mode: "decimal", need: 1 }, { k: "day", say: "Day of the month", hint: "1", mode: "numeric", need: 1 }], make: (v) => ({ type: "addBill", ...v }) }));
  return p;
}

/* ---------- worth ---------- */
/* furthest from being spent first, which is also how far away the hills are drawn */
const LAYER = [["later", "Retirement"], ["things", "Property"], ["invested", "Invested"], ["cash", "Cash"]];
/* one kind of money, and the accounts it is in */
const group = (cls, t, v, l) => html`<li class="${cls}"><h3>${t}<b>${usd(v)}</b></h3>${l.map((a) => html`<button type="button" class="line" data-id="${a.id}" data-k="e-acc-${a.id}" aria-expanded="${editingIs("acc-" + a.id)}"><span>${a.n}</span><b>${usd(a.v)}</b>${pen}</button>`)}</li>`;
/* what can be put right about an account. A bank says what is in one, but not always
   what it is, or what a loan costs */
function account_(c, a, loan) {
  const owe = DEBTS.includes(a.t);
  return editor(c, { id: "acc-" + a.id, name: a.n, note: a.hand ? "" : `${usd(Math.abs(a.v))} comes from your bank.`,
    fields: [...(a.hand ? [{ k: "v", say: owe ? "Balance owed" : "Balance", v: String(Math.abs(a.v)), mode: "decimal", need: 1 }] : []), ...(owe ? [{ k: "pay", say: "Monthly payment", hint: "$250", v: loan?.pay ? String(loan.pay) : "", mode: "decimal" }, { k: "rate", say: "Interest, % a year", hint: "4.9", v: loan?.rate ? String(loan.rate) : "", mode: "decimal" }] : []), { k: "n", say: "Name", v: a.n, need: 1, max: 60 }, { k: "t", say: "Type", options: KINDS, v: a.t }],
    make: (v) => ({ type: "account", id: a.id, ...v, t: v.t === a.t ? undefined : v.t }), drop: a.hand ? { type: "dropAccount", id: a.id } : null });
}
const DEBTS = KINDS.slice(8).map(([k]) => k);
export function worth(c) {
  const V = c.v().money, w = V.worth, A = V.accounts, P = w.points, n = P.length;
  if (!w.total && !w.debts) return V.month.any ? el`<div>${top("Net worth")}<p class="lede">No balances yet.</p></div>` : null;
  const shade = Object.fromEntries(LAYER.filter(([k]) => w.by[k] > 0).map(([k], i) => [k, "h" + Math.max(0, 2 - i)])), now = `${w.debts ? "Assets minus debts" : "Total of your accounts"}${w.up && w.up.v ? `, ${w.up.v > 0 ? "up" : "down"} ${usd(Math.abs(w.up.v))} since ${monthName(w.up.m)}` : ""}.`;
  const p = el`<div>${top("Net worth", usd(w.total))}<p class="lede worthat"></p><div class="chart"></div>
    <ul class="held">${LAYER.filter(([k]) => w.by[k] > 0).reverse().map(([k, t]) => group(shade[k], t, w.by[k], A.have.filter((a) => a.k === k)))}${A.owe.length ? group("owed", "Debt", -w.debts, A.owe.map((a) => ({ ...a, v: -a.v }))) : ""}</ul></div>`;
  all(p, ".line").forEach((b) => {
    const a = [...A.have, ...A.owe].find((x) => x.id === b.dataset.id), loan = V.loans.find((x) => x.id === a.id);
    b.addEventListener("click", () => change(c, "acc-" + a.id, a.hand ? "v" : DEBTS.includes(a.t) ? "pay" : "n"));
    if (editingIs("acc-" + a.id)) b.after(account_(c, a, loan));
  });
  const big = p.querySelector(".top b"), say = p.querySelector(".worthat");
  say.textContent = now;
  if (n >= 3) {
    /* each layer of hills is real money; the bright line is what is left after the debts */
    const from = P.findLastIndex((x) => !x.by) + 1, kinds = n - from >= 2 ? LAYER.filter(([k]) => P.slice(from).some((x) => x.by[k] > 0)) : [], W = 720, H = 170;
    const stack = P.map((x, i) => { let v = 0; const o = {}; for (const [k] of [...kinds].reverse()) o[k] = v += i < from ? 0 : Math.max(0, x.by[k]); return o; });
    const most = Math.max(1, ...P.map((x, i) => Math.max(x.v, kinds.length ? stack[i][kinds[0][0]] : x.v))) * 1.06, lo = Math.min(0, ...P.map((x) => x.v)), X = (i) => (i / (n - 1)) * W, Y = (v) => H - ((v - lo) / (most - lo)) * H;
    const hill = (f, k, a0 = 0, b0 = n - 1) => {
      let s = "";
      for (let i = a0 * 12; i <= b0 * 12; i++) {
        const t = i / 12, a = Math.min(n - 2, Math.floor(t)), q = t - a, g = q * q * (3 - 2 * q), v = f(a) * (1 - g) + f(a + 1) * g, r = (Math.sin(t * 5.1 + k * 2) * 0.16 + Math.sin(t * 11.7 + k) * 0.1) * Math.sin(Math.PI * q) * most * 0.022;
        s += `${s ? "L" : "M"}${((t / (n - 1)) * W).toFixed(1)} ${Y(v + r).toFixed(1)}`;
      }
      return s;
    };
    const line = hill((i) => P[i].v, 9);
    p.querySelector(".chart").replaceWith(el`<figure><div class="plot hills" aria-label="Net worth by month"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${kinds.length ? kinds.map(([k], i) => html`<path d="${hill((j) => stack[j][k], i, from)}L${W} ${H}L${X(from)} ${H}Z" class="${shade[k] || "h2"}"/>`) : ""}${from || !kinds.length ? html`<path d="${hill((i) => P[i].v, 9, 0, kinds.length ? from : n - 1)}L${kinds.length ? X(from) : W} ${H}L0 ${H}Z" class="h2"/>` : ""}<path d="${line}" class="ln"/></svg><i class="now at2"></i></div><div class="axis"><span>${monthName(P[0].m)}</span><span>${monthName(P[n - 1].m)}</span></div></figure>`);
    const bar = p.querySelector(".at2");
    scrub(p.querySelector(".plot"), n, (i) => {
      const x = P[i];
      bar.style.left = `${(X(i) / W) * 100}%`;
      bar.style.opacity = i < n - 1 ? 1 : 0;
      big.textContent = usd(x.v);
      say.textContent = i === n - 1 ? now : `in ${monthName(x.m)}${x.by ? ": " + and(LAYER.filter(([k]) => x.by[k] > 0).reverse().map(([k, t]) => `${usd(x.by[k])} ${t.toLowerCase()}`)) : ""}.`;
    }, n - 1);
  } else p.querySelector(".chart").replaceWith(el`<p class="note">Chart starts after a few months.</p>`);
  const tools = el`<div class="tools"></div>`;
  tools.append(adder(c, account));
  p.append(tools, ...[owing(c)].filter(Boolean));
  return p;
}
