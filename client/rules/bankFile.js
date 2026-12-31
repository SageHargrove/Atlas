/* A bank's own CSV file, read on the page. Every bank names its columns its own way,
   so they are found by what they say, and by what is in them when they say nothing.
   Pure. */
export function cells(text) {
  const rows = [[]]; let s = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c !== '"') s += c; else if (text[i + 1] === '"') { s += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === "," || c === ";" || c === "\t") { rows.at(-1).push(s.trim()); s = ""; }
    else if (c === "\n") { rows.at(-1).push(s.trim()); s = ""; rows.push([]); }
    else if (c !== "\r") s += c;
  }
  rows.at(-1).push(s.trim());
  return rows.filter((r) => r.some(Boolean));
}
const p2 = (n) => String(n).padStart(2, "0");
export function dayOf(v) {
  const s = String(v || "").trim(); let m = /^(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s), y, a, b;
  if (m) [, y, a, b] = m; else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|20\d\d)\b/.exec(s))) { [, a, b, y] = m; if (y.length === 2) y = "20" + y; } else return "";
  const d = new Date(Date.UTC(+y, a - 1, +b)); return d.getUTCMonth() === a - 1 && d.getUTCDate() === +b ? `${y}-${p2(a)}-${p2(b)}` : "";
}
export function amountOf(v) {
  const s = String(v ?? "").replace(/[$\s,]/g, ""), m = /^(\()?([-+]?)(\d+(?:\.\d+)?|\.\d+)\)?(-|CR|DR)?$/i.exec(s);
  return m ? Number(m[3]) * (m[1] || m[2] === "-" || m[4] === "-" || /^dr$/i.test(m[4] || "") ? -1 : 1) : null;
}
const NAMES = { on: /^(?:transaction |trans\.? |posted |posting |post )?date$|^date\b/i, n: /description|payee|merchant|^name$|memo|details|narrative/i, v: /^amount|amount$|^value$/i, out: /debit|withdrawal|paid out|money out/i, in: /credit(?! card)|deposit|paid in|money in/i };
/* rows of { on, n, v }, spending below zero, and how many lines made no sense */
export function readBankFile(text) {
  const R = cells(String(text || "").replace(/^\uFEFF/, "")), at = R.findIndex((r) => r.some((c) => NAMES.on.test(c)) && r.some((c) => NAMES.v.test(c) || NAMES.out.test(c)));
  const head = at < 0 ? [] : R[at], col = (k) => head.findIndex((c) => NAMES[k].test(c)), C = { on: col("on"), n: col("n"), v: col("v"), out: col("out"), in: col("in") }, body = R.slice(at + 1);
  if (at < 0) {
    /* no names at all: the first day, the last amount, and the longest words */
    const r = body.find((x) => x.some(dayOf) && x.some((c) => !dayOf(c) && amountOf(c) !== null)); if (!r) return { rows: [], bad: R.length };
    C.on = r.findIndex(dayOf); C.v = r.findIndex((c, i) => i !== C.on && amountOf(c) !== null && /[.\-(]/.test(c)); if (C.v < 0) C.v = r.findIndex((c, i) => i !== C.on && amountOf(c) !== null);
    C.n = r.reduce((b, c, i) => (i !== C.on && i !== C.v && c.length > (r[b]?.length || 0) ? i : b), -1);
  }
  const rows = []; let bad = 0;
  for (const r of body) {
    const on = dayOf(r[C.on]), o = C.out >= 0 ? amountOf(r[C.out]) : null, i = C.in >= 0 ? amountOf(r[C.in]) : null, v = C.v >= 0 ? amountOf(r[C.v]) : o ? -Math.abs(o) : i ? Math.abs(i) : null;
    if (!on || !v) { bad++; continue; }
    rows.push({ on, n: String(r[C.n] || "").replace(/\s+/g, " ").slice(0, 60), v });
  }
  return { rows, bad };
}
