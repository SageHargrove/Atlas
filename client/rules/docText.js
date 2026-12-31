/* The words out of a Word file, in the browser, old kind and new. Lines come out
   as lines and a row of a table as one line with tabs between its cells, because
   a schedule is a table and which column something is in is half of what it says. */
const clean = (s) => s.replace(/[ \u00a0]+/g, " ").trim();
const table = (rows) => rows.map((r) => r.map((c) => clean(c.replace(/\s*\n\s*/g, " ; ").replace(/^( ; )+|( ; )+$/g, ""))).join("\t")).join("\n");

/* ---------- .docx: a zip with a page of XML in it ---------- */
async function unzip(bytes, want) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let e = bytes.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("That Word file couldn't be read.");
  let at = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), n = v.getUint16(at + 28, true), name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + n)), local = v.getUint32(at + 42, true);
    if (name === want) {
      const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), raw = bytes.subarray(from, from + size);
      return how === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    }
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  throw new Error("That Word file couldn't be read.");
}
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function docxWords(xml) {
  const words = (x) => x.replace(/<w:(?:del|instrText)\b[\s\S]*?<\/w:(?:del|instrText)>/g, "").replace(/<w:(?:tab|ptab)\b[^>]*\/>/g, " ").replace(/<w:(?:br|cr)\b[^>]*\/>/g, "\n").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, h, n) => (d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : ENT[n] ?? m));
  return xml.replace(/[\r\n]+/g, "").split(/(<w:tbl>[\s\S]*?<\/w:tbl>)/).map((x) => (x.startsWith("<w:tbl>") ? "\n" + table(x.split(/<\/w:tr>/).slice(0, -1).map((r) => r.split(/<\/w:tc>/).slice(0, -1).map(words))) + "\n" : words(x))).join("").replace(/[^\S\n\t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/* ---------- .doc: the format from before that ----------
   A little file system in a file. The words are in one stream, in pieces, and
   where each piece starts is in another. */
export function docWords(bytes) {
  const bad = () => { throw new Error("That Word file couldn't be read. Save it as .docx or PDF and try again."); };
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (bytes.length < 1536 || v.getUint32(0, false) !== 0xd0cf11e0) bad();
  const S = 1 << v.getUint16(30, true), M = 1 << v.getUint16(32, true), at = (s) => (s + 1) * S, most = Math.ceil(bytes.length / S), per = S / 4, fats = [];
  for (let i = 0; i < 109; i++) { const s = v.getUint32(76 + i * 4, true); if (s < most) fats.push(s); }
  for (let s = v.getUint32(68, true), k = 0; s < most && k < 1000; k++) { for (let i = 0; i < per - 1; i++) { const f = v.getUint32(at(s) + i * 4, true); if (f < most) fats.push(f); } s = v.getUint32(at(s) + S - 4, true); }
  const next = (s) => { const f = fats[Math.floor(s / per)]; return f === undefined || at(f) + S > bytes.length ? 0xfffffffe : v.getUint32(at(f) + (s % per) * 4, true); };
  const chain = (s) => { const out = []; for (; s < most && out.length <= most; s = next(s)) out.push(bytes.subarray(at(s), at(s) + S)); const all = new Uint8Array(out.length * S); out.forEach((b, i) => all.set(b, i * S)); return all; };
  const dir = chain(v.getUint32(48, true)), D = new DataView(dir.buffer), files = {};
  for (let o = 0; o + 128 <= dir.length; o += 128) { const n = D.getUint16(o + 64, true); if (n > 2 && n <= 64) files[new TextDecoder("utf-16le").decode(dir.subarray(o, o + n - 2))] ??= { start: D.getUint32(o + 116, true), size: D.getUint32(o + 120, true) }; }
  const root = files["Root Entry"], open = (name) => {
    const f = files[name]; if (!f) bad();
    if (f.size >= v.getUint32(56, true)) return chain(f.start).subarray(0, f.size);
    const mini = chain(root.start), mf = chain(v.getUint32(60, true)), MF = new DataView(mf.buffer), all = new Uint8Array(Math.ceil(f.size / M) * M);
    for (let s = f.start, i = 0; i * M < f.size && (s + 1) * M <= mini.length; i++) { all.set(mini.subarray(s * M, (s + 1) * M), i * M); s = MF.getUint32(s * 4, true); }
    return all.subarray(0, f.size);
  };
  const W = open("WordDocument"), w = new DataView(W.buffer, W.byteOffset, W.byteLength); if (w.getUint16(0, true) !== 0xa5ec || w.getUint16(10, true) & 0x100) bad();
  const T = open(w.getUint16(10, true) & 0x200 ? "1Table" : "0Table"), t = new DataView(T.buffer, T.byteOffset, T.byteLength), end = w.getUint32(0x1a2, true) + w.getUint32(0x1a6, true);
  let o = w.getUint32(0x1a2, true); while (o < end && t.getUint8(o) === 1) o += 3 + t.getUint16(o + 1, true);
  if (o >= end || t.getUint8(o) !== 2) bad();
  const n = (t.getUint32(o + 1, true) - 4) / 12, cps = o + 5, long = w.getUint32(0x4c, true); let text = "";
  for (let i = 0; i < n; i++) {
    const a = t.getUint32(cps + i * 4, true), b = t.getUint32(cps + (i + 1) * 4, true), fc = t.getUint32(cps + (n + 1) * 4 + i * 8 + 2, true), thin = fc & 0x40000000, from = thin ? (fc & 0x3fffffff) >> 1 : fc;
    text += new TextDecoder(thin ? "windows-1252" : "utf-16le").decode(W.subarray(from, from + (b - a) * (thin ? 1 : 2)));
  }
  text = text.slice(0, long);
  while (/\x13[^\x13\x15]*\x15/.test(text)) text = text.replace(/\x13(?:[^\x13\x14\x15]*\x14)?([^\x13\x15]*)\x15/g, "$1");
  text = text.replace(/\x0b/g, "\n").replace(/\x1e/g, "-").replace(/[\x00-\x06\x08\x0e-\x1f]/g, "").replace(/\r/g, "\n");
  /* every cell ends in the same mark, and so does every row: find how wide the
     table is by which width makes all the row ends come out empty */
  return text.replace(/(?:^|(?<=\n))[^\x07]*\x07(?:[^\x07]*\x07)*/g, (run) => {
    const lead = run.lastIndexOf("\n", run.indexOf("\x07")) + 1, cells = run.slice(lead).split("\x07").slice(0, -1);
    for (let c = 1; c <= Math.min(20, cells.length - 1); c++) if (cells.length % (c + 1) === 0 && cells.every((x, i) => i % (c + 1) !== c || !x)) return run.slice(0, lead) + table(Array.from({ length: cells.length / (c + 1) }, (_, r) => cells.slice(r * (c + 1), r * (c + 1) + c))) + "\n";
    return run.slice(0, lead) + cells.join("\n") + "\n";
  }).replace(/[^\S\n\t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/* whichever kind it turns out to be, whatever it is called */
export async function fileWords(buffer, name = "") {
  const b = new Uint8Array(buffer), head = String.fromCharCode(...b.subarray(0, 4));
  if (head === "%PDF") return (await (await import("./pdfText.js")).extractPdfText(buffer, { cols: true })).text;
  if (head.startsWith("PK")) return docxWords(new TextDecoder().decode(await unzip(b, "word/document.xml")));
  if (b[0] === 0xd0 && b[1] === 0xcf) return docWords(b);
  if (/\.(txt|md|csv|ics)$/i.test(name) || !b.subarray(0, 2000).includes(0)) return new TextDecoder().decode(b);
  throw new Error("Use a PDF, a Word file, or paste the text.");
}
